package http

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	jobquery "orbitjob/internal/admin/app/job/query"
	runquery "orbitjob/internal/admin/app/run/query"
	"orbitjob/internal/admin/http/middleware"
	"orbitjob/internal/core/domain/policy"
	"orbitjob/internal/domain/resource"
)

type runForRecordedJobFixture struct{}

func (runForRecordedJobFixture) Get(_ context.Context, in runquery.GetInput) (runquery.GetItem, error) {
	return runquery.GetItem{ID: in.ID, TenantID: in.TenantID, SourceUID: "scheduled-job-uid", RevisionID: 61, Trigger: "Manual"}, nil
}

type recordedJobFixture struct {
	in      jobquery.GetInput
	missing bool
}

func (f *recordedJobFixture) Get(_ context.Context, in jobquery.GetInput) (jobquery.GetItem, error) {
	f.in = in
	if f.missing {
		return jobquery.GetItem{}, &resource.NotFoundError{Resource: "job", ID: in.ID}
	}
	return jobquery.GetItem{
		ID: in.ID, TenantID: in.TenantID, SourceUID: in.RecordedSourceUID, TimeoutSeconds: 120,
	}, nil
}

func TestRunRecordedJobRequiresPinnedRevisionGrant(t *testing.T) {
	gin.SetMode(gin.TestMode)
	const pinned = "orbitjob:*:*:job/61"
	for _, tc := range []struct {
		name, flag, grant string
		denied, missing   bool
		wantRead          bool
	}{
		{name: "ordinary run read", grant: pinned},
		{name: "Run grant alone", flag: "true"},
		{name: "current revision only", flag: "true", grant: "orbitjob:*:*:job/62"},
		{name: "foreign workspace", flag: "true", grant: "orbitjob:01K6AXV1SX7W37JVHEF4VJQSZ2:*:job/61"},
		{name: "explicit denial", flag: "true", grant: "orbitjob:*:*:job/*", denied: true},
		{name: "pinned revision", flag: "true", grant: pinned, wantRead: true},
		{name: "missing projection", flag: "true", grant: pinned, missing: true, wantRead: true},
		{name: "invalid query value", flag: "invalid", grant: pinned},
	} {
		t.Run(tc.name, func(t *testing.T) {
			job := &recordedJobFixture{missing: tc.missing}
			h := NewHandler(nil, jobquery.NewGetJobUseCase(job), nil)
			h.SetGetInstanceUseCase(runquery.NewGetRunUseCase(runForRecordedJobFixture{}))
			doc := policy.Document{Statement: []policy.Statement{{
				Effect: policy.EffectAllow, Action: []string{"instance:Get"}, Resource: []string{"orbitjob:*:*:instance/37"},
			}}}
			if tc.grant != "" {
				doc.Statement = append(doc.Statement, policy.Statement{Effect: policy.EffectAllow, Action: []string{readJobAction}, Resource: []string{tc.grant}})
			}
			if tc.denied {
				doc.Statement = append(doc.Statement, policy.Statement{Effect: policy.EffectDeny, Action: []string{readJobAction}, Resource: []string{pinned}})
			}
			router := gin.New()
			router.Use(testPrincipalMiddleware(usecaseTestTenant, "key", ""))
			router.Use(func(c *gin.Context) { middleware.SetDocuments(c, []policy.Document{doc}) })
			h.Register(router)
			path := "/api/v1/instances/37"
			if tc.flag != "" {
				path += "?recorded_job=" + tc.flag
			}
			w := httptest.NewRecorder()
			router.ServeHTTP(w, httptest.NewRequest(http.MethodGet, path, nil))
			if tc.flag == "invalid" {
				if w.Code != http.StatusBadRequest || job.in.ID != 0 {
					t.Fatalf("invalid query status=%d job input=%+v", w.Code, job.in)
				}
				return
			}
			var response RunGetItem
			if err := json.Unmarshal(w.Body.Bytes(), &response); err != nil || w.Code != http.StatusOK || response.ID != 37 {
				t.Fatalf("Run detail status=%d id=%d error=%v", w.Code, response.ID, err)
			}
			if tc.wantRead {
				if job.in.ID != 61 || job.in.TenantID != usecaseTestTenant || job.in.RecordedSourceUID != "scheduled-job-uid" {
					t.Fatalf("incorrect pinned lookup: %+v", job.in)
				}
			} else if job.in.ID != 0 {
				t.Fatalf("unexpected recorded definition lookup: %+v", job.in)
			}
			if got := response.RecordedJob; (got != nil) != (tc.wantRead && !tc.missing) ||
				(got != nil && (got.ID != 61 || got.TimeoutSeconds != 120)) {
				t.Fatalf("incorrect recorded definition: %+v", got)
			}
		})
	}
}
