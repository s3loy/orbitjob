package http

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"orbitjob/internal/admin/definition"
	"orbitjob/internal/admin/http/middleware"
	"orbitjob/internal/admin/logs"
	"orbitjob/internal/core/domain/policy"
)

type fakeDefinitions struct {
	called bool
	result *definition.Result
}

func (d *fakeDefinitions) Tenant(ns string) (string, bool) { return usecaseTestTenant, ns == "own" }
func (d *fakeDefinitions) Get(context.Context, string, string, string) (definition.Result, error) {
	d.called = true
	return definition.Result{}, nil
}
func (d *fakeDefinitions) Apply(context.Context, string, string, string, definition.ApplyRequest) (definition.Result, error) {
	d.called = true
	if d.result != nil {
		return *d.result, nil
	}
	return definition.Result{State: "validated"}, nil
}

func TestCheckedJobSchedulePreviewUsesCheckedSpec(t *testing.T) {
	for _, tc := range []struct {
		kind, state        string
		dryRun, hasPreview bool
	}{
		{"jobs", "validated", true, true},
		{"jobs", "accepted", false, false},
		{"workflows", "validated", true, false},
	} {
		t.Run(tc.kind+"/"+tc.state, func(t *testing.T) {
			gin.SetMode(gin.TestMode)
			h := NewHandler(nil, nil, nil)
			h.SetDefinitionBackend(&fakeDefinitions{result: &definition.Result{
				SpecJSON: `{"schedule":"CRON_TZ=America/New_York 30 8 * * 1"}`,
				State:    tc.state,
			}})
			r := gin.New()
			r.Use(testPrincipalMiddleware(usecaseTestTenant, "key", ""))
			r.Use(func(c *gin.Context) {
				middleware.SetDocuments(c, []policy.Document{{Statement: []policy.Statement{{Effect: policy.EffectAllow, Action: []string{"job:Apply", "workflow:Apply"}, Resource: []string{"orbitjob:*:*:*/*"}}}}})
			})
			h.Register(r)
			body := fmt.Sprintf(`{"spec_json":%q,"request_id":%q,"dry_run":%t}`, `{"schedule":"0 2 * * *"}`, uuid.NewString(), tc.dryRun)
			req := httptest.NewRequest("PUT", "/api/v1/definitions/"+tc.kind+"/own/task", strings.NewReader(body))
			req.Header.Set("Content-Type", "application/json")
			w := httptest.NewRecorder()
			r.ServeHTTP(w, req)
			var result definition.Result
			if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &result) != nil {
				t.Fatalf("definition response: HTTP %d", w.Code)
			}
			if (result.SchedulePreview != nil) != tc.hasPreview {
				t.Fatalf("unexpected preview presence for %s", tc.state)
			}
			if !tc.hasPreview {
				return
			}
			preview := result.SchedulePreview
			loc, err := time.LoadLocation(preview.TimeZone)
			if preview.TimeZone != "America/New_York" || err != nil || len(preview.Upcoming) != 3 {
				t.Fatalf("unexpected checked calendar: %+v", preview)
			}
			for _, at := range preview.Upcoming {
				if !at.After(preview.CalculatedAt) || at.In(loc).Weekday() != time.Monday || at.In(loc).Format("15:04") != "08:30" {
					t.Fatalf("preview did not use the checked calendar: %v", at)
				}
			}
		})
	}
}

type fakeLogReader struct {
	group   string
	locator *logs.Locator
	err     error
	calls   []logLocatorCall
}

type logLocatorCall struct {
	tenantID   string
	runID      int64
	functionID int64
	historyID  string
	attempt    int
}

func (r *fakeLogReader) Resolve(_ context.Context, tenant string, runID int64, attempt int) (logs.Locator, error) {
	r.calls = append(r.calls, logLocatorCall{tenantID: tenant, runID: runID, attempt: attempt})
	if r.locator != nil {
		return *r.locator, r.err
	}
	return logs.Locator{TenantID: tenant, Attempt: attempt}, r.err
}

func (r *fakeLogReader) ResolveFunction(_ context.Context, tenant string, functionID int64, historyID string, attempt int) (logs.Locator, error) {
	r.calls = append(r.calls, logLocatorCall{tenantID: tenant, functionID: functionID, historyID: historyID, attempt: attempt})
	if r.locator != nil {
		return *r.locator, r.err
	}
	return logs.Locator{TenantID: tenant, Attempt: attempt, GroupID: r.group}, r.err
}

type fakeLogBackend struct {
	called bool
	calls  []logSnapshotCall
	result *logs.Result
}

type logSnapshotCall struct {
	locator logs.Locator
	request logs.Request
}

