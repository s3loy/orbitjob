package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"gopkg.in/yaml.v3"
)

type releaseWorkflow struct {
	On   map[string]yaml.Node  `yaml:"on"`
	Jobs map[string]releaseJob `yaml:"jobs"`
}

type releaseJob struct {
	Uses            string            `yaml:"uses"`
	Needs           []string          `yaml:"needs"`
	With            map[string]string `yaml:"with"`
	Env             map[string]string `yaml:"env"`
	If              string            `yaml:"if"`
	ContinueOnError bool              `yaml:"continue-on-error"`
	Steps           []releaseStep     `yaml:"steps"`
}

type releaseStep struct {
	Uses            string            `yaml:"uses"`
	Run             string            `yaml:"run"`
	With            map[string]string `yaml:"with"`
	Env             map[string]string `yaml:"env"`
	If              string            `yaml:"if"`
	ContinueOnError bool              `yaml:"continue-on-error"`
}

// Image publication must have mandatory paths to every release gate. Reading
// the workflow graph catches a detached or conditional gate that can look green
// while publication proceeds without running it.
func TestImagePublicationRequiresCompleteVerification(t *testing.T) {
	for _, name := range []string{"release.yml", "prerelease.yml"} {
		t.Run(name, func(t *testing.T) {
			workflow := readReleaseWorkflow(t, name)
			images := workflow.Jobs["images"]
			if !slices.Contains(images.Needs, "verify") {
				t.Fatal("image publication does not depend on verification")
			}
			verify := workflow.Jobs["verify"]
			if verify.Uses != "./.github/workflows/verification.yml" || verify.If != "" || verify.ContinueOnError {
				t.Fatalf("verification is missing or optional: %+v", verify)
			}
			if name == "release.yml" && !slices.Contains(verify.Needs, "resolve") {
				t.Fatal("formal release verification must wait for validation of the tag and event commit")
			}
		})
	}

	verify := readReleaseWorkflow(t, "verification.yml")
	installation := verify.Jobs["installation"]
	for _, gate := range []string{"backend", "postgres", "vulnerabilities"} {
		job, ok := verify.Jobs[gate]
		if !ok || !slices.Contains(installation.Needs, gate) || job.If != "" || job.ContinueOnError {
			t.Fatalf("installation can bypass %s", gate)
		}
	}
	requireWorkflowCommand(t, verify.Jobs["backend"], "make check")
	requireWorkflowCommand(t, verify.Jobs["backend"], "make test-cover-check")
	requireWorkflowCommand(t, verify.Jobs["backend"], "make helm-check")
	requireWorkflowCommand(t, installation, "make kind-verify")
	if installation.ContinueOnError {
		t.Fatal("installation verification is optional")
	}
	for gate, workflow := range map[string]string{"postgres": "integration.yml", "vulnerabilities": "govulncheck.yml"} {
		job := verify.Jobs[gate]
		if job.Uses != "./.github/workflows/"+workflow || len(job.With) != 0 {
			t.Fatalf("%s gate does not inherit the event source", gate)
		}
	}
	requireWorkflowCommand(t, readReleaseWorkflow(t, "integration.yml").Jobs["postgres"], "make integration")
	requireWorkflowCommand(t, readReleaseWorkflow(t, "govulncheck.yml").Jobs["govulncheck"], "govulncheck ./...")
}

func TestReleaseChecksTagAgainstEventCommit(t *testing.T) {
	resolve := readReleaseWorkflow(t, "release.yml").Jobs["resolve"]
	for _, command := range []string{
		`git rev-parse --verify "refs/tags/${version}^{commit}"`,
		`if [[ $sha != "$GITHUB_SHA" ]]; then`,
		`bash scripts/validate-release-commit.sh "$sha" "origin/${DEFAULT_BRANCH}"`,
	} {
		requireWorkflowCommand(t, resolve, command)
	}
}

