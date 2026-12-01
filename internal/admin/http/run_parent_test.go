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
)

type runDetailFixture struct{}

func (runDetailFixture) Get(_ context.Context, in runquery.GetInput) (runquery.GetItem, error) {
	return runquery.GetItem{
		ID: in.ID, TenantID: in.TenantID, Trigger: "Workflow",
		ParentWorkflow: &runquery.WorkflowRunReference{RunID: 2, RevisionID: 31},
	}, nil
}

func TestGetInstanceIncludesOnlyIndependentlyAuthorizedParentWorkflow(t *testing.T) {
	for _, tc := range []struct {
		name, workflowARN, group string
		deny, parent             bool
		status                   int
	}{
		{name: "child grant only", status: http.StatusOK},
		{name: "matching workflow revision", workflowARN: "orbitjob:*:*:workflow/31", parent: true, status: http.StatusOK},
		{name: "different workflow revision", workflowARN: "orbitjob:*:*:workflow/32", status: http.StatusOK},
		{name: "different workspace", workflowARN: "orbitjob:01K6AXV1SX7W37JVHEF4VJQSZ2:*:workflow/31", status: http.StatusOK},
		{name: "explicit deny", workflowARN: "orbitjob:*:*:workflow/31", deny: true, status: http.StatusOK},
		{name: "group-scoped key", workflowARN: "orbitjob:*:*:workflow/31", group: "operations", status: http.StatusForbidden},
	} {
		t.Run(tc.name, func(t *testing.T) {
			gin.SetMode(gin.TestMode)
			h := NewHandler(nil, nil, nil)
			h.SetGetInstanceUseCase(runquery.NewGetRunUseCase(runDetailFixture{}))
			doc := policy.Document{Statement: []policy.Statement{
				{Effect: policy.EffectAllow, Action: []string{"instance:Get"}, Resource: []string{"orbitjob:*:*:instance/11"}},
			}}
			if tc.workflowARN != "" {
				doc.Statement = append(doc.Statement, policy.Statement{Effect: policy.EffectAllow, Action: []string{readWorkflowAction}, Resource: []string{tc.workflowARN}})
			}
			if tc.deny {
				doc.Statement = append(doc.Statement, policy.Statement{Effect: policy.EffectDeny, Action: []string{readWorkflowAction}, Resource: []string{tc.workflowARN}})
			}
			r := gin.New()
			r.Use(testPrincipalMiddleware(usecaseTestTenant, "key", tc.group))
			r.Use(func(c *gin.Context) { middleware.SetDocuments(c, []policy.Document{doc}) })
			h.Register(r)
			w := httptest.NewRecorder()
			r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/v1/instances/11", nil))
			if w.Code != tc.status {
				t.Fatalf("status = %d, want %d", w.Code, tc.status)
			}
			if w.Code != http.StatusOK {
				return
			}
			var run RunGetItem
			if err := json.Unmarshal(w.Body.Bytes(), &run); err != nil || run.ID != 11 {
				t.Fatalf("existing run detail missing or invalid: id=%d err=%v", run.ID, err)
			}
			if parent := run.ParentWorkflow; (parent != nil) != tc.parent || (parent != nil && (parent.RunID != 2 || parent.RevisionID != 31)) {
				t.Fatalf("incorrect Workflow reference: %+v", parent)
			}
		})
	}
}
