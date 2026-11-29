package http

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"orbitjob/internal/admin/http/middleware"
	"orbitjob/internal/core/domain/function"
	"orbitjob/internal/core/domain/policy"
	"orbitjob/internal/logarchive"
)

type archiveFixture struct {
	read, cleaned    bool
	cleanupIdentity  logarchive.Identity
	functionRunQuery string
}

func (f *archiveFixture) Resolve(_ context.Context, tenant string, run, fn int64, functionRun string) (logarchive.Identity, error) {
	if tenant != usecaseTestTenant {
		return logarchive.Identity{}, logarchive.ErrMissing
	}
	if fn > 0 {
		f.functionRunQuery = functionRun
		parsed, err := uuid.Parse(functionRun)
		if err != nil {
			return logarchive.Identity{}, err
		}
		// The directory returns the stored UUID in its canonical form.
		functionRun = parsed.String()
	}
	return logarchive.Identity{TenantID: tenant, RunID: run, FunctionID: fn, FunctionRunID: functionRun}, nil
}
func (f *archiveFixture) RequestCleanup(_ context.Context, id logarchive.Identity, _ string) error {
	f.cleaned = true
	f.cleanupIdentity = id
	return nil
}
func (f *archiveFixture) Read(context.Context, logarchive.Identity, logarchive.Query) (logarchive.Page, error) {
	f.read = true
	return logarchive.Page{State: "sealed", Records: []logarchive.Record{}, Gaps: []logarchive.Gap{}}, nil
}

