package main

import (
	"bytes"
	"context"
	"crypto/rand"
	"database/sql"
	"errors"
	"io"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/DATA-DOG/go-sqlmock"

	"orbitjob/internal/platform/dbconfig"
)

func TestParseOptionsDefaults(t *testing.T) {
	opts, err := parseOptions([]string{"setup"})
	if err != nil {
		t.Fatal(err)
	}
	if opts.Mode != dbconfig.ModeBundled || opts.StatePath != ".runtime/database.json" || opts.RuntimeEnvPath != ".runtime/database.env" {
		t.Fatalf("options = %#v", opts)
	}
}

func TestParseOptionsRejectsUnknownMode(t *testing.T) {
	if _, err := parseOptions([]string{"setup", "--mode", "unknown"}); err == nil {
		t.Fatal("expected mode error")
	}
}

func TestParseOptionsRequiresExternalTargetForPreflight(t *testing.T) {
	for _, args := range [][]string{
		{"setup", "--check-only"},
		{"setup", "--mode", "external", "--check-only"},
		{"setup", "--mode", "external", "--expect-database", "production"},
		{"setup", "--mode", "external", "--expect-database", "", "--expect-user", ""},
		{"setup", "--mode", "external", "--reconfigure", "--expect-database", "production", "--expect-user", "installer"},
	} {
		if _, err := parseOptions(args); err == nil {
			t.Fatalf("parseOptions(%v) accepted invalid preflight options", args)
		}
	}
	args := []string{"setup", "--mode", "external", "--check-only", "--expect-database", "production", "--expect-user", "installer"}
	opts, err := parseOptions(args)
	if err != nil || !opts.CheckOnly || opts.ExpectedDatabase != "production" || opts.ExpectedUser != "installer" {
		t.Fatalf("parseOptions(%v) did not preserve the expected target: %v", args, err)
	}
}

