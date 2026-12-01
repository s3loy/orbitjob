//go:build integration

package postgres

import (
	"context"
	"errors"
	"testing"

	"orbitjob/internal/admin/app/account"
)

func TestLastWorkspaceAdministratorHandoffUsesActiveAccountsAndSerializesDepartures(t *testing.T) {
	db, service := accountFixture(t)
	ctx := context.Background()
	workspace := "00000000000000000000000001"
	owner, session, _ := accountClaim(t, service, "departing-lead")
	provisioned, err := service.ProvisionAccount(ctx, session.ID, "incoming-lead", "")
	if err != nil {
		t.Fatal(err)
	}
	next := provisioned.User
	if _, err := service.AddMember(ctx, session.ID, account.Grant{
		TenantID: workspace, Username: next.Username, Role: account.RoleAdmin,
	}); err != nil {
		t.Fatal(err)
	}
	viewer, active, disabled := account.RoleViewer, "active", "disabled"
	assertBlocked := func(change account.MemberChange) {
		t.Helper()
		if err := service.UpdateMember(ctx, session.ID, owner.ID, workspace, change); !errors.Is(err, account.ErrLastWorkspaceAdmin) {
			t.Fatalf("expected the remaining workspace administrator to be preserved, got %v", err)
		}
	}
	assertBlocked(account.MemberChange{Role: &viewer})
	assertBlocked(account.MemberChange{Status: &disabled})

	if err := service.ResetPassword(ctx, provisioned.PasswordSetup.Token, accountTestPassword); err != nil {
		t.Fatal(err)
	}
	if err := service.UpdateUser(ctx, session.ID, next.ID, account.UserChange{Status: &disabled}); err != nil {
		t.Fatal(err)
	}
	assertBlocked(account.MemberChange{Role: &viewer})
	if err := service.UpdateUser(ctx, session.ID, next.ID, account.UserChange{Status: &active}); err != nil {
		t.Fatal(err)
	}
	if err := service.UpdateMember(ctx, session.ID, next.ID, workspace, account.MemberChange{Status: &disabled}); err != nil {
		t.Fatal(err)
	}
	assertBlocked(account.MemberChange{Role: &viewer})
	if err := service.UpdateMember(ctx, session.ID, next.ID, workspace, account.MemberChange{Status: &active}); err != nil {
		t.Fatal(err)
	}
	nextSession, _, err := service.Login(ctx, next.Username, accountTestPassword, false)
	if err != nil {
		t.Fatal(err)
	}

	auditTotal := func() int {
		t.Helper()
		var total int
		if err := db.QueryRow(`SELECT count(*) FROM audit_events WHERE tenant_id=$1 AND event_type='membership.updated'`, workspace).Scan(&total); err != nil {
			t.Fatal(err)
		}
		return total
	}
	before := auditTotal()
	depart := make(chan struct{})
	results := make(chan error, 2)
	go func() {
		<-depart
		results <- service.UpdateMember(ctx, session.ID, owner.ID, workspace, account.MemberChange{Role: &viewer})
	}()
	go func() {
		<-depart
		results <- service.UpdateMember(ctx, nextSession.ID, next.ID, workspace, account.MemberChange{Status: &disabled})
	}()
	close(depart)
	var completed, blocked int
	for range 2 {
		err := <-results
		switch {
		case err == nil:
			completed++
		case errors.Is(err, account.ErrLastWorkspaceAdmin):
			blocked++
		default:
			t.Fatalf("unexpected departure response: %v", err)
		}
	}
	if completed != 1 || blocked != 1 || auditTotal() != before+1 {
		t.Fatalf("concurrent departures completed=%d blocked=%d; only the committed change should be audited", completed, blocked)
	}
	var administrators int
	if err := db.QueryRow(`SELECT count(*) FROM account_memberships AS member
		JOIN account_users AS holder ON holder.id=member.user_id
		WHERE member.tenant_id=$1 AND member.role='admin' AND member.status='active'
			AND holder.status='active'`, workspace).Scan(&administrators); err != nil || administrators != 1 {
		t.Fatalf("remaining active administrators=%d err=%v", administrators, err)
	}
}
