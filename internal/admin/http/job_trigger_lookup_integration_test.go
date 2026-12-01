//go:build integration

package http

import (
	"fmt"
	"io"
	"net/http"
	"net/url"
	"testing"

	jobcommand "orbitjob/internal/admin/app/job/command"
)

func TestRecoverRetainedTriggerForInactiveRevision(t *testing.T) {
	server, db, bootstrapKey := newIntegrationServer(t)
	defer server.Close()
	client := server.Client()
	createTenant := func(slug string) string {
		t.Helper()
		response := postJSON(t, client, server.URL+"/api/v1/tenants", bootstrapKey,
			map[string]any{"slug": slug, "name": slug, "status": "active"})
		requireStatus(t, response, http.StatusCreated)
		var tenant struct{ ID string }
		decodeJSON(t, response, &tenant)
		return tenant.ID
	}
	type credential struct{ ID, Key string }
	createKey := func(tenantID string, policies []string) credential {
		t.Helper()
		response := postJSON(t, client, server.URL+"/api/v1/tenants/"+tenantID+"/api_keys", bootstrapKey,
			map[string]any{"policies": policies})
		requireStatus(t, response, http.StatusCreated)
		var issued credential
		decodeJSON(t, response, &issued)
		return issued
	}
	tenantID := createTenant("trigger-recovery")
	otherTenantID := createTenant("trigger-recovery-other")
	policies := []string{tenantAdminPolicyID}
	caller := createKey(tenantID, policies)
	otherCaller := createKey(tenantID, policies)
	unauthorized := createKey(tenantID, []string{})
	foreign := createKey(otherTenantID, policies)

	const source = "original-trigger-source"
	const requestKey = "original-trigger-request"
	revision := seedDefinition(t, db, tenantID, source, "original-trigger")
	triggerURL := fmt.Sprintf("%s/api/v1/jobs/%d/trigger", server.URL, revision)
	published := postJSONHeader(t, server, triggerURL, caller.Key,
		map[string]string{idempotencyKeyHeader: requestKey}, nil)
	requireStatus(t, published, http.StatusCreated)
	var receipt jobcommand.TriggerResult
	decodeJSON(t, published, &receipt)
	if receipt.OccurrenceKey == "" {
		t.Fatal("publisher did not return an occurrence")
	}
	readTrigger := func(revisionID int64, sourceUID, key, requestIdentity string) *http.Response {
		t.Helper()
		query := url.Values{"source_uid": {sourceUID}}
		target := fmt.Sprintf("%s/api/v1/jobs/%d/trigger?%s", server.URL, revisionID, query.Encode())
		req, err := http.NewRequest(http.MethodGet, target, nil)
		if err != nil {
			t.Fatal(err)
		}
		req.Header.Set("Authorization", "Bearer "+key)
		if requestIdentity != "" {
			req.Header.Set(idempotencyKeyHeader, requestIdentity)
		}
		resp, err := client.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		return resp
	}
	checkStatus := func(resp *http.Response, want int) {
		t.Helper()
		defer func() { _ = resp.Body.Close() }()
		requireStatus(t, resp, want)
		_, _ = io.Copy(io.Discard, resp.Body)
	}
	earlyRead := readTrigger(revision, source, caller.Key, requestKey)
	if earlyRead.Header.Get("Cache-Control") != "no-store" {
		t.Fatal("an unconfirmed trigger response must not be cached")
	}
	checkStatus(earlyRead, http.StatusNotFound)

	ctx := t.Context()
	if _, err := db.ExecContext(ctx, `INSERT INTO job_run_control_plane
		(tenant_id, source_uid, revision_id, occurrence_key, trigger, actor, phase)
		VALUES ($1,$2,$3,$4,'Manual',$5,'Succeeded')`,
		tenantID, source, revision, receipt.OccurrenceKey, caller.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := db.ExecContext(ctx, `UPDATE job_definition_revisions SET is_active=false WHERE id=$1`, revision); err != nil {
		t.Fatal(err)
	}
	var nextVersion int64
	if err := db.QueryRowContext(ctx, `INSERT INTO job_definition_revisions
		(tenant_id,source_mode,source_uid,source_namespace,source_name,generation,spec_hash,normalized_spec,is_active,actor)
		VALUES ($1,'kubernetes',$2,'orbitjob-system','original-trigger',2,$3,'{}',true,'integration-test') RETURNING id`,
		tenantID, source, "next").Scan(&nextVersion); err != nil {
		t.Fatal(err)
	}
	checkStatus(postJSONHeader(t, server, triggerURL, caller.Key,
		map[string]string{idempotencyKeyHeader: requestKey}, nil), http.StatusNotFound)
	read := readTrigger(revision, source, caller.Key, requestKey)
	requireStatus(t, read, http.StatusOK)
	if read.Header.Get("Cache-Control") != "no-store" {
		t.Fatal("trigger evidence response must not be cached")
	}
	var recovered jobcommand.TriggerLookupResult
	decodeJSON(t, read, &recovered)
	if recovered.RevisionID != revision || recovered.SourceUID != source || recovered.OccurrenceKey != receipt.OccurrenceKey {
		t.Fatal("read did not recover the exact original trigger")
	}
	for _, tc := range []struct {
		revision int64
		source   string
		key      string
		identity string
		want     int
	}{
		{revision, source, otherCaller.Key, requestKey, http.StatusNotFound},
		{revision, source, foreign.Key, requestKey, http.StatusNotFound},
		{revision, "another-source", caller.Key, requestKey, http.StatusNotFound},
		{nextVersion, source, caller.Key, requestKey, http.StatusNotFound},
		{revision, source, caller.Key, "another-request", http.StatusNotFound},
		{revision, source, unauthorized.Key, requestKey, http.StatusForbidden},
		{revision, source, caller.Key, "", http.StatusBadRequest},
		{revision, "", caller.Key, requestKey, http.StatusBadRequest},
	} {
		checkStatus(readTrigger(tc.revision, tc.source, tc.key, tc.identity), tc.want)
	}
	var count int
	if err := db.QueryRowContext(ctx, `SELECT count(*) FROM job_run_control_plane WHERE tenant_id=$1 AND source_uid=$2`, tenantID, source).Scan(&count); err != nil || count != 1 {
		t.Fatalf("recovery changed the ledger count to %d: %v", count, err)
	}
}