func TestArchivePermissionsAndBoundedQueries(t *testing.T) {
	const instance = "/api/v1/instances/11/logs/archive"
	const functionRuns = "/api/v1/functions/9/runs/"
	const historyID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
	const fn = functionRuns + historyID + "/logs/archive"
	fnUpper := functionRuns + strings.ToUpper(historyID) + "/logs/archive"
	for _, tc := range []struct {
		name, method, path, grant, arn, keyGroup, actualGroup string
		deny                                                  bool
		status                                                int
	}{
		{"independent read", "GET", instance, "instance:Get", "orbitjob:*:*:*/*", "", "", false, 403},
		{"exact own read", "GET", instance, "instance:ReadLogs", "orbitjob:*:*:instance/11", "", "", false, 200},
		{"other exact read", "GET", instance, "instance:ReadLogs", "orbitjob:*:*:instance/12", "", "", false, 403},
		{"no pod locator", "GET", instance + "?pod=foreign", "instance:ReadLogs", "orbitjob:*:*:*/*", "", "", false, 400},
		{"cursor bound", "GET", instance + "?after=-1", "instance:ReadLogs", "orbitjob:*:*:*/*", "", "", false, 400},
		{"page bound", "GET", instance + "?limit=1001", "instance:ReadLogs", "orbitjob:*:*:*/*", "", "", false, 400},
		{"zero read filters", "GET", instance + "?limit=0&attempt=0", "instance:ReadLogs", "orbitjob:*:*:instance/11", "", "", false, 200},
		{"zero download filters", "GET", fn + "/download?limit=0&attempt=0", "function:ReadLogs", "orbitjob:*:group:function/9", "group", "group", false, 200},
		{"negative attempt", "GET", instance + "?attempt=-1", "instance:ReadLogs", "orbitjob:*:*:instance/11", "", "", false, 400},
		{"foreign tenant", "GET", instance + "?tenant_id=foreign", "instance:ReadLogs", "orbitjob:*:*:*/*", "", "", false, 403},
		{"read cannot delete", "DELETE", instance, "instance:ReadLogs", "orbitjob:*:*:*/*", "", "", false, 403},
		{"independent delete", "DELETE", instance + "?attempt=2&search=needle&after=7&limit=1", "instance:DeleteLogs", "orbitjob:*:*:instance/11", "", "", false, 202},
		{"function archive delete", "DELETE", fn + "?attempt=2&search=needle&after=7&limit=1", "function:DeleteLogs", "orbitjob:*:group:function/9", "group", "group", false, 202},
		{"uppercase function archive read", "GET", fnUpper, "function:ReadLogs", "orbitjob:*:group:function/9", "group", "group", false, 200},
		{"uppercase function archive download", "GET", fnUpper + "/download", "function:ReadLogs", "orbitjob:*:group:function/9", "group", "group", false, 200},
		{"uppercase function archive delete", "DELETE", fnUpper, "function:DeleteLogs", "orbitjob:*:group:function/9", "group", "group", false, 202},
		{"download independent", "GET", instance + "/download", "instance:Get", "orbitjob:*:*:*/*", "", "", false, 403},
		{"download authorized", "GET", instance + "/download", "instance:ReadLogs", "orbitjob:*:*:instance/11", "", "", false, 200},
		{"group cannot tunnel", "GET", instance, "instance:ReadLogs", "orbitjob:*:*:*/*", "group", "group", false, 403},
		{"actual function group", "GET", fn, "function:ReadLogs", "orbitjob:*:group:function/9", "group", "group", false, 200},
		{"foreign function group", "GET", fn, "function:ReadLogs", "orbitjob:*:*:*/*", "group", "other", false, 403},
		{"actual function deny", "GET", fn, "function:ReadLogs", "orbitjob:*:*:*/*", "", "group", true, 403},
	} {
		t.Run(tc.name, func(t *testing.T) {
			gin.SetMode(gin.TestMode)
			h := NewHandler(nil, nil, nil)
			backend := &archiveFixture{}
			h.SetArchiveBackend(backend, backend)
			reader := &fakeFunctionStore{}
			reader.seed(function.Definition{ID: 9, TenantID: usecaseTestTenant, ResourceGroupID: tc.actualGroup})
			h.SetFunctionManagementUseCase(nil, reader, nil)
			r := gin.New()
			r.Use(testPrincipalMiddleware(usecaseTestTenant, "key", tc.keyGroup))
			r.Use(func(c *gin.Context) {
				statements := []policy.Statement{{Effect: policy.EffectAllow, Action: []string{tc.grant}, Resource: []string{tc.arn}}}
				if tc.deny {
					statements = append(statements, policy.Statement{Effect: policy.EffectDeny, Action: []string{"function:ReadLogs"}, Resource: []string{"orbitjob:*:group:function/9"}})
				}
				middleware.SetDocuments(c, []policy.Document{{Statement: statements}})
			})
			h.Register(r)
			w := httptest.NewRecorder()
			r.ServeHTTP(w, httptest.NewRequest(tc.method, tc.path, nil))
			if w.Code != tc.status {
				t.Fatalf("HTTP%d want%d: %s", w.Code, tc.status, w.Body.String())
			}
			if backend.read != (tc.status == 200) || backend.cleaned != (tc.status == 202) {
				t.Fatal("denied/invalid operation reached archive backend")
			}
			if backend.functionRunQuery != "" && backend.functionRunQuery != historyID {
				t.Errorf("directory received a noncanonical Function history UUID: %s", backend.functionRunQuery)
			}
			if backend.cleaned {
				want := logarchive.Identity{TenantID: usecaseTestTenant, RunID: 11}
				if strings.HasPrefix(tc.path, functionRuns) {
					want = logarchive.Identity{TenantID: usecaseTestTenant, FunctionID: 9, FunctionRunID: historyID}
				}
				if backend.cleanupIdentity != want || w.Body.String() != `{"state":"requested"}` {
					t.Errorf("cleanup identity %+v, receipt %s", backend.cleanupIdentity, w.Body.String())
				}
			}
		})
	}
}

