package main

import (
	"bytes"
	"crypto/sha256"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestCheckMigrationsComparesMountedBytesAndAppliedNames(t *testing.T) {
	const header = `apiVersion: v1
kind: ConfigMap
metadata:
  name: example-migrations
data:
  0001_baseline.up.sql: |-
    SELECT 1;
`
	const second = `  0002_next.up.sql: |-
    SELECT 2;
`
	for _, tc := range []struct {
		name, manifest, ledger, want string
		fails                        bool
	}{
		{"matching prefix", header + second, ledgerRow(1, "baseline", "SELECT 1;"), "Pending candidate migrations: 1\n  0002_next", false},
		{"chomp mismatch", header + second, ledgerRow(1, "baseline", "SELECT 1;\n"), "checksum mismatch for applied migration 0001_baseline", true},
		{"name mismatch", header, ledgerRow(1, "other_name", "SELECT 1;"), "candidate names it", true},
		{"applied file missing", header, ledgerRow(1, "baseline", "SELECT 1;") + ledgerRow(2, "next", "SELECT 2;"), "missing applied migration 0002_next", true},
		{"installed ledger gap", header + second, ledgerRow(2, "next", "SELECT 2;"), "invalid row at version 0001", true},
		{"extra manifest", header + "---\n" + header, ledgerRow(1, "baseline", "SELECT 1;"), "exactly one rendered migration ConfigMap", true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			dir := t.TempDir()
			ledger := filepath.Join(dir, "ledger.csv")
			manifest := filepath.Join(dir, "migration.yaml")
			if err := os.WriteFile(ledger, []byte("version,name,checksum\n"+tc.ledger), 0o600); err != nil {
				t.Fatal(err)
			}
			if err := os.WriteFile(manifest, []byte(tc.manifest), 0o600); err != nil {
				t.Fatal(err)
			}
			var out bytes.Buffer
			err := runCheckMigrations([]string{"--ledger", ledger, "--manifest", manifest}, &out)
			if tc.fails {
				if err == nil || !strings.Contains(err.Error(), tc.want) || out.Len() != 0 {
					t.Fatalf("read-only migration check = %q, %v", out.String(), err)
				}
			} else if err != nil || !strings.Contains(out.String(), tc.want) {
				t.Fatalf("read-only migration check = %q, %v", out.String(), err)
			}
		})
	}
}

func ledgerRow(version int, name, sql string) string {
	return fmt.Sprintf("%d,%s,%x\n", version, name, sha256.Sum256([]byte(sql)))
}
