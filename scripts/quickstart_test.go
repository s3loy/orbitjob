package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

func TestQuickstartOnlyInstallsFreshEnvironment(t *testing.T) {
	bash, err := exec.LookPath("bash")
	if err != nil {
		t.Skip("quickstart requires Bash")
	}
	script, err := filepath.Abs("quickstart.sh")
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		name, rejection string
	}{
		{"no-cluster", ""},
		{"empty-cluster", ""},
		{"unsupported-helm", "Helm 4 is required"},
		{"failed-release", "Helm state exists"},
		{"prepared-database", "Installation credentials or archive storage already exist"},
		{"partial-database", "PostgreSQL already exists"},
		{"retained-database-volume", "PostgreSQL already exists"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			bin := t.TempDir()
			logPath := filepath.Join(bin, "commands")
			stub := filepath.Join(bin, "stub")
			if err := os.WriteFile(stub, []byte(quickstartStub), 0o755); err != nil {
				t.Fatal(err)
			}
			for _, name := range []string{"docker", "kind", "kubectl", "helm", "make", "go", "nc", "bash"} {
				if err := os.Symlink(stub, filepath.Join(bin, name)); err != nil {
					t.Fatal(err)
				}
			}
			cmd := exec.Command(bash, script)
			cmd.Env = append(os.Environ(), "PATH="+bin+string(os.PathListSeparator)+os.Getenv("PATH"),
				"QUICKSTART_CASE="+tc.name, "QUICKSTART_LOG="+logPath, "ORBITJOB_DB_NAMESPACE=orbitjob")
			out, err := cmd.CombinedOutput()
			calls, readErr := os.ReadFile(logPath)
			if readErr != nil {
				t.Fatal(readErr)
			}
			trace := string(calls)
			for _, forbidden := range []string{"helm upgrade", "rollout restart", "make kind-env"} {
				if strings.Contains(trace, forbidden) {
					t.Fatalf("unexpected side effect %q:\n%s", forbidden, trace)
				}
			}
			if tc.rejection != "" {
				if err == nil || !strings.Contains(string(out), tc.rejection) {
					t.Fatalf("expected safe refusal: %v\n%s", err, out)
				}
				if strings.Contains(trace, "make ") || strings.Contains(trace, "helm install") ||
					strings.Contains(trace, "bash scripts/preflight-local.sh") {
					t.Fatalf("refusal allowed the installation to start:\n%s", trace)
				}
				return
			}
			if err != nil {
				t.Fatalf("fresh quickstart failed: %v\n%s\n%s", err, out, trace)
			}
			if strings.Count(trace, "helm install ") != 1 ||
				!strings.Contains(trace, "helm get notes orbitjob --kube-context kind-orbitjob-dev --namespace orbitjob-system") {
				t.Fatalf("expected one install and a context-bound Console handoff:\n%s", trace)
			}
		})
	}
}

const quickstartStub = `#!/bin/sh
program=${0##*/}
printf '%s %s\n' "$program" "$*" >> "$QUICKSTART_LOG"
case "$program $*" in
  'kind get clusters')
    if [ "$QUICKSTART_CASE" != no-cluster ]; then echo orbitjob-dev; fi
    ;;
  'kind get kubeconfig --name orbitjob-dev')
    echo fixture-kubeconfig
    ;;
  'helm version --short')
    if [ "$QUICKSTART_CASE" = unsupported-helm ]; then echo v3.20.0; else echo v4.3.2; fi
    ;;
  'helm list '*)
    if [ "$QUICKSTART_CASE" = failed-release ]; then
      case "$*" in
        *--deployed*) ;;
        *) echo orbitjob ;;
      esac
    fi
    ;;
  'kubectl config current-context')
    echo kind-orbitjob-dev
    ;;
  'kubectl '*" get namespace orbitjob-system "*)
    if [ "$QUICKSTART_CASE" = prepared-database ]; then echo namespace/orbitjob-system; fi
    ;;
  'kubectl '*" get secret/orbitjob-database "*)
    echo secret/orbitjob-database
    ;;
  'kubectl '*" get namespace orbitjob "*)
    case "$QUICKSTART_CASE" in
      partial-database|retained-database-volume) echo namespace/orbitjob ;;
    esac
    ;;
  'kubectl '*" get deployment/orbitjob-postgres pvc/orbitjob-postgres "*)
    case "$QUICKSTART_CASE" in
      partial-database) echo deployment.apps/orbitjob-postgres ;;
      retained-database-volume) echo persistentvolumeclaim/orbitjob-postgres ;;
    esac
    ;;
  'docker info'|'make '*|'bash scripts/preflight-local.sh'*|'helm install '*|'helm get notes '*)
    ;;
  *) printf 'Unexpected test command: %s %s\n' "$program" "$*" >&2; exit 2 ;;
esac
`
