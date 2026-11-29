package main

import (
	"bytes"
	"context"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestCheckRoleCredentialRejectsUnreadyInputs(t *testing.T) {
	t.Setenv("PGPASSFILE", "")
	t.Setenv("PGSERVICE", "")
	const (
		login    = "orbitjob_admin"
		password = "synthetic @:/?% password"
	)
	dsn := url.URL{
		Scheme: "postgres", User: url.UserPassword(login, password),
		Host: "127.0.0.1:1", Path: "/rotation_lab", RawQuery: "sslmode=disable",
	}
	for _, tc := range []struct {
		name, suffix, storedValue, database, message string
		permissions                                  os.FileMode
	}{
		{"stale password", "", "earlier password", "rotation_lab", "does not match the paired Secret password", 0o600},
		{"wrong database", "", password, "another_database", "expected database", 0o600},
		{"query override", "&password=hidden", password, "rotation_lab", "without login overrides", 0o600},
		{"insecure permissions", "", password, "rotation_lab", "private regular file", 0o644},
	} {
		t.Run(tc.name, func(t *testing.T) {
			dir := t.TempDir()
			dsnPath := filepath.Join(dir, "candidate-dsn")
			passwordPath := filepath.Join(dir, "candidate-password")
			if err := os.WriteFile(dsnPath, []byte(dsn.String()+tc.suffix), 0o600); err != nil {
				t.Fatal(err)
			}
			if err := os.WriteFile(passwordPath, []byte(tc.storedValue), tc.permissions); err != nil {
				t.Fatal(err)
			}
			if err := os.Chmod(passwordPath, tc.permissions); err != nil {
				t.Fatal(err)
			}
			var out bytes.Buffer
			args := []string{"--database-dsn-file", dsnPath, "--password-file", passwordPath, "--expect-database", tc.database, "--expect-user", login}
			err := runCheckRoleCredential(context.Background(), args, &out)
			if err == nil || !strings.Contains(err.Error(), tc.message) || out.Len() != 0 {
				t.Fatalf("unexpected result: %v, output %q", err, out.String())
			}
			if strings.Contains(err.Error(), password) || strings.Contains(err.Error(), tc.storedValue) ||
				strings.Contains(err.Error(), "hidden") || strings.Contains(err.Error(), "postgres://") {
				t.Fatal("role credential check disclosed a private input")
			}
		})
	}
}