func (b *fakeLogBackend) Read(_ context.Context, locator logs.Locator, request logs.Request) (logs.Result, error) {
	b.called = true
	b.calls = append(b.calls, logSnapshotCall{locator: locator, request: request})
	if b.result != nil {
		return *b.result, nil
	}
	return logs.Result{State: "ready", Text: "bounded"}, nil
}
func TestDefinitionRoutesDenyWithoutApplyAndRefuseForeignTargets(t *testing.T) {
	for _, test := range []struct {
		name, action, group, path, body string
		status                          int
	}{
		{"read does not imply apply", "job:Get", "", "/api/v1/definitions/jobs/own/task", `{"spec_json":"{}"}`, 403},
		{"foreign namespace", "job:Apply", "", "/api/v1/definitions/jobs/foreign/task", `{"spec_json":"{}"}`, 403},
		{"foreign tenant", "job:Apply", "", "/api/v1/definitions/jobs/own/task?tenant_id=foreign", `{"spec_json":"{}"}`, 403},
		{"group refused", "job:Apply", "group", "/api/v1/definitions/jobs/own/task", `{"spec_json":"{}"}`, 403},
		{"unknown metadata refused", "job:Apply", "", "/api/v1/definitions/jobs/own/task", `{"spec_json":"{}","metadata":{"finalizers":["x"]}}`, 400},
		{"bounded request", "job:Apply", "", "/api/v1/definitions/jobs/own/task", `{"spec_json":"` + strings.Repeat("x", 270000) + `"}`, 400},
		{"independent apply", "job:Apply", "", "/api/v1/definitions/jobs/own/task", `{"spec_json":"{}","dry_run":true}`, 200},
	} {
		t.Run(test.name, func(t *testing.T) {
			gin.SetMode(gin.TestMode)
			h := NewHandler(nil, nil, nil)
			d := &fakeDefinitions{}
			h.SetDefinitionBackend(d)
			r := gin.New()
			r.Use(testPrincipalMiddleware(usecaseTestTenant, "key", test.group))
			r.Use(func(c *gin.Context) {
				middleware.SetDocuments(c, []policy.Document{{Statement: []policy.Statement{{Effect: policy.EffectAllow, Action: []string{test.action}, Resource: []string{"orbitjob:*:*:*/*"}}}}})
			})
			h.Register(r)
			req := httptest.NewRequest("PUT", test.path, strings.NewReader(test.body))
			req.Header.Set("Content-Type", "application/json")
			w := httptest.NewRecorder()
			r.ServeHTTP(w, req)
			if w.Code != test.status {
				t.Fatalf("HTTP %d wanted %d: %s", w.Code, test.status, w.Body.String())
			}
			if d.called != (test.status == 200) {
				t.Fatal("rejected request reached mutation")
			}
		})
	}
}
func TestLogRoutesAuthorizeActualFunctionParent(t *testing.T) {
	for _, test := range []struct {
		name, path, group, actual, action, arn string
		deny                                   bool
		status                                 int
	}{
		{"missing independent grant", "/api/v1/instances/11/attempts/1/logs", "", "", "instance:Get", "orbitjob:*:*:*/*", false, 403},
		{"group cannot tunnel instance", "/api/v1/instances/11/attempts/1/logs", "group", "group", "instance:ReadLogs", "orbitjob:*:*:*/*", false, 403},
		{"own grouped function", "/api/v1/functions/7/runs/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/attempts/1/logs", "group", "group", "function:ReadLogs", "orbitjob:*:group:function/7", false, 200},
		{"ungrouped credential with exact group grant", "/api/v1/functions/7/runs/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/attempts/1/logs", "", "group", "function:ReadLogs", "orbitjob:*:group:function/7", false, 200},
		{"other exact function", "/api/v1/functions/7/runs/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/attempts/1/logs", "", "group", "function:ReadLogs", "orbitjob:*:group:function/8", false, 403},
		{"function read does not imply logs", "/api/v1/functions/7/runs/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/attempts/1/logs", "", "group", "function:Get", "orbitjob:*:group:function/7", false, 403},
		{"wrong grouped function", "/api/v1/functions/7/runs/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/attempts/1/logs", "group", "other", "function:ReadLogs", "orbitjob:*:*:*/*", false, 403},
		{"actual group deny", "/api/v1/functions/7/runs/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/attempts/1/logs", "", "group", "function:ReadLogs", "orbitjob:*:*:*/*", true, 403},
		{"no pod locator", "/api/v1/instances/11/attempts/1/logs?pod=foreign", "", "", "instance:ReadLogs", "orbitjob:*:*:*/*", false, 400},
		{"limits bound", "/api/v1/instances/11/attempts/1/logs?limit_bytes=65537", "", "", "instance:ReadLogs", "orbitjob:*:*:*/*", false, 400},
		{"zero limits select defaults", "/api/v1/instances/11/attempts/1/logs?tail_lines=0&limit_bytes=0", "", "", "instance:ReadLogs", "orbitjob:*:*:*/*", false, 200},
		{"maximum limits accepted", "/api/v1/instances/11/attempts/1/logs?tail_lines=500&limit_bytes=65536", "", "", "instance:ReadLogs", "orbitjob:*:*:*/*", false, 200},
		{"negative line limit refused", "/api/v1/instances/11/attempts/1/logs?tail_lines=-1", "", "", "instance:ReadLogs", "orbitjob:*:*:*/*", false, 400},
		{"negative byte limit refused", "/api/v1/instances/11/attempts/1/logs?limit_bytes=-1", "", "", "instance:ReadLogs", "orbitjob:*:*:*/*", false, 400},
		{"line limit bound", "/api/v1/instances/11/attempts/1/logs?tail_lines=501", "", "", "instance:ReadLogs", "orbitjob:*:*:*/*", false, 400},
		{"function zero limits select defaults", "/api/v1/functions/7/runs/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/attempts/1/logs?tail_lines=0&limit_bytes=0", "group", "group", "function:ReadLogs", "orbitjob:*:group:function/7", false, 200},
		{"own instance", "/api/v1/instances/11/attempts/1/logs", "", "", "instance:ReadLogs", "orbitjob:*:*:instance/11", false, 200},
		{"other exact instance", "/api/v1/instances/12/attempts/1/logs", "", "", "instance:ReadLogs", "orbitjob:*:*:instance/11", false, 403},
	} {
		t.Run(test.name, func(t *testing.T) {
			gin.SetMode(gin.TestMode)
			h := NewHandler(nil, nil, nil)
			reader := &fakeLogReader{group: test.actual}
			backend := &fakeLogBackend{}
			h.SetLogBackend(reader, backend)
			r := gin.New()
			r.Use(testPrincipalMiddleware(usecaseTestTenant, "key", test.group))
			r.Use(func(c *gin.Context) {
				statements := []policy.Statement{{Effect: policy.EffectAllow, Action: []string{test.action}, Resource: []string{test.arn}}}
				if test.deny {
					statements = append(statements, policy.Statement{Effect: policy.EffectDeny, Action: []string{"function:ReadLogs"}, Resource: []string{"orbitjob:*:group:function/7"}})
				}
				middleware.SetDocuments(c, []policy.Document{{Statement: statements}})
			})
			h.Register(r)
			w := httptest.NewRecorder()
			r.ServeHTTP(w, httptest.NewRequest("GET", test.path, nil))
			if w.Code != test.status {
				t.Fatalf("HTTP%d wanted%d: %s", w.Code, test.status, w.Body.String())
			}
			if backend.called != (test.status == 200) {
				t.Fatal("denied or invalid query reached logs")
			}
		})
	}
}

