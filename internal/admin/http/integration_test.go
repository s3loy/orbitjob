//go:build integration

package http

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"testing"

	"github.com/gin-gonic/gin"
	"k8s.io/apimachinery/pkg/runtime"
	dynamicfake "k8s.io/client-go/dynamic/fake"
	k8stesting "k8s.io/client-go/testing"

	v1alpha1 "orbitjob/api/kubernetes/workloads/v1alpha1"
	"orbitjob/internal/admin/app/account"
	apikeycommand "orbitjob/internal/admin/app/apikey/command"
	apikeyquery "orbitjob/internal/admin/app/apikey/query"
	checkcommand "orbitjob/internal/admin/app/check/command"
	checkquery "orbitjob/internal/admin/app/check/query"
	checkrunquery "orbitjob/internal/admin/app/checkrun/query"
	jobcommand "orbitjob/internal/admin/app/job/command"
	jobquery "orbitjob/internal/admin/app/job/query"
	policycommand "orbitjob/internal/admin/app/policy/command"
	policyquery "orbitjob/internal/admin/app/policy/query"
	resourcegroupcommand "orbitjob/internal/admin/app/resourcegroup/command"
	resourcegroupquery "orbitjob/internal/admin/app/resourcegroup/query"
	runcommand "orbitjob/internal/admin/app/run/command"
	runquery "orbitjob/internal/admin/app/run/query"
	slicommand "orbitjob/internal/admin/app/sli/command"
	sliquery "orbitjob/internal/admin/app/sli/query"
	slocommand "orbitjob/internal/admin/app/slo/command"
	sloquery "orbitjob/internal/admin/app/slo/query"
	sloalertquery "orbitjob/internal/admin/app/sloalert/query"
	slobudgetquery "orbitjob/internal/admin/app/slobudget/query"
	tenantcommand "orbitjob/internal/admin/app/tenant/command"
	tenantquery "orbitjob/internal/admin/app/tenant/query"
	workspacequery "orbitjob/internal/admin/app/workspace/query"
	"orbitjob/internal/admin/bootstrap"
	"orbitjob/internal/admin/http/middleware"
	"orbitjob/internal/admin/kube"
	adminpostgres "orbitjob/internal/admin/store/postgres"
	"orbitjob/internal/core/app/functioninvoke"
	corepostgres "orbitjob/internal/core/store/postgres"
	"orbitjob/internal/platform/migrate"
	"orbitjob/internal/platform/postgrestest"
)

// The password the db/migrations qualification suite provisions for the
// deployment roles. Reusing it means the two suites never fight over the role
// password on a shared cluster.
const itestAdminPassword = "itest-admin"

// newIntegrationServer assembles the admin API exactly as cmd/admin-api does,
// with two stand-ins. The Kubernetes client the trigger and cancel paths
// publish through is a dynamic fake, so a manual trigger creates a real JobRun
// object in an in-memory cluster without needing a control plane. And the
// server runs on an orbitjob_admin connection: the baseline lets
// orbitjob_bootstrap_default execute only for that identity, and the
// repositories set app.tenant_id for it, so it is the identity the API server
// uses in production. Everything else -- routes, middleware, repositories, use
// cases -- is the production wiring.
//
// The returned *sql.DB is the superuser handle the schema was built with, not
// the server's handle: the tests use it for direct SQL assertions, which rely
// on the superuser's RLS bypass to read rows across tenants.
// The function and workflow routes' storage has no repositories yet (the core
// contracts are landed; the implementations are the storage workstream's), so
// those use cases run against in-memory fakes. Everything around them -- auth,
// policies, tenants, keys, the dynamic Kubernetes client -- is the production
// wiring.
type workloadsTestStores struct {
	accounts     *account.Service
	functions    *fakeFunctionStore
	functionRuns *fakeFunctionRuns
	revisions    *fakeFunctionRevisions
	workflowDefs *fakeWorkflowDefinitions
	workflowRuns *fakeWorkflowRuns
	jobRuns      *dynamicfake.FakeDynamicClient
}