func TestCheckOnlyDoesNotUseLocalOutputState(t *testing.T) {
	dir := t.TempDir()
	dsnFile := filepath.Join(dir, "bootstrap-dsn")
	stateFile := filepath.Join(dir, "db-state")
	runtimeFile := filepath.Join(dir, "db-env")
	const dsn = "postgres://installer:private-password@example.test/production?sslmode=disable"
	for path, content := range map[string]string{dsnFile: dsn, stateFile: "existing state", runtimeFile: "existing environment"} {
		if err := os.WriteFile(path, []byte(content), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	opts := setupOptions{Mode: dbconfig.ModeExternal, CheckOnly: true, BootstrapDSNFile: dsnFile,
		StatePath: stateFile, RuntimeEnvPath: runtimeFile, ExpectedDatabase: "production", ExpectedUser: "installer"}
	var output bytes.Buffer
	deps := setupDeps{OpenDB: func(got string) (*sql.DB, error) {
		if got != dsn {
			t.Fatal("preflight used an unexpected connection")
		}
		return nil, errors.New("private-password")
	}, Out: &output}
	if err := runSetup(context.Background(), opts, deps); err == nil || strings.Contains(err.Error(), "private-password") || output.Len() != 0 {
		t.Fatalf("unexpected preflight result: %v, %q", err, output.String())
	}
	for path, expected := range map[string]string{stateFile: "existing state", runtimeFile: "existing environment"} {
		if content, err := os.ReadFile(path); err != nil || string(content) != expected {
			t.Fatalf("unexpected change to local file %q", path)
		}
	}
}

func TestReadBootstrapInputRequiresPortableTLSOptions(t *testing.T) {
	const base = "postgres://installer:private-password@example.test/production"
	for _, test := range []struct {
		name     string
		query    string
		mode     string
		root     string
		wantMode string
		wantRoot string
		wantErr  string
	}{
		{name: "workstation settings only", mode: "verify-full", root: "/private/root.pem", wantErr: "sslmode for PGSSLMODE and sslrootcert for PGSSLROOTCERT"},
		{name: "missing CA with explicit mode", query: "?sslmode=verify-full", root: "/private/root.pem", wantErr: "sslrootcert for PGSSLROOTCERT"},
		{name: "empty URI options", query: "?sslmode=&sslrootcert=", mode: "verify-full", root: "/private/root.pem", wantErr: "sslmode for PGSSLMODE and sslrootcert for PGSSLROOTCERT"},
		{name: "explicit URI overrides", query: "?ssl%6Dode=verify%2Dfull&sslrootcert=%2Fapproved%2Froot+CA.pem", mode: "prefer", root: "/private/root.pem", wantMode: "verify-full", wantRoot: "/approved/root CA.pem"},
		{name: "explicit TLS disable ignores CA", query: "?sslmode=disable", root: "/private/root.pem", wantMode: "disable"},
		{name: "no effective workstation overrides"},
	} {
		t.Run(test.name, func(t *testing.T) {
			t.Setenv("PGSSLMODE", test.mode)
			t.Setenv("PGSSLROOTCERT", test.root)
			path := filepath.Join(t.TempDir(), "bootstrap-dsn")
			if err := os.WriteFile(path, []byte(base+test.query), 0o600); err != nil {
				t.Fatal(err)
			}
			installation, _, err := readBootstrapInput(path)
			if test.wantErr != "" {
				if err == nil || !strings.Contains(err.Error(), test.wantErr) || strings.Contains(err.Error(), "private-") || strings.Contains(err.Error(), "/private/") {
					t.Fatalf("expected a safe TLS input error, got %v", err)
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			query := installation.Endpoint.Query()
			if query.Get("sslmode") != test.wantMode || query.Get("sslrootcert") != test.wantRoot {
				t.Fatal("derived endpoint did not retain the URI TLS options")
			}
		})
	}
}

func TestExternalSetupRejectsMissingRoleAdministrationBeforeWrites(t *testing.T) {
	for _, test := range []struct {
		name                  string
		checkOnly             bool
		checkTarget           bool
		missingLoginRoles     string
		cannotGrantTableOwner bool
		wantError             string
	}{
		{"check existing login role", true, true, "{orbitjob_runtime}", false, "lacks ADMIN OPTION on orbitjob_runtime"},
		{"first setup with target check", false, true, "{}", true, "cannot grant orbitjob_table_owner"},
		{"first setup without target check", false, false, "{orbitjob_runtime}", false, "lacks ADMIN OPTION on orbitjob_runtime"},
	} {
		t.Run(test.name, func(t *testing.T) {
			dir := t.TempDir()
			const dsn = "postgres://installer:private-password@example.test/production?sslmode=disable"
			opts := setupOptions{Mode: dbconfig.ModeExternal, CheckOnly: test.checkOnly, BootstrapDSNFile: filepath.Join(dir, "dsn"),
				StatePath: filepath.Join(dir, "state"), RuntimeEnvPath: filepath.Join(dir, "runtime")}
			if err := os.WriteFile(opts.BootstrapDSNFile, []byte(dsn), 0o600); err != nil {
				t.Fatal(err)
			}
			db, mock, err := sqlmock.New(sqlmock.MonitorPingsOption(true))
			if err != nil {
				t.Fatal(err)
			}
			if test.checkTarget {
				opts.ExpectedDatabase, opts.ExpectedUser = "production", "installer"
				mock.ExpectQuery("SELECT current_database").WillReturnRows(sqlmock.NewRows(
					[]string{"database", "login", "createrole", "owner", "tls", "version"}).
					AddRow("production", "installer", true, true, false, ""))
			} else {
				mock.ExpectPing()
			}
			mock.ExpectQuery("SELECT actor.rolname").WillReturnRows(sqlmock.NewRows(
				[]string{"login", "missing_roles", "cannot_grant_table_owner"}).
				AddRow("installer", test.missingLoginRoles, test.cannotGrantTableOwner))
			mock.ExpectClose()
			var output bytes.Buffer
			deps := setupDeps{OpenDB: func(string) (*sql.DB, error) { return db, nil }, Random: rand.Reader, Out: &output}
			if err := runSetup(t.Context(), opts, deps); err == nil || !strings.Contains(err.Error(), test.wantError) {
				t.Fatalf("setup error = %v, want %q", err, test.wantError)
			}
			if strings.Contains(output.String(), "preflight passed") {
				t.Fatalf("setup reported success: %q", output.String())
			}
			for _, name := range []string{opts.StatePath, opts.RuntimeEnvPath} {
				if _, err := os.Stat(name); !errors.Is(err, os.ErrNotExist) {
					t.Fatalf("setup left output %q or changed access: %v", name, err)
				}
			}
			if err := mock.ExpectationsWereMet(); err != nil {
				t.Fatal(err)
			}
		})
	}
}

func TestRunSetupBundledWritesConfiguration(t *testing.T) {
	dir := t.TempDir()
	statePath := filepath.Join(dir, "database.json")
	envPath := filepath.Join(dir, "database.env")
	openCalls := 0
	deps := setupDeps{
		OpenDB: func(string) (*sql.DB, error) {
			openCalls++
			return nil, errors.New("OpenDB should not be called in bundled setup")
		},
		Random: bytes.NewReader(bytes.Repeat([]byte{3}, 96)),
		Out:    io.Discard,
	}
	err := runSetup(context.Background(), setupOptions{
		Mode: dbconfig.ModeBundled, StatePath: statePath, RuntimeEnvPath: envPath,
		BundledEndpoint: "postgres://pg:5432/orbitjob?sslmode=disable",
		BundledOwner:    dbconfig.Credentials{Username: "orbitjob", Password: "owner"},
	}, deps)
	if err != nil {
		t.Fatal(err)
	}
	if openCalls != 0 {
		t.Fatalf("OpenDB calls = %d, want 0", openCalls)
	}
	content, err := os.ReadFile(envPath)
	if err != nil {
		t.Fatal(err)
	}
	text := string(content)
	for _, key := range []string{"BOOTSTRAP_OWNER_DSN=", "MIGRATOR_DSN=", "ADMIN_DSN=", "RUNTIME_DSN=", "MIGRATOR_PASSWORD=", "ADMIN_PASSWORD=", "RUNTIME_PASSWORD="} {
		if !strings.Contains(text, key) {
			t.Fatalf("runtime env missing %s", key)
		}
	}
}

func TestRunSetupExternalReadsOneDSNFileAndRedactsOutput(t *testing.T) {
	dir := t.TempDir()
	dsnPath := filepath.Join(dir, "bootstrap-dsn")
	secret := "postgres://owner:secret@db:5432/orbitjob?sslmode=disable"
	if err := os.WriteFile(dsnPath, []byte(secret+"\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	var output bytes.Buffer
	deps := setupDeps{OpenDB: func(string) (*sql.DB, error) { return nil, errors.New("stop") }, Random: rand.Reader, Out: &output}
	err := runSetup(context.Background(), setupOptions{Mode: dbconfig.ModeExternal, BootstrapDSNFile: dsnPath, StatePath: filepath.Join(dir, "state"), RuntimeEnvPath: filepath.Join(dir, "env")}, deps)
	if err == nil || !strings.Contains(err.Error(), "open bootstrap database") {
		t.Fatalf("error = %v", err)
	}
	if strings.Contains(output.String(), "secret") || !strings.Contains(output.String(), "***") {
		t.Fatalf("output = %q", output.String())
	}
}

func TestRunSetupExistingStateIsNoop(t *testing.T) {
	dir := t.TempDir()
	statePath := filepath.Join(dir, "database.json")
	installation, err := dbconfig.NewBundled("postgres://pg:5432/orbitjob", dbconfig.Credentials{Username: "owner", Password: "owner"}, bytes.NewReader(bytes.Repeat([]byte{4}, 96)))
	if err != nil {
		t.Fatal(err)
	}
	if err := dbconfig.WriteState(statePath, installation); err != nil {
		t.Fatal(err)
	}
	var output bytes.Buffer
	err = runSetup(context.Background(), setupOptions{Mode: dbconfig.ModeBundled, StatePath: statePath, RuntimeEnvPath: filepath.Join(dir, "database.env")}, setupDeps{OpenDB: func(string) (*sql.DB, error) { t.Fatal("OpenDB called"); return nil, nil }, Random: rand.Reader, Out: &output})
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(output.String(), "Runtime configuration refreshed") {
		t.Fatalf("output = %q", output.String())
	}
}
