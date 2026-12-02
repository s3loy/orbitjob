package http

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"orbitjob/internal/admin/http/apperror"
	"orbitjob/internal/admin/http/middleware"
	"orbitjob/internal/admin/logs"
	"orbitjob/internal/core/domain/function"
	"orbitjob/internal/core/domain/policy"
	"orbitjob/internal/domain/resource"
	"orbitjob/internal/platform/scan"
)

func TestLogSnapshotRoutesPreserveExecutionIdentity(t *testing.T) {
	tenant, group := scan.GenerateID(), scan.GenerateID()
	const runID, functionID, attempt = 731, 29, 3
	occurrence := uuid.NewString()
	historyID := function.HistoryRunID(occurrence)
	for _, tc := range []struct {
		name, reference string
		function        bool
		status          int
		lookup          logLocatorCall
	}{
		{"instance ledger ID", fmt.Sprintf("%06d", runID), false, http.StatusOK, logLocatorCall{tenantID: tenant, runID: runID, attempt: attempt}},
		{"function history UUID", historyID, true, http.StatusOK, logLocatorCall{tenantID: tenant, functionID: functionID, historyID: historyID, attempt: attempt}},
		{"instance refuses history UUID", historyID, false, http.StatusBadRequest, logLocatorCall{}},
		{"function refuses ledger ID", fmt.Sprint(runID), true, http.StatusForbidden, logLocatorCall{}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			locator := logs.Locator{
				TenantID: tenant, Namespace: "retained-workloads", SourceUID: uuid.NewString(), SourceName: "scheduled-task",
				RevisionID: 97, OccurrenceKey: occurrence, JobName: "actual-job-attempt-3", JobUID: uuid.NewString(), Attempt: attempt,
			}
			path := fmt.Sprintf("/api/v1/instances/%s/attempts/%d/logs", tc.reference, attempt)
			action := "instance:ReadLogs"
			arn := policy.ARN{Tenant: tenant, Group: "*", Type: "instance", ID: fmt.Sprint(runID)}
			if tc.function {
				locator.GroupID = group
				locator.SourceUID = function.SourceUID(functionID)
				locator.SourceName = locator.SourceUID
				path = fmt.Sprintf("/api/v1/functions/%06d/runs/%s/attempts/%d/logs", functionID, tc.reference, attempt)
				action = "function:ReadLogs"
				arn = policy.ARN{Tenant: tenant, Group: group, Type: "function", ID: fmt.Sprint(functionID)}
			}
			wantRequest := logs.Request{TailLines: 37, LimitBytes: 2048}
			wantResult := logs.Result{
				State: "ready", Text: "task output\n", Truncated: true,
				TailLines: wantRequest.TailLines, LimitBytes: wantRequest.LimitBytes, Attempt: attempt,
				Container: "task", Reason: "Completed",
			}
			reader := &fakeLogReader{locator: &locator}
			backend := &fakeLogBackend{result: &wantResult}
			h := NewHandler(nil, nil, nil)
			h.SetLogBackend(reader, backend)
			gin.SetMode(gin.TestMode)
			r := gin.New()
			// An ungrouped credential must still authorize the persisted Function group.
			r.Use(testPrincipalMiddleware(tenant, "key", ""))
			r.Use(func(c *gin.Context) {
				middleware.SetDocuments(c, []policy.Document{{Statement: []policy.Statement{{
					Effect: policy.EffectAllow, Action: []string{action}, Resource: []string{arn.String()},
				}}}})
			})
			h.Register(r)
			w := httptest.NewRecorder()
			path += "?tenant_id=" + tenant + "&tail_lines=37&limit_bytes=2048"
			r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, path, nil))
			if w.Code != tc.status {
				t.Fatalf("HTTP %d, want %d: %s", w.Code, tc.status, w.Body.String())
			}
			if tc.status != http.StatusOK {
				if len(reader.calls) != 0 || len(backend.calls) != 0 {
					t.Fatalf("invalid reference reached locator %v or workload reader %v", reader.calls, backend.calls)
				}
				return
			}
			if len(reader.calls) != 1 || reader.calls[0] != tc.lookup {
				t.Fatalf("locator lookups = %+v, want exactly [%+v]", reader.calls, tc.lookup)
			}
			wantRead := logSnapshotCall{locator: locator, request: wantRequest}
			if len(backend.calls) != 1 || backend.calls[0] != wantRead {
				t.Fatalf("workload reads = %+v, want exactly [%+v]", backend.calls, wantRead)
			}
			var got logs.Result
			if err := json.Unmarshal(w.Body.Bytes(), &got); err != nil || got != wantResult {
				t.Fatalf("snapshot response = %+v, want %+v (decode error: %v)", got, wantResult, err)
			}
			if got := w.Header().Get("Cache-Control"); got != "no-store" {
				t.Fatalf("Cache-Control = %q, want no-store", got)
			}
		})
	}
}