func TestArchivePageReportsExactDeleteCapability(t *testing.T) {
	const instancePath = "/api/v1/instances/11/logs/archive"
	const functionPath = "/api/v1/functions/9/runs/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/logs/archive"
	for _, tc := range []struct {
		name, kind, path, group, readARN, deleteARN string
		deny, canDelete                             bool
	}{
		{name: "read only", kind: "instance", path: instancePath, readARN: "orbitjob:*:*:instance/11"},
		{name: "matching instance", kind: "instance", path: instancePath, readARN: "orbitjob:*:*:instance/11", deleteARN: "orbitjob:*:*:instance/11", canDelete: true},
		{name: "different instance", kind: "instance", path: instancePath, readARN: "orbitjob:*:*:instance/11", deleteARN: "orbitjob:*:*:instance/12"},
		{name: "matching Function group", kind: "function", path: functionPath, group: "own", readARN: "orbitjob:*:own:function/9", deleteARN: "orbitjob:*:own:function/9", canDelete: true},
		{name: "different Function group", kind: "function", path: functionPath, group: "own", readARN: "orbitjob:*:own:function/9", deleteARN: "orbitjob:*:other:function/9"},
		{name: "explicit deny overrides allow", kind: "function", path: functionPath, group: "own", readARN: "orbitjob:*:own:function/9", deleteARN: "orbitjob:*:own:function/9", deny: true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			gin.SetMode(gin.TestMode)
			h := NewHandler(nil, nil, nil)
			backend := &archiveFixture{}
			h.SetArchiveBackend(backend, backend)
			functions := &fakeFunctionStore{}
			functions.seed(function.Definition{ID: 9, TenantID: usecaseTestTenant, ResourceGroupID: tc.group})
			h.SetFunctionManagementUseCase(nil, functions, nil)
			read := policy.Statement{Effect: policy.EffectAllow, Action: []string{tc.kind + ":ReadLogs"}, Resource: []string{tc.readARN}}
			statements := []policy.Statement{read}
			if tc.deleteARN != "" {
				statements = append(statements, policy.Statement{Effect: policy.EffectAllow, Action: []string{tc.kind + ":DeleteLogs"}, Resource: []string{tc.deleteARN}})
			}
			if tc.deny {
				statements = append(statements, policy.Statement{Effect: policy.EffectDeny, Action: []string{tc.kind + ":DeleteLogs"}, Resource: []string{tc.readARN}})
			}
			r := gin.New()
			r.Use(testPrincipalMiddleware(usecaseTestTenant, "key", tc.group))
			r.Use(func(c *gin.Context) {
				middleware.SetDocuments(c, []policy.Document{{Statement: statements}})
			})
			h.Register(r)
			w := httptest.NewRecorder()
			r.ServeHTTP(w, httptest.NewRequest("GET", tc.path, nil))
			var page archivePageResponse
			if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &page) != nil {
				t.Fatalf("failed to read archive page: HTTP %d %s", w.Code, w.Body.String())
			}
			if page.State != "sealed" || page.CanDelete != tc.canDelete || backend.cleaned {
				t.Fatalf("incorrect capability or unexpected write: %+v", page)
			}
		})
	}
}

type pagedArchiveFixture struct {
	archiveFixture
	pages   []logarchive.Page
	queries []logarchive.Query
	index   int
}

func (f *pagedArchiveFixture) Read(_ context.Context, _ logarchive.Identity, q logarchive.Query) (logarchive.Page, error) {
	f.queries = append(f.queries, q)
	if f.index >= len(f.pages) {
		return logarchive.Page{}, fmt.Errorf("unexpected extra archive page")
	}
	p := f.pages[f.index]
	f.index++
	return p, nil
}

func TestArchiveDownloadIncludesLaterPageGapsAndState(t *testing.T) {
	gin.SetMode(gin.TestMode)
	gap := logarchive.Gap{From: 2, Through: 2, Reason: "retained segment is corrupt"}
	backend := &pagedArchiveFixture{pages: []logarchive.Page{
		{State: "sealed", Reason: "retained evidence", Records: []logarchive.Record{{Sequence: 1, Kind: "stdout", Text: "before gap\n"}}, Next: 1, HasMore: true},
		{State: "partial", Reason: "segment unavailable", Gaps: []logarchive.Gap{gap}, Records: []logarchive.Record{{Sequence: 3, Kind: "stdout", Text: "after gap\n"}}, Next: 3, HasMore: true},
		{State: "partial", Reason: "segment unavailable", Gaps: []logarchive.Gap{gap}, Next: 4},
	}}
	h := NewHandler(nil, nil, nil)
	h.SetArchiveBackend(backend, backend)
	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)
	c.Request = httptest.NewRequest("GET", "/archive/download", nil)
	c.Set(archiveAuthorizationKey, archiveAuthorization{identity: logarchive.Identity{RunID: 11}})
	h.readArchive(true)(c)
	body := w.Body.String()
	if !strings.Contains(body, "# Collection: partial") || strings.Count(body, "# OUTPUT GAP 2-2:") != 1 || !strings.Contains(body, "after gap") || !strings.Contains(body, "# END OF RETAINED LOG EXPORT") {
		t.Fatalf("later evidence loss was hidden or duplicated: %s", body)
	}
}