// fakeFunctionRevisions is the in-memory revision resolver the invoke route
// pins through: it satisfies the core use case's RevisionSource, and the seed
// below materializes revision 41 so the route answers before the (absent)
// sync loop runs.
type fakeFunctionRevisions struct {
	revision functioninvoke.Revision
	found    bool
	err      error
}

func (f *fakeFunctionRevisions) ActiveRevision(ctx context.Context, tenantID, sourceUID string) (functioninvoke.Revision, bool, error) {
	return f.revision, f.found, f.err
}

// tracker exposes the fake cluster's object tracker, so tests can assert the
// custom resources the routes published.
func (w *workloadsTestStores) tracker() k8stesting.ObjectTracker {
	return w.jobRuns.Tracker() // k8stesting.ObjectTracker
}

func newIntegrationServer(t *testing.T) (*httptest.Server, *sql.DB, string) {
	server, db, key, _ := newIntegrationServerWithWorkloads(t)
	return server, db, key
}

func newIntegrationServerWithWorkloads(t *testing.T) (*httptest.Server, *sql.DB, string, *workloadsTestStores) {
	return newIntegrationServerWithIdentity(t, false)
}

func newIntegrationServerWithIdentity(t *testing.T, humanIdentity bool) (*httptest.Server, *sql.DB, string, *workloadsTestStores) {
	t.Helper()
	gin.SetMode(gin.TestMode)

	db := postgrestest.Open(t)

	ctx := context.Background()

	// Provision the deployment role's password, then open the server's handle
	// as that role, keeping this test's schema as the search path.
	if err := migrate.EnsureRolePasswords(ctx, db, map[string]string{
		"orbitjob_migrator": "itest-migrator",
		"orbitjob_admin":    itestAdminPassword,
		"orbitjob_runtime":  "itest-runtime",
	}); err != nil {
		t.Fatalf("provision deployment role passwords: %v", err)
	}
	var searchPath string
	if err := db.QueryRowContext(ctx, "SHOW search_path").Scan(&searchPath); err != nil {
		t.Fatalf("read test search path: %v", err)
	}
	parsed, err := url.Parse(os.Getenv("TEST_DATABASE_DSN"))
	if err != nil {
		t.Fatalf("parse TEST_DATABASE_DSN: %v", err)
	}
	parsed.User = url.UserPassword(migrate.RoleAdmin, itestAdminPassword)
	query := parsed.Query()
	query.Set("search_path", searchPath)
	parsed.RawQuery = query.Encode()

	adminDB, err := sql.Open("postgres", parsed.String())
	if err != nil {
		t.Fatalf("open orbitjob_admin connection: %v", err)
	}
	t.Cleanup(func() { _ = adminDB.Close() })
	if err := adminDB.PingContext(ctx); err != nil {
		t.Fatalf("ping orbitjob_admin connection: %v", err)
	}

	// Restore the presets the schema harness truncated away, so the bootstrap
	// function and the tests' policy bindings find them. Seeding runs on the
	// superuser handle: a preset carries no tenant id, and the RLS policy on
	// policies governs tenant-owned rows, not platform ones.
	if err := postgrestest.SeedPresetPolicies(ctx, db); err != nil {
		t.Fatalf("seed platform preset policies: %v", err)
	}

	// Bootstrap default tenant and key so the auth middleware has credentials.
	bootstrapKey := "otj_integration_bootstrap_key"
	if _, err := bootstrap.EnsureDefault(ctx, adminDB, bootstrap.Options{APIKey: bootstrapKey}); err != nil {
		t.Fatalf("bootstrap default tenant: %v", err)
	}

	// Job definitions are read-only here: they are ScheduledJob Custom Resources
	// projected into revisions. A manual trigger publishes a JobRun through the
	// same publisher a cancel patches, so both routes are live.
	jobRepo := adminpostgres.NewJobRepository(adminDB)
	listJobsUC := jobquery.NewListJobsUseCase(jobRepo)
	getJobUC := jobquery.NewGetJobUseCase(jobRepo)
	publisherScheme := runtime.NewScheme()
	if err := v1alpha1.AddToScheme(publisherScheme); err != nil {
		t.Fatalf("build publisher scheme: %v", err)
	}
	// One in-memory cluster serves both publishers: the jobrun client (job
	// triggers, run cancels) and the workflowrun client (workflow triggers and
	// cancels) share its object tracker, so tests can assert what each route
	// published.
	fakeCluster := dynamicfake.NewSimpleDynamicClient(publisherScheme)
	publisher := kube.JobRunPublisher{Client: fakeCluster}
	workflowPublisher := kube.WorkflowRunPublisher{Client: fakeCluster}
	triggerJobUC := jobcommand.NewTriggerJobUseCase(jobRepo, publisher)

	runRepo := adminpostgres.NewRunRepository(adminDB)
	handler := NewHandler(listJobsUC, getJobUC, triggerJobUC)
	handler.SetTriggerLookupUseCase(jobcommand.NewTriggerLookup(runRepo))
	handler.SetListInstancesUseCase(runquery.NewListRunsUseCase(runRepo))
	handler.SetGetInstanceUseCase(runquery.NewGetRunUseCase(runRepo))
	handler.SetCancelRunUseCase(runcommand.NewCancelRunUseCase(runRepo, publisher))
	handler.SetListAttemptsUseCase(runquery.NewListAttemptsUseCase(runRepo))

	tenantRepo := adminpostgres.NewTenantRepository(adminDB)
	handler.SetWorkspaceDirectoryLister(workspacequery.NewLister(tenantRepo))
	handler.SetCreateTenantUseCase(tenantcommand.NewCreator(tenantRepo))
	handler.SetListTenantsUseCase(tenantquery.NewLister(tenantRepo))
	handler.SetGetTenantUseCase(tenantquery.NewGetter(tenantRepo))

	apiKeyRepo := adminpostgres.NewAPIKeyRepository(adminDB)
	policyRepo := adminpostgres.NewPolicyRepository(adminDB)
	groupRepo := adminpostgres.NewResourceGroupRepository(adminDB)

	createAPIKeyUC := apikeycommand.NewCreator(apiKeyRepo).WithPolicies(policyRepo).WithGroups(groupRepo)
	handler.SetCreateAPIKeyUseCase(createAPIKeyUC)
	handler.SetListAPIKeysUseCase(apikeyquery.NewLister(apiKeyRepo))
	handler.SetRevokeAPIKeyUseCase(apikeycommand.NewRevoker(apiKeyRepo))
	handler.SetAPIKeyOwnerReader(apiKeyRepo)
	handler.SetAPIKeyMetadataReader(apiKeyRepo)
	handler.SetRenameAPIKeyUseCase(apikeycommand.NewRenamer(apiKeyRepo))

	handler.SetCreatePolicyUseCase(policycommand.NewCreator(policyRepo))
	handler.SetListPoliciesUseCase(policyquery.NewLister(policyRepo))
	handler.SetGetPolicyUseCase(policyquery.NewGetter(policyRepo))
	handler.SetDeletePolicyUseCase(policycommand.NewDeleter(policyRepo))

	handler.SetCreateGroupUseCase(resourcegroupcommand.NewCreator(groupRepo))
	handler.SetListGroupsUseCase(resourcegroupquery.NewLister(groupRepo))

	// Check, check-run, SLI and SLO use cases. Their by-id routes are
	// group-scoped too, so the integration server has to be able to reach them.
	checkWriteRepo := corepostgres.NewCheckRepository(adminDB)
	checkReadRepo := adminpostgres.NewCheckRepository(adminDB)
	handler.SetCreateCheckUseCase(checkcommand.NewCreateCheckUseCase(checkWriteRepo))
	handler.SetListChecksUseCase(checkquery.NewListChecksUseCase(checkReadRepo))
	handler.SetGetCheckUseCase(checkquery.NewGetCheckUseCase(checkReadRepo))
	handler.SetPauseCheckUseCase(checkcommand.NewPauseCheckUseCase(checkWriteRepo))
	handler.SetResumeCheckUseCase(checkcommand.NewResumeCheckUseCase(checkWriteRepo))
	handler.SetDeleteCheckUseCase(checkcommand.NewDeleteCheckUseCase(checkWriteRepo))

	checkRunReadRepo := adminpostgres.NewCheckRunRepository(adminDB)
	handler.SetEvidenceScopeReader(adminpostgres.NewEvidenceScopeRepository(adminDB))
	handler.SetListCheckRunsUseCase(checkrunquery.NewListCheckRunsUseCase(checkRunReadRepo))
	handler.SetGetCheckRunUseCase(checkrunquery.NewGetCheckRunUseCase(checkRunReadRepo))

	sliWriteRepo := corepostgres.NewSLIRepository(adminDB)
	sliReadRepo := adminpostgres.NewSLIReadRepository(adminDB)
	handler.SetCreateSLIUseCase(slicommand.NewCreateSLIUseCase(sliWriteRepo))
	handler.SetListSLIsUseCase(sliquery.NewListSLIsUseCase(sliReadRepo))
	handler.SetGetSLIUseCase(sliquery.NewGetSLIUseCase(sliReadRepo))
	handler.SetDeleteSLIUseCase(slicommand.NewDeleteSLIUseCase(sliWriteRepo))

	sloWriteRepo := corepostgres.NewSLORepository(adminDB)
	sloReadRepo := adminpostgres.NewSLOReadRepository(adminDB)
	handler.SetCreateSLOUseCase(slocommand.NewCreateSLOUseCase(sloWriteRepo))
	handler.SetListSLOsUseCase(sloquery.NewListSLOsUseCase(sloReadRepo))
	handler.SetGetSLOUseCase(sloquery.NewGetSLOUseCase(sloReadRepo, adminpostgres.NewBudgetReadRepository(adminDB)))
	handler.SetChangeSLOStatusUseCase(slocommand.NewChangeSLOStatusUseCase(sloWriteRepo))
	handler.SetDeleteSLOUseCase(slocommand.NewDeleteSLOUseCase(sloWriteRepo))

	budgetReadRepo := adminpostgres.NewBudgetReadRepository(adminDB)
	handler.SetGetBudgetUseCase(slobudgetquery.NewGetBudgetUseCase(budgetReadRepo))
	handler.SetListBudgetHistoryUseCase(slobudgetquery.NewListBudgetHistoryUseCase(budgetReadRepo))

	alertReadRepo := adminpostgres.NewBudgetAlertReadRepository(adminDB)
	handler.SetGetAlertUseCase(sloalertquery.NewGetAlertUseCase(alertReadRepo))
	handler.SetListAlertsUseCase(sloalertquery.NewListAlertsUseCase(alertReadRepo))

	auth := middleware.NewAuth(adminDB)
	// Wire the policy loader: without it, requests authenticate but carry no
	// grants, so every guarded route denies.
	auth.Documents = policyRepo

	// Function and workflow use cases. Their stores are the in-memory fakes
	// described on workloadsTestStores: the contracts are landed, the
	// repositories are not, and the auth and RBAC layers around them are real.
	stores := &workloadsTestStores{
		functions:    &fakeFunctionStore{},
		functionRuns: &fakeFunctionRuns{},
		revisions:    &fakeFunctionRevisions{revision: functioninvoke.Revision{ID: 41, Namespace: "orbitjob"}, found: true},
		workflowDefs: &fakeWorkflowDefinitions{},
		workflowRuns: &fakeWorkflowRuns{},
		jobRuns:      fakeCluster,
	}
	handler.SetListFunctionsUseCase(&ListFunctionsUseCase{lister: stores.functions})
	handler.SetGetFunctionUseCase(&GetFunctionUseCase{reader: stores.functions})
	handler.SetInvokeFunctionUseCase(functioninvoke.New(stores.functions, stores.revisions, publisher))
	handler.SetListFunctionRunsUseCase(&ListFunctionRunsUseCase{runs: stores.functionRuns, reader: stores.functions})
	handler.SetGetFunctionRunUseCase(&GetFunctionRunUseCase{runs: stores.functionRuns, reader: stores.functions})
	handler.SetListWorkflowsUseCase(&ListWorkflowsUseCase{definitions: stores.workflowDefs})
	handler.SetGetWorkflowUseCase(&GetWorkflowUseCase{definitions: stores.workflowDefs})
	handler.SetTriggerWorkflowUseCase(&TriggerWorkflowUseCase{definitions: stores.workflowDefs, publisher: workflowPublisher})
	handler.SetListWorkflowRunsUseCase(NewListWorkflowRunsUseCase(stores.workflowDefs, stores.workflowRuns, workflowPublisher))
	handler.SetGetWorkflowRunUseCase(&GetWorkflowRunUseCase{definitions: stores.workflowDefs, runs: stores.workflowRuns})
	handler.SetCancelWorkflowRunUseCase(&CancelWorkflowRunUseCase{
		definitions: stores.workflowDefs, runs: stores.workflowRuns, publisher: workflowPublisher,
	})

	if humanIdentity {
		stores.accounts = account.NewService(adminpostgres.NewAccountRepository(adminDB))
		security := middleware.ConsoleSecurity{AllowInsecureLocalhost: true}
		handler.SetAccountHTTP(NewAccountHTTP(stores.accounts, security))
		auth.Accounts = stores.accounts
		auth.ConsoleSecurity = security
	}
	r := gin.Default()
	r.Use(auth.Middleware())
	handler.Register(r)

	return httptest.NewServer(r), db, bootstrapKey, stores
}

