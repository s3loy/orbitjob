package main

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

func TestPreReleaseHandoffUsesOneAttemptAndSelectedSource(t *testing.T) {
	components, steps := publicationInputs(t, "prerelease.yml")
	var script string
	var downloads bool
	for _, step := range steps {
		if strings.HasPrefix(step.Uses, "actions/download-artifact@") {
			downloads = step.With["pattern"] == "prerelease-${{ github.run_attempt }}-*" && step.If == "" && !step.ContinueOnError
		}
		if strings.Contains(step.Run, "prerelease-manifest.txt") {
			script = step.Run
			if step.Env["RUN_ATTEMPT"] != "${{ github.run_attempt }}" || step.If != "" || step.ContinueOnError {
				t.Fatal("candidate handoff must use the current successful attempt")
			}
		}
	}
	if script == "" || !downloads {
		t.Fatal("candidate handoff is missing attempt-scoped digest receipts")
	}

	for _, invalid := range []string{"", "missing", "malformed"} {
		t.Run("receipts "+invalid, func(t *testing.T) {
			dir := t.TempDir()
			receipts := filepath.Join(dir, "prerelease-digests")
			if err := os.Mkdir(receipts, 0o700); err != nil {
				t.Fatal(err)
			}
			want := map[string]string{}
			for component := range components {
				digest := "sha256:" + fmt.Sprintf("%064x", len(want)+1)
				want[component] = digest
				if component == "admission" {
					if invalid == "missing" {
						continue
					}
					if invalid == "malformed" {
						digest = "invalid"
					}
				}
				if err := os.WriteFile(filepath.Join(receipts, component+".digest"), []byte(digest+"\n"), 0o600); err != nil {
					t.Fatal(err)
				}
			}
			sha := strings.Repeat("c", 40)
			summary := filepath.Join(dir, "summary.md")
			cmd := exec.Command("bash", "-e", "-c", script)
			cmd.Env = append(gateEnvironment("RUNNER_TEMP", "RUN_ATTEMPT", "REGISTRY", "GITHUB_REPOSITORY_OWNER", "GITHUB_REPOSITORY", "GITHUB_SERVER_URL", "GITHUB_STEP_SUMMARY", "GITHUB_SHA", "GITHUB_RUN_NUMBER"),
				"RUNNER_TEMP="+dir, "RUN_ATTEMPT=2", "REGISTRY=ghcr.io", "GITHUB_REPOSITORY_OWNER=Publication-Test",
				"GITHUB_REPOSITORY=Publication-Test/orbitjob", "GITHUB_SERVER_URL=https://github.example.com",
				"GITHUB_STEP_SUMMARY="+summary, "GITHUB_SHA="+sha, "GITHUB_RUN_NUMBER=1234")
			output, err := cmd.CombinedOutput()
			if invalid != "" {
				if err == nil {
					t.Fatal("incomplete or malformed candidate digests passed")
				}
				if _, summaryErr := os.Stat(summary); !os.IsNotExist(summaryErr) {
					t.Fatal("a failed candidate emitted installation instructions")
				}
				return
			}
			if err != nil {
				t.Fatalf("write candidate manifest: %v\n%s", err, output)
			}
			manifest, err := os.ReadFile(filepath.Join(dir, "prerelease-manifest.txt"))
			if err != nil {
				t.Fatal(err)
			}
			if got := strings.Count(string(manifest), "\n"); got != len(want) {
				t.Fatalf("got %d candidate images, want %d", got, len(want))
			}
			for component, digest := range want {
				line := "ghcr.io/publication-test/orbitjob-" + component + ":rc-1234-2-ccccccc@" + digest + "\n"
				if !strings.Contains(string(manifest), line) {
					t.Fatalf("missing candidate image %s", line)
				}
			}
			published, err := os.ReadFile(summary)
			if err != nil {
				t.Fatal(err)
			}
			for _, guide := range []string{"docs/setup/installation.md", "docs/operations/upgrading.md"} {
				link := "https://github.example.com/Publication-Test/orbitjob/blob/" + sha + "/" + guide
				if !strings.Contains(string(published), link) {
					t.Fatalf("handoff does not link the selected source guide %s", guide)
				}
			}
			for _, term := range []string{"Kubernetes context", "release name", "namespace", "Console values"} {
				if !strings.Contains(string(published), term) {
					t.Errorf("handoff omitted %q", term)
				}
			}
			if strings.Contains(string(published), "helm upgrade --install") {
				t.Fatal("handoff must use the reviewed installation or upgrade procedure")
			}
		})
	}
}
