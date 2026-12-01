//go:build integration

package http

import (
	"encoding/json"
	"errors"
	"net/http"
	"testing"
	"time"

	"orbitjob/internal/admin/app/account"
	"orbitjob/internal/admin/bootstrap"
	"orbitjob/internal/admin/http/middleware"
)

func TestMemberAccessHistoryThroughAdminRole(t *testing.T) {
	server, db, _, stores := newIntegrationServerWithIdentity(t, true)
	defer server.Close()
	seedConsoleWorkspacePresets(t, db)
	var adminAllowed, runtimeAllowed bool
	if err := db.QueryRow(`SELECT
		has_function_privilege('orbitjob_admin','orbitjob_identity_member_access_history(text,jsonb)','execute'),
		has_function_privilege('orbitjob_runtime','orbitjob_identity_member_access_history(text,jsonb)','execute')`).Scan(&adminAllowed, &runtimeAllowed); err != nil {
		t.Fatal(err)
	}
	if !adminAllowed || runtimeAllowed {
		t.Fatal("member history database function must be available to Admin and denied to the runtime role")
	}
	ctx := t.Context()
	service := stores.accounts
	const password = "A longer integration-only account phrase 31"
	setup, err := service.IssueInstallationCapability(ctx, "setup", "", 15*time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := service.Setup(ctx, setup.Token, "install-owner", password, "Installation owner"); err != nil {
		t.Fatal(err)
	}
	login := func(username string) (account.Session, string) {
		t.Helper()
		session, secret, err := service.Login(ctx, username, password, false)
		if err != nil {
			t.Fatal(err)
		}
		return session, secret
	}
	install, _ := login("install-owner")
	other, err := service.CreateWorkspace(ctx, install.ID, "Night shift", "night-shift")
	if err != nil {
		t.Fatal(err)
	}
	provision := func(username string) string {
		t.Helper()
		created, err := service.ProvisionAccount(ctx, install.ID, username, username)
		if err != nil {
			t.Fatal(err)
		}
		if err := service.ResetPassword(ctx, created.PasswordSetup.Token, password); err != nil {
			t.Fatal(err)
		}
		return created.User.ID
	}
	adminID, memberID := provision("workspace-manager"), provision("job-reviewer")
	otherOnlyID := provision("other-shift")
	add := func(tenant, username, role, policy string) {
		t.Helper()
		if _, err := service.AddMember(ctx, install.ID, account.Grant{
			TenantID: tenant, Username: username, Role: role, PolicyIDs: []string{policy},
		}); err != nil {
			t.Fatal(err)
		}
	}
	const workspace = bootstrap.DefaultTenantID
	const reviewer = "00000000000000000000000015"
	add(workspace, "workspace-manager", account.RoleAdmin, "00000000000000000000000014")
	add(workspace, "job-reviewer", account.RoleViewer, reviewer)
	add(other.ID, "job-reviewer", account.RoleViewer, reviewer)
	add(other.ID, "other-shift", account.RoleViewer, reviewer)
	admin, adminCookie := login("workspace-manager")
	_, memberCookie := login("job-reviewer")
	read := func(cookie, tenant, member string, want int) *http.Response {
		t.Helper()
		req, err := http.NewRequestWithContext(ctx, "GET", server.URL+"/api/v1/auth/members/"+member+"/access-history?tenant_id="+tenant, nil)
		if err != nil {
			t.Fatal(err)
		}
		if cookie != "" {
			req.AddCookie(&http.Cookie{Name: middleware.LocalSessionCookieName, Value: cookie})
		}
		resp, err := server.Client().Do(req)
		if err != nil {
			t.Fatal(err)
		}
		requireStatus(t, resp, want)
		return resp
	}
	var empty account.MemberAccessHistory
	decodeJSON(t, read(adminCookie, workspace, memberID, 200), &empty)
	if empty.Items == nil || len(empty.Items) != 0 || empty.HasMore {
		t.Fatal("initial membership is not an access update")
	}
	role := account.RoleViewer
	status := "disabled"
	if err := service.UpdateMember(ctx, admin.ID, memberID, workspace, account.MemberChange{Role: &role, PolicyIDs: []string{reviewer}}); err != nil {
		t.Fatal(err)
	}
	if err := service.UpdateMember(ctx, install.ID, memberID, other.ID, account.MemberChange{Status: &status}); err != nil {
		t.Fatal(err)
	}
	// Seed older rows to test ordering, truncation and the allowlisted response.
	if _, err := db.Exec(`INSERT INTO audit_events(tenant_id,actor_type,event_type,resource_type,resource_id,diff,created_at)
		SELECT $1,'system','membership.updated','membership',$2,'{"status":"active","private":"hidden payload"}',
		       now()-interval '1 day'-n*interval '1 second' FROM generate_series(1,21) AS n`, workspace, memberID); err != nil {
		t.Fatal(err)
	}
	var page struct {
		Items   []json.RawMessage `json:"items"`
		HasMore bool              `json:"has_more"`
	}
	decodeJSON(t, read(adminCookie, workspace, memberID, 200), &page)
	if len(page.Items) != 20 || !page.HasMore {
		t.Fatalf("expected bounded history, got %d rows and has_more=%t", len(page.Items), page.HasMore)
	}
	var event account.MemberAccessEvent
	if err := json.Unmarshal(page.Items[0], &event); err != nil {
		t.Fatal(err)
	}
	if event.ID == "" || event.CreatedAt.IsZero() || event.ActorUsername != "workspace-manager" ||
		!event.RecordedAccess || event.Role != account.RoleViewer || event.Status != "" {
		t.Fatalf("unexpected committed membership event: %+v", event)
	}
	for _, raw := range page.Items {
		var fields map[string]any
		if err := json.Unmarshal(raw, &fields); err != nil {
			t.Fatal(err)
		}
		for field := range fields {
			switch field {
			case "id", "actor_username", "created_at", "recorded_access", "role", "status":
			default:
				t.Fatalf("unexpected audit response field %s", field)
			}
		}
	}
	read(memberCookie, workspace, memberID, 403).Body.Close()
	read(adminCookie, other.ID, memberID, 403).Body.Close()
	read(adminCookie, workspace, otherOnlyID, 404).Body.Close()
	read("", workspace, memberID, 401).Body.Close()
	if _, err := db.Exec(`UPDATE account_sessions SET recent_auth_at=now()-interval '1 hour' WHERE user_id=$1`, adminID); err != nil {
		t.Fatal(err)
	}
	var denied struct {
		Error struct{ Code string }
	}
	decodeJSON(t, read(adminCookie, workspace, memberID, 403), &denied)
	if denied.Error.Code != "recent_auth_required" {
		t.Fatalf("stale password confirmation returned %q", denied.Error.Code)
	}
	if _, err := service.MemberAccessHistory(ctx, admin.ID, workspace, memberID); !errors.Is(err, account.ErrRecentAuth) {
		t.Fatalf("identity database did not enforce fresh confirmation: %v", err)
	}
	if err := service.Reauthenticate(ctx, admin.ID, password); err != nil {
		t.Fatal(err)
	}
	read(adminCookie, workspace, memberID, 200).Body.Close()
}