func TestArchiveDownloadStopsOnNonAdvancingCursor(t *testing.T) {
	gin.SetMode(gin.TestMode)
	backend := &pagedArchiveFixture{pages: []logarchive.Page{{State: "sealed", Next: 1, HasMore: true}, {State: "sealed", Next: 1, HasMore: true}}}
	h := NewHandler(nil, nil, nil)
	h.SetArchiveBackend(backend, backend)
	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)
	c.Request = httptest.NewRequest("GET", "/archive/download", nil)
	c.Set(archiveAuthorizationKey, archiveAuthorization{identity: logarchive.Identity{RunID: 11}})
	h.readArchive(true)(c)
	if !strings.Contains(w.Body.String(), "cursor did not advance") || strings.Contains(w.Body.String(), "# END OF RETAINED LOG EXPORT") {
		t.Fatalf("stalled export looked complete: %s", w.Body.String())
	}
}

func TestArchiveDownloadMarksLostArchivesIncomplete(t *testing.T) {
	gin.SetMode(gin.TestMode)
	for _, state := range []string{"expired", "deleted", "unavailable"} {
		for _, scenario := range []struct {
			name    string
			initial bool
			recover bool
		}{
			{name: "initial", initial: true},
			{name: "later"},
			{name: "initial then recovered", initial: true, recover: true},
			{name: "later then recovered", recover: true},
		} {
			t.Run(state+"/"+scenario.name, func(t *testing.T) {
				pages := []logarchive.Page{}
				if !scenario.initial {
					pages = append(pages, logarchive.Page{State: "sealed", Reason: "retained evidence", Records: []logarchive.Record{{Sequence: 1, Kind: "stdout", Text: "before loss\n"}}, Next: 1, HasMore: true})
				}
				pages = append(pages, logarchive.Page{State: state, Reason: "archive lost", Records: []logarchive.Record{{Sequence: 2, Kind: "stdout", Text: "fetched during loss\n"}}, Gaps: []logarchive.Gap{{From: 3, Through: 4, Reason: "lost output"}}, Next: 4, HasMore: scenario.recover})
				if scenario.recover {
					pages = append(pages, logarchive.Page{State: "sealed", Reason: "archive recovered", Records: []logarchive.Record{{Sequence: 5, Kind: "stdout", Text: "after recovery\n"}}, Next: 5})
				}
				backend := &pagedArchiveFixture{pages: pages}
				h := NewHandler(nil, nil, nil)
				h.SetArchiveBackend(backend, backend)
				w := httptest.NewRecorder()
				c, _ := gin.CreateTestContext(w)
				c.Request = httptest.NewRequest("GET", "/archive/download?attempt=2&search=needle&limit=123", nil)
				c.Set(archiveAuthorizationKey, archiveAuthorization{identity: logarchive.Identity{RunID: 11}})
				h.readArchive(true)(c)
				body := w.Body.String()
				for _, text := range []string{"# Collection: " + state + " — archive lost", "fetched during loss\n", "# OUTPUT GAP 3-4: lost output", "# EXPORT INCOMPLETE: logs " + state} {
					if !strings.Contains(body, text) {
						t.Errorf("missing %q in export: %s", text, body)
					}
				}
				if strings.Contains(body, "# END OF RETAINED LOG EXPORT") {
					t.Errorf("lost archive export looked complete: %s", body)
				}
				if !scenario.initial && !strings.Contains(body, "before loss\n") {
					t.Errorf("previously fetched output was lost: %s", body)
				}
				if scenario.recover && (!strings.Contains(body, "# Collection: sealed — archive recovered") || !strings.Contains(body, "after recovery\n")) {
					t.Errorf("later recovered evidence was lost: %s", body)
				}
				if backend.index != len(pages) || len(backend.queries) != len(pages) {
					t.Fatalf("read %d pages with %d queries, want %d", backend.index, len(backend.queries), len(pages))
				}
				for i, q := range backend.queries {
					var after int64
					if i > 0 {
						after = pages[i-1].Next
					}
					if q.After != after || q.Attempt != 2 || q.Search != "needle" || q.Limit != 123 {
						t.Errorf("page %d query = %+v, want after=%d and original filters", i, q, after)
					}
				}
			})
		}
	}
}

