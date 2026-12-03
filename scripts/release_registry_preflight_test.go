package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

func TestReleaseRegistryPreflightDistinguishesAbsenceFromAccessFailure(t *testing.T) {
	var script string
	for _, step := range readReleaseWorkflow(t, "release.yml").Jobs["preflight"].Steps {
		if strings.Contains(step.Run, "check_absent()") {
			script = step.Run
		}
	}
	if script == "" {
		t.Fatal("release registry preflight is missing")
	}
	for _, tc := range []struct {
		name, registry, result string
		pass                   bool
	}{
		{"unused tags", "ghcr.io", "missing", true},
		{"existing GHCR tag", "ghcr.io", "exists", false},
		{"GHCR scope denied", "ghcr.io", "scope", false},
		{"GHCR pull denied", "ghcr.io", "denied", false},
		{"GHCR transport failure", "ghcr.io", "transport", false},
		{"new Docker Hub repository", "docker.io", "scope", true},
		{"new Docker Hub repository pull denied", "docker.io", "denied", true},
		{"existing Docker Hub tag", "docker.io", "exists", false},
		{"Docker Hub transport failure", "docker.io", "transport", false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			bin := t.TempDir()
			stub := `#!/bin/sh
case "$4" in
  "$TEST_REGISTRY"/*)
    case "$TEST_RESULT" in
      exists) printf '%s\n' 'readable manifest'; exit 0 ;;
      scope) printf '%s\n' 'insufficient_scope: authorization failed' >&2 ;;
      denied) printf '%s\n' 'pull access denied' >&2 ;;
      transport) printf '%s\n' 'TLS handshake timeout' >&2 ;;
      *) printf '%s\n' 'manifest unknown: manifest not found' >&2 ;;
    esac ;;
  *) printf '%s\n' 'manifest unknown: manifest not found' >&2 ;;
esac
exit 1
`
			if err := os.WriteFile(filepath.Join(bin, "docker"), []byte(stub), 0o755); err != nil {
				t.Fatal(err)
			}
			cmd := exec.Command("bash", "-e", "-c", script)
			cmd.Env = append(gateEnvironment("PATH", "VERSION", "HUB_ENABLED", "HUB_USERNAME", "GITHUB_REPOSITORY_OWNER", "TEST_REGISTRY", "TEST_RESULT"),
				"PATH="+bin+string(os.PathListSeparator)+os.Getenv("PATH"),
				"VERSION=v0.3.0", "HUB_ENABLED=true", "HUB_USERNAME=publication-test",
				"GITHUB_REPOSITORY_OWNER=Publication-Test", "TEST_REGISTRY="+tc.registry, "TEST_RESULT="+tc.result)
			output, err := cmd.CombinedOutput()
			if (err == nil) != tc.pass {
				t.Fatalf("preflight pass=%v, want %v: %v\n%s", err == nil, tc.pass, err, output)
			}
			if !tc.pass {
				reason := "could not prove release tag is unused"
				if tc.result == "exists" {
					reason = "release tag already exists and is immutable"
				}
				if !strings.Contains(string(output), reason) {
					t.Fatalf("preflight failed for an unrelated reason: %v\n%s", err, output)
				}
			}
		})
	}
}
