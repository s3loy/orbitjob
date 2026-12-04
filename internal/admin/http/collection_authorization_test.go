package http

import (
	"context"
	"encoding/json"
	"net/http/httptest"
	"net/url"
	"testing"

	"github.com/gin-gonic/gin"
	apikeyquery "orbitjob/internal/admin/app/apikey/query"
	jobquery "orbitjob/internal/admin/app/job/query"
	policyquery "orbitjob/internal/admin/app/policy/query"
	groupquery "orbitjob/internal/admin/app/resourcegroup/query"
	runquery "orbitjob/internal/admin/app/run/query"
	sliquery "orbitjob/internal/admin/app/sli/query"
	sloquery "orbitjob/internal/admin/app/slo/query"
	tenantquery "orbitjob/internal/admin/app/tenant/query"
	"orbitjob/internal/admin/http/middleware"
	"orbitjob/internal/core/domain/policy"
	"orbitjob/internal/platform/scan"
)

func collectionReader[I, O any](calls *int) scopedMonitoringList[I, O] {
	return func(context.Context, I) (out O, err error) {
		*calls++
		return out, nil
	}
}

type collectionRunReader struct{ calls *int }

func (r collectionRunReader) List(context.Context, runquery.ListInput) ([]runquery.ListItem, error) {
	*r.calls++
	return nil, nil
}

func (r collectionRunReader) Summary(context.Context, runquery.ListInput) (runquery.Summary, error) {
	*r.calls++
	return runquery.Summary{}, nil
}

func collectionHandler(kind string, calls *int) *Handler {
	h := NewHandler(nil, nil, nil)
	switch kind {
	case "job":
		h.listJobsUC = collectionReader[jobquery.ListInput, []jobquery.ListItem](calls)
	case "instance":
		h.SetListInstancesUseCase(collectionRunReader{calls: calls})
	case "sli":
		h.SetListSLIsUseCase(collectionReader[sliquery.ListInput, sliquery.ListResult](calls))
	case "slo":
		h.SetListSLOsUseCase(collectionReader[sloquery.ListInput, sloquery.ListResult](calls))
	case "function":
		h.SetListFunctionsUseCase(collectionReader[FunctionListInput, []FunctionItem](calls))
	case "workflow":
		h.SetListWorkflowsUseCase(collectionReader[WorkflowListInput, []WorkflowListItem](calls))
	case "policy":
		h.SetListPoliciesUseCase(collectionReader[policyquery.ListInput, []policyquery.ListItem](calls))
	case "group":
		h.SetListGroupsUseCase(collectionReader[groupquery.ListInput, []groupquery.ListItem](calls))
	case "apikey":
		h.SetListAPIKeysUseCase(collectionReader[apikeyquery.ListInput, []apikeyquery.APIKeyListItem](calls))
	case "tenant":
		h.SetListTenantsUseCase(collectionReader[tenantquery.ListInput, []tenantquery.TenantListItem](calls))
	}
	return h
}

func TestCollectionsHonorItemDeniesBeforeReading(t *testing.T) {
	tenant, otherTenant, group := scan.GenerateID(), scan.GenerateID(), scan.GenerateID()
	for _, endpoint := range []struct{ path, kind string }{
		{"/jobs", "job"}, {"/instances", "instance"}, {"/instances/summary", "instance"},
		{"/slis", "sli"}, {"/slos", "slo"}, {"/functions", "function"}, {"/workflows", "workflow"},
		{"/policies", "policy"}, {"/resource_groups", "group"},
		{"/tenants/" + tenant + "/policies", "policy"},
		{"/tenants/" + tenant + "/resource_groups", "group"},
		{"/tenants/" + tenant + "/api_keys", "apikey"}, {"/tenants", "tenant"},
	} {
		for _, scenario := range []string{"allow", "item_deny", "boundary_deny", "get_deny", "other_tenant_deny"} {
			t.Run(endpoint.path+"/"+scenario, func(t *testing.T) {
				calls := 0
				h := collectionHandler(endpoint.kind, &calls)
				action := endpoint.kind + ":List"
				grantTenant := tenant
				if endpoint.kind == "tenant" {
					grantTenant = "*"
				}
				allow := evidenceGrant(grantTenant, "*", endpoint.kind, "*", action, policy.EffectAllow)
				docs := []policy.Document{allow}
				deny := evidenceGrant(tenant, group, endpoint.kind, "7", action, policy.EffectDeny)
				want := 200
				switch scenario {
				case "item_deny":
					docs = append(docs, deny)
					want = 403
				case "boundary_deny":
					boundary := policy.Document{Statement: append(append([]policy.Statement{}, allow.Statement...), deny.Statement...)}
					docs = policy.Intersect(docs, boundary)
					want = 403
				case "get_deny":
					docs = append(docs, evidenceGrant(tenant, group, endpoint.kind, "7", endpoint.kind+":Get", policy.EffectDeny))
				case "other_tenant_deny":
					docs = append(docs, evidenceGrant(otherTenant, group, endpoint.kind, "7", action, policy.EffectDeny))
					if endpoint.kind == "tenant" {
						want = 403 // This inventory covers every tenant.
					}
				}
				response := httptest.NewRecorder()
				evidenceTestRouter(h, tenant, "", docs).ServeHTTP(response, httptest.NewRequest("GET", "/api/v1"+endpoint.path, nil))
				if response.Code != want || calls != map[bool]int{true: 1, false: 0}[want == 200] {
					t.Fatalf("status=%d reads=%d want=%d body=%s", response.Code, calls, want, response.Body.String())
				}
			})
		}
	}
}

