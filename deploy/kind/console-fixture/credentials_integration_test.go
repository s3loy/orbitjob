//go:build integration

package main

import (
	"context"
	"database/sql"
	"errors"
	"net/url"
	"os"
	"path/filepath"
	"testing"

	"orbitjob/internal/admin/app/account"
	"orbitjob/internal/admin/bootstrap"
	adminpostgres "orbitjob/internal/admin/store/postgres"
	"orbitjob/internal/core/domain/apikey"
	"orbitjob/internal/core/domain/audit"
	"orbitjob/internal/platform/migrate"
	"orbitjob/internal/platform/postgrestest"
	"orbitjob/internal/platform/scan"

	"github.com/lib/pq"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/client-go/kubernetes/fake"
)

func TestMain(m *testing.M) { os.Exit(postgrestest.Run(m)) }

func TestCredentialSetPreservesBootstrappedAdmin(t *testing.T) {
	ctx := context.Background()
	db, password := openBootstrappedFixture(t, ctx)
	before := readInitialAdmin(t, ctx, db)
	if before.claimedAt == "" || before.status != "active" || !before.installationAdmin ||
		before.membershipRole != "admin" || before.membershipStatus != "active" ||
		account.VerifyPassword(password, before.passwordHash) != nil {
		t.Fatal("Helm bootstrap did not create the expected administrator and installation claim")
	}

	path := filepath.Join(t.TempDir(), "credentials.json")
	o := options{manifest: path, tenant: bootstrap.DefaultTenantID}
	execute := executeFixtureTransaction(db)
	if err := createCredentialSet(ctx, o, execute); err != nil {
		t.Fatalf("prepare fixtures with the initial admin present: %v", err)
	}
	state := readCredentialState(t, path)
	if state["authPrepared"] != true {
		t.Fatal("fixture credential preparation was not recorded")
	}
	for _, id := range state["userIds"].([]any) {
		if id == before.id {
			t.Fatal("the fixture manifest claims ownership of the initial admin")
		}
	}
	if after := readInitialAdmin(t, ctx, db); after != before {
		t.Fatal("fixture preparation changed the initial admin or installation claim")
	}
	if err := retireCredentials(ctx, o, execute); err != nil {
		t.Fatalf("retire fixture credentials: %v", err)
	}
	if readCredentialState(t, path)["retired"] != true {
		t.Fatal("fixture credential retirement was not recorded")
	}
	if after := readInitialAdmin(t, ctx, db); after != before {
		t.Fatal("fixture retirement changed the initial admin or installation claim")
	}
}

func TestCredentialSetRejectsAdditionalExistingAccount(t *testing.T) {
	ctx := context.Background()
	db, _ := openBootstrappedFixture(t, ctx)
	before := readInitialAdmin(t, ctx, db)
	unrelated := scan.GenerateID()
	if _, err := db.ExecContext(ctx, `
		INSERT INTO account_users(id,username,password_hash) VALUES($1,'unrelated-account',$2)
	`, unrelated, before.passwordHash); err != nil {
		t.Fatalf("create unrelated account: %v", err)
	}

	path := filepath.Join(t.TempDir(), "credentials.json")
	o := options{manifest: path, tenant: bootstrap.DefaultTenantID}
	err := createCredentialSet(ctx, o, executeFixtureTransaction(db))
	var pgErr *pq.Error
	if !errors.As(err, &pgErr) || pgErr.Message != "browser fixtures require a fresh dedicated installation" {
		t.Fatalf("expected the fixture installation guard to reject the existing account, got %v", err)
	}
	if readCredentialState(t, path)["authPrepared"] != false {
		t.Fatal("rejected fixture credential preparation was recorded as successful")
	}
	if after := readInitialAdmin(t, ctx, db); after != before {
		t.Fatal("rejected fixture preparation changed the initial admin or installation claim")
	}
	var users, fixtureKeys int
	var status string
	if err := db.QueryRowContext(ctx, `
		SELECT (SELECT count(*) FROM account_users),
		       (SELECT count(*) FROM api_keys WHERE created_by LIKE 'console-installed-%'), status
		FROM account_users WHERE id=$1
	`, unrelated).Scan(&users, &fixtureKeys, &status); err != nil {
		t.Fatalf("read state after rejected fixture preparation: %v", err)
	}
	if users != 2 || fixtureKeys != 0 || status != "active" {
		t.Fatalf("unexpected state after rejected fixture preparation: %d users, %d fixture keys, unrelated account %s", users, fixtureKeys, status)
	}
}

