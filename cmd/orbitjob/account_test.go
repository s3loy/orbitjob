package main

import (
	"bytes"
	"context"
	"encoding/base64"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func accountDeploymentFixture(namespace, origin string) string {
	return fmt.Sprintf(`{"metadata":{"name":"orbitjob-admin-api","namespace":%q},"spec":{"template":{"spec":{"containers":[{"name":"admin-api","env":[{"name":"CONSOLE_PUBLIC_ORIGIN","value":%q}]}]}}}}`, namespace, origin)
}

func TestAccountDiscoveryUsesInstallationNamespace(t *testing.T) {
	const firstOrigin = "https://batch.example.test"
	first := accountDeploymentFixture("batch-internal", firstOrigin)
	second := accountDeploymentFixture("ci-control", "https://ci.example.test")
	for _, test := range []struct {
		name, namespace, origin, response, want, errorPart string
	}{
		{name: "unique", response: first, want: "batch-internal"},
		{name: "origin matches one", origin: firstOrigin, response: first + "," + second, want: "batch-internal"},
		{name: "two without target", response: first + "," + second, errorPart: "--namespace"},
		{name: "duplicate origin", origin: firstOrigin, response: first + "," + accountDeploymentFixture("mirror", firstOrigin), errorPart: "--namespace"},
		{name: "origin mismatch", origin: "https://unknown.example.test", response: first, errorPart: "different Console origin"},
		{name: "explicit namespace uses named read", namespace: "batch-internal", response: first, want: "batch-internal"},
	} {
		t.Run(test.name, func(t *testing.T) {
			kube := newFakeKube()
			if test.namespace == "" {
				kube.commands["--context lab get deployments --all-namespaces"] = `{"items":[` + test.response + `]}`
			} else {
				kube.commands["--context lab -n batch-internal get deployment orbitjob-admin-api"] = test.response
			}
			got, err := discoverAccountInstallation(context.Background(), kube, "lab", test.namespace, test.origin, true)
			if test.errorPart != "" {
				if err == nil || !strings.Contains(err.Error(), test.errorPart) {
					t.Fatalf("got error %v, want %q", err, test.errorPart)
				}
				return
			}
			if err != nil || got.namespace != test.want || got.origin != firstOrigin {
				t.Fatalf("got %+v, %v, want %s and %s", got, err, test.want, firstOrigin)
			}
		})
	}
}

type namespaceAccountKube struct{ *fakeKube }

func (k namespaceAccountKube) run(ctx context.Context, args ...string) ([]byte, error) {
	if hasPrefixArgs(args, strings.Fields("--context lab get deployments --all-namespaces")) {
		return nil, fmt.Errorf("forbidden to list deployments across namespaces")
	}
	return k.fakeKube.run(ctx, args...)
}

func TestAccountDiscoveryUsesScopedKubeconfigNamespaceWhenListingDenied(t *testing.T) {
	const origin = "https://batch.example.test"
	kube := newFakeKube()
	kube.commands["--context lab config view --minify"] = "limited-team\n"
	kube.commands["--context lab -n limited-team get deployment orbitjob-admin-api"] = accountDeploymentFixture("limited-team", origin)
	got, err := discoverAccountInstallation(context.Background(), namespaceAccountKube{kube}, "lab", "", origin, true)
	if err != nil || got.namespace != "limited-team" || got.origin != origin {
		t.Fatalf("scoped namespace could not be discovered: %+v, %v", got, err)
	}
}

func TestAccountInitialPasswordWritesPrivateFileWithoutConsoleOrigin(t *testing.T) {
	const password = "installation-secret-fixture"
	kube := newFakeKube()
	kube.commands["config current-context"] = "local-lab\n"
	kube.commands["--context local-lab get deployments --all-namespaces"] = `{"items":[` + accountDeploymentFixture("batch-admin", "") + `]}`
	kube.commands["--context local-lab -n batch-admin get secret orbitjob-initial-admin"] =
		`{"data":{"username":"YWRtaW4=","password":"` + base64.StdEncoding.EncodeToString([]byte(password)) + `"}}`
	oldRunner, oldOut := newKubeRunner, stdoutWriter
	var output bytes.Buffer
	newKubeRunner, stdoutWriter = func() kubeRunner { return kube }, &output
	t.Cleanup(func() { newKubeRunner, stdoutWriter = oldRunner, oldOut })
	dir := t.TempDir()
	t.Setenv("TMPDIR", dir)
	if err := accountCommand(context.Background(), []string{"initial-password"}); err != nil {
		t.Fatal(err)
	}
	files, err := os.ReadDir(dir)
	if err != nil || len(files) != 1 {
		t.Fatalf("wanted one credential file, got %d with %v", len(files), err)
	}
	info, err := files[0].Info()
	if err != nil || info.Mode().Perm() != 0o600 {
		t.Fatalf("credential file must be private: %v, %v", info, err)
	}
	path := filepath.Join(dir, files[0].Name())
	data, err := os.ReadFile(path)
	if err != nil || string(data) != `{"username":"admin","password":"`+password+`"}`+"\n" {
		t.Fatalf("unexpected credential file: %v", err)
	}
	if strings.Contains(output.String(), password) || !strings.Contains(output.String(), path) {
		t.Fatal("CLI output must identify the credential file without disclosing its password")
	}
}

func TestAccountRecoverUsesCurrentContextAndWritesPrivateLink(t *testing.T) {
	const origin = "https://batch.example.test"
	const privateResult = `{"token":"capability-fixture","url":"https://batch.example.test/console/connection#setup=capability-fixture"}`
	kube := newFakeKube()
	kube.commands["config current-context"] = "local-lab\n"
	kube.commands["--context local-lab get deployments --all-namespaces"] = `{"items":[` + accountDeploymentFixture("batch-admin", origin) + `]}`
	kube.commands["--context local-lab -n batch-admin exec deployment/orbitjob-admin-api -c admin-api -- /orbitjob-identity -action recovery -origin "+origin+" -username operator"] = privateResult
	original := newKubeRunner
	newKubeRunner = func() kubeRunner { return kube }
	t.Cleanup(func() { newKubeRunner = original })
	tmp := t.TempDir()
	t.Setenv("TMPDIR", tmp)
	if err := accountCommand(context.Background(), []string{"recover", "--origin", origin, "--username", "operator"}); err != nil {
		t.Fatal(err)
	}
	files, err := os.ReadDir(tmp)
	if err != nil || len(files) != 1 {
		t.Fatalf("expected one private output file, got %d and %v", len(files), err)
	}
	info, err := files[0].Info()
	if err != nil || info.Mode().Perm() != 0o600 {
		t.Fatalf("wrong capability file mode: %v, %v", info, err)
	}
	data, err := os.ReadFile(filepath.Join(tmp, files[0].Name()))
	if err != nil || string(data) != privateResult {
		t.Fatalf("private capability output did not match the issuer, %v", err)
	}
}