func postJSON(t *testing.T, client *http.Client, url, authKey string, body any) *http.Response {
	t.Helper()
	var bodyReader io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			t.Fatalf("marshal request body: %v", err)
		}
		bodyReader = bytes.NewReader(b)
	}
	req, err := http.NewRequest(http.MethodPost, url, bodyReader)
	if err != nil {
		t.Fatalf("create request: %v", err)
	}
	req.Header.Set("Content-Type", "application/json")
	if authKey != "" {
		req.Header.Set("Authorization", "Bearer "+authKey)
	}
	resp, err := client.Do(req)
	if err != nil {
		t.Fatalf("do request: %v", err)
	}
	return resp
}

func get(t *testing.T, client *http.Client, url, authKey string) *http.Response {
	t.Helper()
	req, err := http.NewRequest(http.MethodGet, url, nil)
	if err != nil {
		t.Fatalf("create request: %v", err)
	}
	if authKey != "" {
		req.Header.Set("Authorization", "Bearer "+authKey)
	}
	resp, err := client.Do(req)
	if err != nil {
		t.Fatalf("do request: %v", err)
	}
	return resp
}

func requireStatus(t *testing.T, resp *http.Response, want int) {
	t.Helper()
	if resp.StatusCode != want {
		body, _ := io.ReadAll(resp.Body)
		_ = resp.Body.Close()
		t.Fatalf("expected status %d, got %d: %s", want, resp.StatusCode, string(body))
	}
}

func decodeJSON(t *testing.T, resp *http.Response, out any) {
	t.Helper()
	defer func() { _ = resp.Body.Close() }()
	if err := json.NewDecoder(resp.Body).Decode(out); err != nil {
		body, _ := io.ReadAll(resp.Body)
		t.Fatalf("decode response: %v (body: %s)", err, string(body))
	}
}