func openBootstrappedFixture(t *testing.T, ctx context.Context) (*sql.DB, string) {
	t.Helper()
	db := postgrestest.Open(t)
	if err := postgrestest.SeedPresetPolicies(ctx, db); err != nil {
		t.Fatalf("restore migration-owned seeds: %v", err)
	}
	const password = "itest-admin"
	if err := migrate.EnsureRolePasswords(ctx, db, map[string]string{
		migrate.RoleMigrator: "itest-migrator",
		migrate.RoleAdmin:    password,
		migrate.RoleRuntime:  "itest-runtime",
	}); err != nil {
		t.Fatalf("provision deployment role passwords: %v", err)
	}
	var searchPath string
	if err := db.QueryRowContext(ctx, "SHOW search_path").Scan(&searchPath); err != nil {
		t.Fatalf("read integration schema search path: %v", err)
	}
	dsn, err := url.Parse(postgrestest.DSN(t))
	if err != nil {
		t.Fatal("parse integration database DSN")
	}
	dsn.User = url.UserPassword(migrate.RoleAdmin, password)
	query := dsn.Query()
	query.Set("search_path", searchPath)
	dsn.RawQuery = query.Encode()
	adminDB, err := sql.Open("postgres", dsn.String())
	if err != nil {
		t.Fatal("open deployment admin connection")
	}
	t.Cleanup(func() { _ = adminDB.Close() })

	// Both database calls run as orbitjob_admin, as the Helm bootstrap hook does.
	client := fake.NewSimpleClientset()
	writer := &bootstrap.K8sSecretWriter{Client: client, Namespace: fixtureNamespace}
	if _, err := bootstrap.EnsureDefault(ctx, adminDB, bootstrap.Options{Writer: writer}); err != nil {
		t.Fatalf("bootstrap default tenant and API key: %v", err)
	}
	created, err := bootstrap.EnsureInitialAdmin(ctx, adminpostgres.NewAccountRepository(adminDB), writer, "fixture-bootstrap-job")
	if err != nil || !created {
		t.Fatalf("bootstrap initial admin: created=%t, err=%v", created, err)
	}
	secret, err := client.CoreV1().Secrets(fixtureNamespace).Get(ctx, "orbitjob-initial-admin", metav1.GetOptions{})
	if err != nil {
		t.Fatalf("read bootstrap admin Secret: %v", err)
	}
	return db, secret.StringData["password"]
}

type initialAdminState struct {
	id, passwordHash, status         string
	membershipRole, membershipStatus string
	claimedAt                        string
	installationAdmin                bool
}

func readInitialAdmin(t *testing.T, ctx context.Context, db *sql.DB) initialAdminState {
	t.Helper()
	var state initialAdminState
	if err := db.QueryRowContext(ctx, `
		SELECT u.id, u.password_hash, u.status, m.role, m.status, i.claimed_at::text, u.installation_admin
		FROM account_users u
		JOIN account_memberships m ON m.user_id=u.id AND m.tenant_id=$1
		CROSS JOIN account_installation i
		WHERE u.username='admin' AND i.singleton
	`, bootstrap.DefaultTenantID).Scan(
		&state.id, &state.passwordHash, &state.status, &state.membershipRole, &state.membershipStatus, &state.claimedAt, &state.installationAdmin,
	); err != nil {
		t.Fatalf("read bootstrap admin and installation claim: %v", err)
	}
	return state
}

func executeFixtureTransaction(db *sql.DB) func(context.Context, options, string) error {
	return func(ctx context.Context, _ options, input string) error {
		conn, err := db.Conn(ctx)
		if err != nil {
			return err
		}
		defer func() { _ = conn.Close() }()
		if _, err = conn.ExecContext(ctx, input); err != nil {
			_, _ = conn.ExecContext(ctx, "ROLLBACK")
		}
		return err
	}
}

