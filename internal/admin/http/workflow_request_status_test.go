package http

import (
	"context"
	"encoding/json"
	"errors"
	stdhttp "net/http"
	"net/http/httptest"
	"testing"

	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/apimachinery/pkg/apis/meta/v1/unstructured"
	"k8s.io/apimachinery/pkg/runtime"
	"k8s.io/apimachinery/pkg/runtime/schema"
	dynamicfake "k8s.io/client-go/dynamic/fake"
	k8stesting "k8s.io/client-go/testing"

	v1alpha1 "orbitjob/api/kubernetes/workloads/v1alpha1"
	"orbitjob/internal/admin/kube"
	"orbitjob/internal/core/domain/policy"
	domainworkflow "orbitjob/internal/core/domain/workflow"
	"orbitjob/internal/domain/resource"
	"orbitjob/internal/platform/scan"
)

type tenantWorkflowRequestDefinitions struct {
	*fakeWorkflowDefinitions
	tenant string
}

func (d tenantWorkflowRequestDefinitions) GetActive(ctx context.Context, tenant string, id int64) (WorkflowDefinition, error) {
	if tenant != d.tenant {
		return WorkflowDefinition{}, &resource.NotFoundError{Resource: "workflow", ID: id}
	}
	return d.fakeWorkflowDefinitions.GetActive(ctx, tenant, id)
}

func TestWorkflowReceiptObservesOnlyItsAuthorizedUnrecordedRequest(t *testing.T) {
	ctx := t.Context()
	def := workflowTestDef()
	defs := tenantWorkflowRequestDefinitions{fakeWorkflowDefinitions: &fakeWorkflowDefinitions{}, tenant: usecaseTestTenant}
	defs.seed(def)
	runs := &fakeWorkflowRuns{bySource: map[string][]domainworkflow.Run{}}
	cluster := dynamicfake.NewSimpleDynamicClient(runtime.NewScheme())
	publisher := kube.WorkflowRunPublisher{Client: cluster}
	unavailable := false
	cluster.PrependReactor("get", "workflowruns", func(k8stesting.Action) (bool, runtime.Object, error) {
		if unavailable {
			return true, nil, errors.New("Kubernetes read unavailable")
		}
		return false, nil, nil
	})
	h := NewHandler(nil, nil, nil)
	h.SetListWorkflowRunsUseCase(NewListWorkflowRunsUseCase(defs, runs, publisher))
	accept, err := NewTriggerWorkflowUseCase(defs, publisher).Trigger(ctx, WorkflowTriggerInput{
		WorkflowID: def.ID, TenantID: defs.tenant, ActorID: "account:operator", IdempotencyKey: "blocked-request",
	})
	if err != nil || !accept.Created {
		t.Fatalf("trigger was not accepted: %+v, %v", accept, err)
	}
	path := "/api/v1/workflows/5/runs?occurrence_key=" + accept.OccurrenceKey
	grant := evidenceGrant(defs.tenant, "*", "workflow", "5", "workflow:List", policy.EffectAllow)
	router := evidenceTestRouter(h, defs.tenant, "", []policy.Document{grant})
	read := func(path string) workflowRunListResponse {
		t.Helper()
		response := httptest.NewRecorder()
		router.ServeHTTP(response, httptest.NewRequest(stdhttp.MethodGet, path, nil))
		var result workflowRunListResponse
		if err := json.Unmarshal(response.Body.Bytes(), &result); response.Code != 200 || err != nil {
			t.Fatalf("history response %d %s, %v", response.Code, response.Body.String(), err)
		}
		return result
	}
	expectRequest := func(state, reason string) {
		t.Helper()
		result := read(path)
		if len(result.Items) != 0 || result.RequestStatus == nil || *result.RequestStatus != (WorkflowRequestStatus{State: state, BlockingReason: reason}) {
			t.Fatalf("request = %+v, items = %+v", result.RequestStatus, result.Items)
		}
	}
	expectRequest("present", "")
	gvr := schema.GroupVersionResource{Group: v1alpha1.GroupVersion.Group, Version: v1alpha1.GroupVersion.Version, Resource: "workflowruns"}
	requests := cluster.Resource(gvr).Namespace(accept.Namespace)
	object, err := requests.Get(ctx, accept.Name, metav1.GetOptions{})
	if err != nil {
		t.Fatal(err)
	}
	object.Object["status"] = map[string]any{"phase": "Pending", "conditions": []any{
		map[string]any{"type": "ConcurrencyBlocked", "status": "True", "message": "workflow_reference_not_ready"},
	}}
	if _, err := requests.UpdateStatus(ctx, object, metav1.UpdateOptions{}); err != nil {
		t.Fatal(err)
	}
	expectRequest("present", "workflow_reference_not_ready")
	object.Object["status"] = map[string]any{"phase": "Pending", "conditions": []any{
		map[string]any{"type": "ConcurrencyBlocked", "status": "True", "message": "internal-only diagnostic"},
	}}
	if _, err := requests.UpdateStatus(ctx, object, metav1.UpdateOptions{}); err != nil {
		t.Fatal(err)
	}
	expectRequest("present", "admission_blocked")

	before := len(cluster.Actions())
	for _, p := range []string{path + "&offset=1", path + "&created_from=2026-11-01T00:00:00Z", "/api/v1/workflows/5/runs?occurrence_key=not-a-digest"} {
		if result := read(p); result.RequestStatus != nil {
			t.Fatalf("unexpected request observation for %s", p)
		}
	}
	otherTenant := scan.GenerateID()
	for _, scenario := range []struct {
		tenant string
		group  string
		docs   []policy.Document
		code   int
	}{
		{otherTenant, "", []policy.Document{evidenceGrant(otherTenant, "*", "workflow", "5", "workflow:List", policy.EffectAllow)}, 404},
		{defs.tenant, "", nil, 403},
		{defs.tenant, scan.GenerateID(), []policy.Document{grant}, 403},
	} {
		response := httptest.NewRecorder()
		evidenceTestRouter(h, scenario.tenant, scenario.group, scenario.docs).ServeHTTP(response, httptest.NewRequest(stdhttp.MethodGet, path, nil))
		if response.Code != scenario.code {
			t.Fatalf("unauthorized history returned %d: %s", response.Code, response.Body.String())
		}
	}
	if len(cluster.Actions()) != before {
		t.Fatal("unauthorized or nonreceipt reads reached Kubernetes")
	}

	unavailable = true
	expectRequest("unavailable", "")
	unavailable = false
	if err := unstructured.SetNestedField(object.Object, int64(def.ID+1), "spec", "definitionRevision"); err != nil {
		t.Fatal(err)
	}
	if _, err := requests.Update(ctx, object, metav1.UpdateOptions{}); err != nil {
		t.Fatal(err)
	}
	expectRequest("not_observed", "")

	before = len(cluster.Actions())
	runs.bySource[def.SourceUID] = []domainworkflow.Run{{ID: 94, TenantID: defs.tenant, SourceUID: def.SourceUID, OccurrenceKey: accept.OccurrenceKey}}
	got := read(path)
	if got.RequestStatus != nil || len(got.Items) != 1 || got.Items[0].ID != 94 || len(cluster.Actions()) != before {
		t.Fatalf("ledger did not take precedence: %+v", got)
	}
}
