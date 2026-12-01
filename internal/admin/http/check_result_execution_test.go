package http

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	checkrunquery "orbitjob/internal/admin/app/checkrun/query"
	"orbitjob/internal/core/domain/policy"
	"orbitjob/internal/platform/scan"
)

func TestCheckResultLinksOnlyIndependentlyReadableExecution(t *testing.T) {
	tenant, otherTenant, group := scan.GenerateID(), scan.GenerateID(), scan.GenerateID()
	allowCheck := evidenceGrant(tenant, group, "checkrun", "7", readCheckResultAction, policy.EffectAllow)
	allowRun := evidenceGrant(tenant, "*", "instance", "28", readInstanceAction, policy.EffectAllow)
	denyRun := evidenceGrant(tenant, "*", "instance", "28", readInstanceAction, policy.EffectDeny)
	for _, tc := range []struct {
		name, keyGroup string
		runGrants      []policy.Document
		want           bool
	}{
		{name: "separate exact grant", runGrants: []policy.Document{allowRun}, want: true},
		{name: "check access only"},
		{name: "explicit deny", runGrants: []policy.Document{allowRun, denyRun}},
		{name: "wrong Run", runGrants: []policy.Document{
			evidenceGrant(tenant, "*", "instance", "29", readInstanceAction, policy.EffectAllow),
		}},
		{name: "wrong tenant", runGrants: []policy.Document{
			evidenceGrant(otherTenant, "*", "instance", "28", readInstanceAction, policy.EffectAllow),
		}},
		{name: "group-bound credential", keyGroup: group, runGrants: []policy.Document{allowRun}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			run := int64(28)
			h := NewHandler(nil, nil, nil)
			h.SetEvidenceScopeReader(stubEvidenceScopes{group: group})
			h.SetGetCheckRunUseCase(&stubGetCheckRunUseCase{out: checkrunquery.GetResult{
				ID: 7, TenantID: tenant, Status: "failed", ExecutionRunID: &run,
			}})
			documents := append([]policy.Document{allowCheck}, tc.runGrants...)
			w := httptest.NewRecorder()
			evidenceTestRouter(h, tenant, tc.keyGroup, documents).
				ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/v1/check-runs/7", nil))
			var result checkrunquery.GetResult
			if err := json.Unmarshal(w.Body.Bytes(), &result); err != nil || w.Code != http.StatusOK || result.ID != 7 {
				t.Fatalf("read Check result: status=%d, id=%d, error=%v", w.Code, result.ID, err)
			}
			if (result.ExecutionRunID != nil) != tc.want || (tc.want && *result.ExecutionRunID != run) {
				t.Fatalf("unexpected execution reference: %v", result.ExecutionRunID)
			}
		})
	}
}