func TestCredentialRetirementRecoversAuditedCreatorsWithoutJournals(t *testing.T) {
	db := postgrestest.Open(t)
	ctx := context.Background()
	owner := "console-installed-123456789"
	tenant, foreign := scan.GenerateID(), scan.GenerateID()
	for _, id := range []string{tenant, foreign} {
		if _, err := db.ExecContext(ctx, "INSERT INTO tenants(id,name,slug) VALUES($1,$2,$3)", id, id, id); err != nil {
			t.Fatal(err)
		}
	}
	user, unrelatedUser, seed := scan.GenerateID(), scan.GenerateID(), scan.GenerateID()
	passwordHash, err := account.HashPassword("fixture-password-local-only")
	if err != nil {
		t.Fatal(err)
	}
	for _, row := range []struct{ id, username string }{{user, owner + "-key"}, {unrelatedUser, "unrelated-account"}} {
		if _, err := db.ExecContext(ctx, "INSERT INTO account_users(id,username,display_name,password_hash) VALUES($1,$2,$2,$3)", row.id, row.username, passwordHash); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := db.ExecContext(ctx, `INSERT INTO api_keys(id,tenant_id,kind,name,key_hash,key_prefix,created_by)
	 VALUES($1,$2,'tenant','seed','unused-test-key-hash','otj_fixture',$3)`, seed, tenant, owner); err != nil {
		t.Fatal(err)
	}
	repository := adminpostgres.NewAPIKeyRepository(db)
	create := func(actor, kind, target string) string {
		t.Helper()
		id := scan.GenerateID()
		// Use the production persistence path, whose created_by is a tenant ID,
		// while the transaction records the authenticated actor separately.
		input := apikey.PersistInput{ID: id, TenantID: target, Name: "created-during-test", KeyHash: "unused-test-key-hash", KeyPrefix: "otj_fixture", BoundBy: target}
		event := audit.Event{TenantID: target, ActorID: actor, EventType: audit.EventCreate, ResourceType: audit.ResourceAPIKey, ResourceID: id}
		if err := repository.Create(audit.WithActor(ctx, actor, kind), input, event); err != nil {
			t.Fatal(err)
		}
		return id
	}
	child := create(seed, "api_key", tenant)
	grandchild := create(child, "api_key", tenant)
	humanChild := create(user, "user", foreign)
	unrelated := create(unrelatedUser, "user", tenant)
	// A mismatched-tenant audit row cannot claim an unrelated persisted key.
	if _, err := db.ExecContext(ctx, `INSERT INTO audit_events(tenant_id,actor_type,actor_id,event_type,resource_type,resource_id)
	 VALUES($1,'user',$2,'create','apikey',$3)`, foreign, user, unrelated); err != nil {
		t.Fatal(err)
	}
	path := filepath.Join(t.TempDir(), "credentials.json")
	state := map[string]any{"prefix": owner, "context": fixtureContext, "namespace": fixtureNamespace,
		"userIds": []string{user}, "retired": false}
	if err := writePrivateJSON(path, state); err != nil {
		t.Fatal(err)
	}
	if err := retireCredentials(ctx, options{manifest: path}, func(ctx context.Context, _ options, input string) error {
		_, err := db.ExecContext(ctx, input)
		return err
	}); err != nil {
		t.Fatal(err)
	}
	for _, id := range []string{seed, child, grandchild, humanChild, unrelated} {
		var revoked sql.NullTime
		if err := db.QueryRowContext(ctx, "SELECT revoked_at FROM api_keys WHERE id=$1", id).Scan(&revoked); err != nil {
			t.Fatal(err)
		}
		if revoked.Valid != (id != unrelated) {
			t.Errorf("key %s revoked=%v; unrelated=%v", id, revoked.Valid, id == unrelated)
		}
	}
	for _, id := range []string{user, unrelatedUser} {
		var status string
		if err := db.QueryRowContext(ctx, "SELECT status FROM account_users WHERE id=$1", id).Scan(&status); err != nil {
			t.Fatal(err)
		}
		if (status == "disabled") != (id == user) {
			t.Errorf("account %s has unexpected status %s", id, status)
		}
	}
	if readCredentialState(t, path)["retired"] != true {
		t.Fatal("successful database retirement was not recorded")
	}
}
