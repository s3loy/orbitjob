//go:build integration

package postgres

import (
	"context"
	"errors"
	"os"
	"testing"

	"orbitjob/internal/admin/app/account"
	"orbitjob/internal/core/domain/policy"
	"orbitjob/internal/platform/scan"
)

func TestWorkspaceAccessPresetsControlCollaboratorActions(t *testing.T) {
	db, service := accountFixture(t)
	raw, err := os.ReadFile("../../../../db/migrations/0029_workspace_access_presets.up.sql")
	if err != nil {
		t.Fatal(err)
	}
	// Restore the migration-owned presets the database fixture truncates.
	if _, err := db.Exec(string(raw)); err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	_, owner, _ := accountClaim(t, service, "workspace-owner")
	const tenant = "00000000000000000000000001"
	const reviewer = "00000000000000000000000015"
	const builder = "00000000000000000000000017"

	grant := account.Grant{
		TenantID: tenant, Role: account.RoleOperator, Username: "workload-builder", PolicyIDs: []string{builder},
	}
	invitation, err := service.Invite(ctx, owner.ID, grant)
	if err != nil {
		t.Fatalf("invite a builder without creating a workspace policy: %v", err)
	}
	member, err := service.AcceptInvitation(ctx, "", invitation.Token, grant.Username, accountTestPassword, "")
	if err != nil {
		t.Fatalf("accept a builder invitation: %v", err)
	}
	memberSession, _, err := service.Login(ctx, grant.Username, accountTestPassword, false)
	if err != nil {
		t.Fatal(err)
	}
	if member.InstallationAdmin {
		t.Fatal("a workload builder gained installation privileges")
	}
	if _, err := service.Invite(ctx, memberSession.ID, grant); !errors.Is(err, account.ErrForbidden) {
		t.Fatalf("a builder must not administer workspace membership: %v", err)
	}

	assertAllowed := func(tenantID, action, kind, id string, allowed bool) {
		t.Helper()
		documents, err := service.EffectiveDocuments(ctx, member.ID, tenant)
		if err != nil {
			t.Fatal(err)
		}
		got := policy.Evaluate(documents, policy.Request{
			Action:   action,
			Resource: policy.ARN{Tenant: tenantID, Group: "*", Type: kind, ID: id},
		}) == policy.DecisionAllow
		if got != allowed {
			t.Errorf("action %s in workspace %s allowed=%v, want %v", action, tenantID, got, allowed)
		}
	}
	assertAllowed(tenant, "job:Apply", "job", "execution/batch-check", true)
	assertAllowed(tenant, "workflow:Apply", "workflow", "execution/batch", true)
	assertAllowed(tenant, "workflow:Trigger", "workflow", "42", true)
	assertAllowed(tenant, "instance:ReadLogs", "instance", "23", true)
	assertAllowed(tenant, "instance:DeleteLogs", "instance", "23", false)
	assertAllowed(tenant, "apikey:Create", "apikey", "24", false)
	assertAllowed(scan.GenerateID(), "workflow:Apply", "workflow", "execution/batch", false)

	viewer := account.RoleViewer
	if err := service.UpdateMember(ctx, owner.ID, member.ID, tenant, account.MemberChange{
		Role: &viewer, PolicyIDs: []string{reviewer},
	}); err != nil {
		t.Fatalf("switch a builder to workspace review: %v", err)
	}
	assertAllowed(tenant, "workflow:Get", "workflow", "42", true)
	assertAllowed(tenant, "instance:Get", "instance", "23", true)
	assertAllowed(tenant, "workflow:Trigger", "workflow", "42", false)
	assertAllowed(tenant, "instance:ReadLogs", "instance", "23", false)
}