func TestArchiveDownloadPreservesUnknownAndKnownGapRanges(t *testing.T) {
	gin.SetMode(gin.TestMode)
	gaps := []logarchive.Gap{{Reason: "exact missing source range is unavailable"}, {From: 2, Through: 9, Reason: "retained segment rotated"}}
	backend := &pagedArchiveFixture{pages: []logarchive.Page{
		{State: "partial", Gaps: gaps, Next: 1, HasMore: true},
		{State: "partial", Gaps: gaps, Next: 1},
	}}
	h := NewHandler(nil, nil, nil)
	h.SetArchiveBackend(backend, backend)
	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)
	c.Request = httptest.NewRequest("GET", "/archive/download", nil)
	c.Set(archiveAuthorizationKey, archiveAuthorization{identity: logarchive.Identity{RunID: 11}})
	h.readArchive(true)(c)
	body := w.Body.String()
	for _, text := range []string{"# OUTPUT GAP (range unknown): exact missing source range is unavailable", "# OUTPUT GAP 2-9: retained segment rotated"} {
		if strings.Count(body, text) != 1 {
			t.Errorf("want exactly one %q in export: %s", text, body)
		}
	}
	if strings.Contains(body, "# OUTPUT GAP 0-0:") {
		t.Fatalf("unknown omission extent was presented as exact: %s", body)
	}
}

func TestArchiveDownloadBoundsUnknownGapMetadata(t *testing.T) {
	gin.SetMode(gin.TestMode)
	gaps := make([]logarchive.Gap, 1025)
	for i := range gaps {
		gaps[i].Reason = fmt.Sprintf("unknown source range %d", i)
	}
	backend := &pagedArchiveFixture{pages: []logarchive.Page{{State: "partial", Gaps: gaps}}}
	h := NewHandler(nil, nil, nil)
	h.SetArchiveBackend(backend, backend)
	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)
	c.Request = httptest.NewRequest("GET", "/archive/download", nil)
	c.Set(archiveAuthorizationKey, archiveAuthorization{identity: logarchive.Identity{RunID: 11}})
	h.readArchive(true)(c)
	body := w.Body.String()
	if strings.Count(body, "# OUTPUT GAP (range unknown):") != 1024 || !strings.Contains(body, "# EXPORT INCOMPLETE: omission metadata limit") || strings.Contains(body, "unknown source range 1024") || strings.Contains(body, "# END OF RETAINED LOG EXPORT") {
		t.Fatalf("omission metadata bound was not preserved: %s", body)
	}
}

func TestOpenAPIArchiveOperations(t *testing.T) {
	doc := ServiceOpenAPIDocument()
	summaries := map[string]bool{}
	for _, prefix := range []string{"/instances/{run_id}", "/functions/{id}/runs/{run_id}"} {
		path := adminAPIPrefix + prefix + "/logs/archive"
		for _, tc := range []struct {
			op      *Operation
			status  string
			media   string
			queries []string
		}{
			{doc.Paths[path].Get, "200", "application/json", []string{"after", "attempt", "limit", "search", "tenant_id"}},
			{doc.Paths[path+"/download"].Get, "200", "text/plain", []string{"after", "attempt", "limit", "search", "tenant_id"}},
			{doc.Paths[path].Delete, "202", "application/json", []string{"tenant_id"}},
		} {
			if tc.op == nil {
				t.Fatalf("missing archive operation for %s", path)
			}
			if tc.op.Summary == "" || summaries[tc.op.Summary] {
				t.Errorf("archive operations need distinct titles: %q", tc.op.Summary)
			}
			summaries[tc.op.Summary] = true
			var queries []string
			for _, param := range tc.op.Parameters {
				if param.In == "query" {
					queries = append(queries, param.Name)
					if (param.Name == "limit" || param.Name == "attempt") && (param.Schema.Minimum == nil || *param.Schema.Minimum != 0) {
						t.Errorf("%s must accept %s=0", tc.op.OperationID, param.Name)
					}
				}
			}
			slices.Sort(queries)
			if !slices.Equal(queries, tc.queries) {
				t.Errorf("%s query parameters = %v, want %v", tc.op.OperationID, queries, tc.queries)
			}
			media, ok := tc.op.Responses[tc.status].Content[tc.media]
			if !ok {
				t.Errorf("%s missing %s %s response", tc.op.OperationID, tc.status, tc.media)
			}
			if tc.status == "202" && (media.Schema.Ref != "#/components/schemas/CleanupReceipt" || media.Example != (cleanupReceipt{State: "requested"})) {
				t.Errorf("%s must return the asynchronous cleanup receipt: %+v", tc.op.OperationID, media)
			}
		}
	}
}
