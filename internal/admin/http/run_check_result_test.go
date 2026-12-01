package http

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	runquery "orbitjob/internal/admin/app/run/query"
	"orbitjob/internal/admin/http/middleware"
	"orbitjob/internal/core/domain/policy"
	"orbitjob/internal/platform/scan"
)

type runWithCheckResultFixture struct{ group string }

func (f runWithCheckResultFixture) Get(_ context.Context, in runquery.GetInput) (runquery.GetItem, error) {
	return runquery.GetItem{
		ID: in.ID, TenantID: in.TenantID, Trigger: "Check",
		CheckResult: &runquery.CheckResultReference{ID: 8, ResourceGroupID: f.group},
	}, nil
}

func TestGetInstanceCheckResultRequiresExactReadAccess(t *testing.T) {
	group, wrongGroup, wrongTenant := scan.GenerateID(), scan.GenerateID(), scan.GenerateID()
	exact := "orbitjob:" + usecaseTestTenant + ":" + group + ":checkrun/8"
	for _, tc := range []struct {
		name  string
		allow string
		deny  string
		want  bool
	}{
		{name: "only Run access"},
		{name: "exact result", allow: exact, want: true},
		{name: "another result", allow: "orbitjob:*:" + group + ":checkrun/9"},
		{name: "another group", allow: "orbitjob:*:" + wrongGroup + ":checkrun/8"},
		{name: "another tenant", allow: "orbitjob:" + wrongTenant + ":*:checkrun/8"},
		{name: "explicit deny", allow: "orbitjob:*:*:checkrun/*", deny: exact},
	} {
		t.Run(tc.name, func(t *testing.T) {
			gin.SetMode(gin.TestMode)
			h := NewHandler(nil, nil, nil)
			h.SetGetInstanceUseCase(runquery.NewGetRunUseCase(runWithCheckResultFixture{group: group}))
			doc := policy.Document{Statement: []policy.Statement{{
				Effect: policy.EffectAllow, Action: []string{"instance:Get"}, Resource: []string{"orbitjob:*:*:instance/37"},
			}}}
			if tc.allow != "" {
				doc.Statement = append(doc.Statement, policy.Statement{Effect: policy.EffectAllow, Action: []string{readCheckResultAction}, Resource: []string{tc.allow}})
			}
			if tc.deny != "" {
				doc.Statement = append(doc.Statement, policy.Statement{Effect: policy.EffectDeny, Action: []string{readCheckResultAction}, Resource: []string{tc.deny}})
			}
			r := gin.New()
			r.Use(testPrincipalMiddleware(usecaseTestTenant, "key", ""))
			r.Use(func(c *gin.Context) { middleware.SetDocuments(c, []policy.Document{doc}) })
			h.Register(r)
			w := httptest.NewRecorder()
			r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/v1/instances/37", nil))
			var response RunGetItem
			if err := json.Unmarshal(w.Body.Bytes(), &response); err != nil || w.Code != http.StatusOK || response.ID != 37 {
				t.Fatalf("Run detail did not remain available: status=%d id=%d error=%v", w.Code, response.ID, err)
			}
			if result := response.CheckResultID; (result != nil) != tc.want || (result != nil && *result != 8) {
				t.Fatalf("disclosed incorrect Check result: %+v", result)
			}
		})
	}
}