func TestLogResourceResolversCanonicalizeNumericIDs(t *testing.T) {
	gin.SetMode(gin.TestMode)
	h := NewHandler(nil, nil, nil)
	h.SetLogBackend(&fakeLogReader{group: "group"}, &fakeLogBackend{})
	archive := &archiveFixture{}
	h.SetArchiveBackend(archive, archive)
	const id = 73
	wireID := fmt.Sprintf("%04d", id)
	for _, tc := range []struct {
		name, action, group, kind string
		resolve                   middleware.ResourceResolver
		params                    gin.Params
	}{
		{"instance snapshot", "instance:ReadLogs", "*", "instance", instanceLogARN, gin.Params{{Key: "run_id", Value: wireID}}},
		{"instance archive", "instance:DeleteLogs", "*", "instance", h.archiveResource(false), gin.Params{{Key: "run_id", Value: wireID}}},
		{"function snapshot", "function:ReadLogs", "group", "function", h.functionLogResource, gin.Params{
			{Key: "id", Value: wireID}, {Key: "run_id", Value: uuid.NewString()}, {Key: "attempt", Value: "1"},
		}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			c, _ := gin.CreateTestContext(httptest.NewRecorder())
			c.Request = httptest.NewRequest("GET", "/", nil)
			c.Params = tc.params
			middleware.SetPrincipal(c, middleware.Principal{Kind: middleware.KindTenant, TenantID: usecaseTestTenant})
			target, err := tc.resolve(c)
			if err != nil {
				t.Fatal(err)
			}
			want := policy.ARN{Tenant: usecaseTestTenant, Group: tc.group, Type: tc.kind, ID: fmt.Sprint(id)}
			if target != want {
				t.Fatalf("target = %+v, want %+v", target, want)
			}
			docs := []policy.Document{{Statement: []policy.Statement{
				{Effect: policy.EffectAllow, Action: []string{tc.action}, Resource: []string{"orbitjob:*:*:*/*"}},
				{Effect: policy.EffectDeny, Action: []string{tc.action}, Resource: []string{want.String()}},
			}}}
			if decision := policy.Evaluate(docs, policy.Request{Action: tc.action, Resource: target}); decision != policy.DecisionDeny {
				t.Fatalf("exact deny for resolved resource returned %v", decision)
			}
		})
	}
}