func TestLogSnapshotRoutesRefuseUnresolvedExecution(t *testing.T) {
	tenant, group := scan.GenerateID(), scan.GenerateID()
	const runID, functionID, attempt = 731, 29, 3
	occurrence := uuid.NewString()
	historyID := function.HistoryRunID(occurrence)
	for _, target := range []struct {
		name, path string
		function   bool
		lookup     logLocatorCall
	}{
		{"instance", fmt.Sprintf("/api/v1/instances/%d/attempts/%d/logs", runID, attempt), false, logLocatorCall{tenantID: tenant, runID: runID, attempt: attempt}},
		{"function", fmt.Sprintf("/api/v1/functions/%d/runs/%s/attempts/%d/logs", functionID, historyID, attempt), true, logLocatorCall{tenantID: tenant, functionID: functionID, historyID: historyID, attempt: attempt}},
	} {
		for _, failure := range []struct {
			name   string
			err    error
			status int
			code   apperror.Code
		}{
			{"missing attempt", &resource.NotFoundError{Resource: "execution attempt"}, http.StatusNotFound, apperror.CodeNotFound},
			{"ambiguous history mapping", &resource.ConflictError{Resource: "execution", Message: "ambiguous history-to-ledger mapping"}, http.StatusConflict, apperror.CodeConflict},
			{"temporary ledger failure", &resource.UnavailableError{Resource: "execution ledger"}, http.StatusServiceUnavailable, apperror.CodeServiceUnavailable},
		} {
			t.Run(target.name+"/"+failure.name, func(t *testing.T) {
				// Even a partially populated locator accompanying an error cannot authorize a read.
				locator := logs.Locator{
					TenantID: tenant, Namespace: "retained-workloads", SourceUID: uuid.NewString(), SourceName: "scheduled-task",
					RevisionID: 97, OccurrenceKey: occurrence, JobName: "actual-job-attempt-3", JobUID: uuid.NewString(), Attempt: attempt,
				}
				if target.function {
					locator.GroupID = group
					locator.SourceUID = function.SourceUID(functionID)
					locator.SourceName = locator.SourceUID
				}
				reader := &fakeLogReader{locator: &locator, err: failure.err}
				backend := &fakeLogBackend{}
				h := NewHandler(nil, nil, nil)
				h.SetLogBackend(reader, backend)
				gin.SetMode(gin.TestMode)
				r := gin.New()
				r.Use(testPrincipalMiddleware(tenant, "key", ""))
				r.Use(func(c *gin.Context) {
					middleware.SetDocuments(c, []policy.Document{{Statement: []policy.Statement{{
						Effect: policy.EffectAllow, Action: []string{"instance:ReadLogs", "function:ReadLogs"}, Resource: []string{"orbitjob:*:*:*/*"},
					}}}})
				})
				h.Register(r)
				w := httptest.NewRecorder()
				r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, target.path, nil))
				status, code := failure.status, failure.code
				if target.function {
					// Without a resolved Function parent, the guard refuses the scope.
					status, code = http.StatusForbidden, apperror.CodeForbidden
				}
				var response apperror.ErrorResponse
				if err := json.Unmarshal(w.Body.Bytes(), &response); err != nil || w.Code != status || response.Error.Code != code {
					t.Fatalf("HTTP %d: %s, want HTTP %d/%s (decode error: %v)", w.Code, w.Body.String(), status, code, err)
				}
				if len(reader.calls) != 1 || reader.calls[0] != target.lookup {
					t.Fatalf("locator lookups = %+v, want exactly [%+v]", reader.calls, target.lookup)
				}
				if len(backend.calls) != 0 {
					t.Fatalf("unresolved execution reached workload reader: %+v", backend.calls)
				}
			})
		}
	}
}