func TestTenantWideManagementCollectionsRejectGroupOnlyGrants(t *testing.T) {
	tenant, group := scan.GenerateID(), scan.GenerateID()
	for _, kind := range []string{"policy", "group"} {
		t.Run(kind, func(t *testing.T) {
			calls := 0
			h := collectionHandler(kind, &calls)
			path := "/policies"
			if kind == "group" {
				path = "/resource_groups"
			}
			docs := []policy.Document{evidenceGrant(tenant, group, kind, "*", kind+":List", policy.EffectAllow)}
			response := httptest.NewRecorder()
			evidenceTestRouter(h, tenant, group, docs).ServeHTTP(response, httptest.NewRequest("GET", "/api/v1"+path, nil))
			if response.Code != 403 || calls != 0 {
				t.Fatalf("tenant-wide inventory used a group-only grant: status=%d reads=%d", response.Code, calls)
			}
		})
	}
}

func TestGroupScopedCollectionsKeepTheirReadBoundary(t *testing.T) {
	tenant, group, otherGroup := scan.GenerateID(), scan.GenerateID(), scan.GenerateID()
	for _, kind := range []string{"sli", "slo", "function"} {
		for _, deniedGroup := range []string{group, otherGroup} {
			t.Run(kind+"/"+deniedGroup, func(t *testing.T) {
				calls := 0
				h := collectionHandler(kind, &calls)
				docs := []policy.Document{
					evidenceGrant(tenant, group, kind, "*", kind+":List", policy.EffectAllow),
					evidenceGrant(tenant, deniedGroup, kind, "7", kind+":List", policy.EffectDeny),
				}
				want := 200
				if deniedGroup == group {
					want = 403
				}
				response := httptest.NewRecorder()
				evidenceTestRouter(h, tenant, group, docs).ServeHTTP(response, httptest.NewRequest("GET", "/api/v1/"+kind+"s", nil))
				if response.Code != want || calls != map[bool]int{true: 1, false: 0}[want == 200] {
					t.Fatalf("status=%d reads=%d want=%d body=%s", response.Code, calls, want, response.Body.String())
				}
			})
		}
	}
}

func TestInstallationTenantInventoryHonorsItemDeny(t *testing.T) {
	for _, deny := range []bool{false, true} {
		t.Run(map[bool]string{false: "allow", true: "deny"}[deny], func(t *testing.T) {
			docs := []policy.Document{}
			if deny {
				docs = append(docs, evidenceGrant(scan.GenerateID(), "*", "tenant", "*", "tenant:List", policy.EffectDeny))
			}
			router := gin.New()
			router.Use(func(c *gin.Context) {
				middleware.SetPrincipal(c, middleware.Principal{SubjectType: "user", UserID: "human", InstallationAdmin: true})
				middleware.SetDocuments(c, docs)
				c.Next()
			})
			calls := 0
			route := routeDefinition{method: "GET", permission: "tenant:List", resource: tenantResource}
			router.GET("/tenants", guardFor(route, NewHandler(nil, nil, nil)), func(c *gin.Context) {
				calls++
				c.Status(200)
			})
			response := httptest.NewRecorder()
			router.ServeHTTP(response, httptest.NewRequest("GET", "/tenants", nil))
			want, wantCalls := 200, 1
			if deny {
				want, wantCalls = 403, 0
			}
			if response.Code != want || calls != wantCalls {
				t.Fatalf("status=%d reads=%d want=%d/%d", response.Code, calls, want, wantCalls)
			}
		})
	}
}

func TestIdentityCollectionCapabilitiesMatchWholeScopeGuard(t *testing.T) {
	tenant, group := scan.GenerateID(), scan.GenerateID()
	for _, action := range []string{"job:List", "sli:List", "slo:List", "function:List"} {
		kind := action[:len(action)-len(":List")]
		for _, denyAction := range []string{action, kind + ":Get"} {
			t.Run(action+"/"+denyAction, func(t *testing.T) {
				arn := policy.ARN{Tenant: tenant, Group: "*", Type: kind, ID: "*"}.String()
				docs := []policy.Document{
					evidenceGrant(tenant, "*", kind, "*", action, policy.EffectAllow),
					evidenceGrant(tenant, group, kind, "7", denyAction, policy.EffectDeny),
				}
				query := url.Values{"action": {action}, "resource": {arn}}
				response := httptest.NewRecorder()
				evidenceTestRouter(NewHandler(nil, nil, nil), tenant, "", docs).ServeHTTP(response,
					httptest.NewRequest("GET", "/api/v1/identity?"+query.Encode(), nil))
				var out IdentityResponse
				if response.Code != 200 || json.Unmarshal(response.Body.Bytes(), &out) != nil || len(out.Capabilities) != 1 {
					t.Fatalf("identity: %d %s", response.Code, response.Body.String())
				}
				if out.Capabilities[0].Allowed != (denyAction != action) {
					t.Fatalf("capability disagrees with collection guard: %+v", out.Capabilities[0])
				}
			})
		}
	}
}