func TestConsoleVerificationRunsOnlyOnManualDispatch(t *testing.T) {
	workflow := readReleaseWorkflow(t, "console.yml")
	if _, ok := workflow.On["workflow_dispatch"]; !ok || len(workflow.On) != 1 {
		t.Fatal("Console verification must run only on manual dispatch")
	}
	for _, name := range []string{"ci.yml", "verification.yml", "release.yml", "prerelease.yml"} {
		for id, job := range readReleaseWorkflow(t, name).Jobs {
			if id == "console" || job.Uses == "./.github/workflows/console.yml" || slices.Contains(job.Needs, "console") {
				t.Fatalf("%s job %s includes automatic Console verification", name, id)
			}
		}
	}
	console := workflow.Jobs["console"]
	if console.If != "" || console.ContinueOnError {
		t.Fatal("manual Console verification must report test failures")
	}
	var exactCheckout bool
	for _, step := range console.Steps {
		if strings.HasPrefix(step.Uses, "actions/checkout@") && step.With["ref"] == "${{ github.sha }}" &&
			step.If == "" && !step.ContinueOnError {
			exactCheckout = true
		}
	}
	if !exactCheckout {
		t.Fatal("manual Console verification must check out the dispatched commit")
	}
	for _, command := range []string{"npm ci", "npm run check", "npm run format:check", "npm run test:browser"} {
		requireWorkflowCommand(t, console, command)
	}
}

func TestCIRequiresDockerAndDocumentation(t *testing.T) {
	ci := readReleaseWorkflow(t, "ci.yml")
	gate := ci.Jobs["gate"]
	if !slices.Equal(gate.Needs, []string{"docker", "documentation"}) || gate.If != "always()" || gate.ContinueOnError {
		t.Fatal("CI gate must require the Docker and documentation results")
	}
	if ci.Jobs["documentation"].Uses != "./.github/workflows/docs-verification.yml" {
		t.Fatal("CI gate does not require documentation verification")
	}
	requireWorkflowCommand(t, ci.Jobs["test"], "make test-python")
	requireWorkflowCommand(t, ci.Jobs["test"], "bash scripts/check-published-migrations.sh")
}

func TestCIGateRejectsFailedOrSkippedVerification(t *testing.T) {
	gate := readReleaseWorkflow(t, "ci.yml").Jobs["gate"]
	var command string
	for _, step := range gate.Steps {
		command += step.Run + "\n"
	}
	for _, tc := range []struct {
		docker, docs, console string
		pass                  bool
	}{
		{"success", "success", "", true},
		{"success", "success", "failure", true},
		{"success", "success", "skipped", true},
		{"failure", "success", "", false},
		{"skipped", "success", "", false},
		{"cancelled", "success", "", false},
		{"", "success", "", false},
		{"success", "failure", "", false},
		{"success", "skipped", "", false},
		{"success", "cancelled", "", false},
		{"success", "", "", false},
	} {
		cmd := exec.Command("bash", "-e", "-c", command)
		cmd.Env = append(gateEnvironment("RESULT", "CONSOLE_RESULT", "DOCUMENTATION_RESULT"), "RESULT="+tc.docker, "CONSOLE_RESULT="+tc.console, "DOCUMENTATION_RESULT="+tc.docs)
		out, err := cmd.CombinedOutput()
		if (err == nil) != tc.pass {
			t.Fatalf("docker=%s console=%s docs=%s pass=%v: %v %s", tc.docker, tc.console, tc.docs, tc.pass, err, out)
		}
	}
}

func TestReusableVerificationChecksOutEventSource(t *testing.T) {
	for _, name := range []string{"verification.yml", "integration.yml", "govulncheck.yml"} {
		workflow := readReleaseWorkflow(t, name)
		checkouts := 0
		for id, job := range workflow.Jobs {
			for _, step := range job.Steps {
				if !strings.HasPrefix(step.Uses, "actions/checkout@") {
					continue
				}
				checkouts++
				if step.With["ref"] != "${{ github.sha }}" || step.With["persist-credentials"] != "false" || step.If != "" || step.ContinueOnError {
					t.Fatalf("%s job %s must check out the event source and disable credential persistence", name, id)
				}
			}
		}
		if checkouts == 0 {
			t.Fatalf("%s has no checkout of the event source", name)
		}
	}
}

func readReleaseWorkflow(t *testing.T, name string) releaseWorkflow {
	t.Helper()
	data, err := os.ReadFile(filepath.Join("..", ".github", "workflows", name))
	if err != nil {
		t.Fatal(err)
	}
	var workflow releaseWorkflow
	if err := yaml.Unmarshal(data, &workflow); err != nil {
		t.Fatal(err)
	}
	return workflow
}

func requireWorkflowCommand(t *testing.T, job releaseJob, command string) {
	t.Helper()
	for _, step := range job.Steps {
		if strings.Contains(step.Run, command) && step.If == "" && !step.ContinueOnError {
			return
		}
	}
	t.Fatalf("missing mandatory command %q", command)
}
