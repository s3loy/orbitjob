package main

import (
	"bytes"
	"encoding/base64"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
)

func TestKindEnvironmentRejectsUnavailableOrInvalidCredentials(t *testing.T) {
	validKey := base64.StdEncoding.EncodeToString([]byte("fixture-api-key"))
	for _, tc := range []struct {
		name           string
		context        string
		contextStatus  int
		encodedKey     string
		secretStatus   int
		wantSecretRead bool
		wantDiagnostic string
	}{
		{name: "context read fails", contextStatus: 1, encodedKey: validKey, wantDiagnostic: "Not connected to kind-fixture cluster"},
		{name: "context read fails after expected name", context: "kind-fixture", contextStatus: 1, encodedKey: validKey, wantDiagnostic: "Not connected to kind-fixture cluster"},
		{name: "similar context prefix", context: "other-kind-fixture", encodedKey: validKey, wantDiagnostic: "Not connected to kind-fixture cluster"},
		{name: "similar context suffix", context: "kind-fixture-other", encodedKey: validKey, wantDiagnostic: "Not connected to kind-fixture cluster"},
		{name: "secret read fails", context: "kind-fixture", secretStatus: 1, wantSecretRead: true, wantDiagnostic: "Cannot read bootstrap-api-key in orbitjob-system"},
		{name: "secret read fails after valid data", context: "kind-fixture", encodedKey: validKey, secretStatus: 1, wantSecretRead: true, wantDiagnostic: "Cannot read bootstrap-api-key in orbitjob-system"},
		{name: "empty secret field", context: "kind-fixture", wantSecretRead: true, wantDiagnostic: "nonempty base64-encoded api-key field"},
		{name: "invalid base64", context: "kind-fixture", encodedKey: "!invalid!", wantSecretRead: true, wantDiagnostic: "nonempty base64-encoded api-key field"},
		{name: "invalid base64 after partial output", context: "kind-fixture", encodedKey: validKey + "!", wantSecretRead: true, wantDiagnostic: "nonempty base64-encoded api-key field"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			result := runKindEnvironment(t, tc.context, tc.contextStatus, tc.encodedKey, tc.secretStatus)
			var exitErr *exec.ExitError
			if !errors.As(result.err, &exitErr) || exitErr.ExitCode() == 0 {
				t.Fatalf("expected a nonzero make exit, got %v; stderr=%s", result.err, result.stderr)
			}
			if result.stdout != "" {
				t.Fatalf("failed credential check published stdout: %q", result.stdout)
			}
			if !strings.Contains(result.stderr, tc.wantDiagnostic) {
				t.Fatalf("missing diagnostic %q in stderr: %s", tc.wantDiagnostic, result.stderr)
			}
			assertKindEnvironmentSecretRead(t, result.dir, tc.wantSecretRead)
		})
	}
}

func TestKindEnvironmentExportsLiteralCredentials(t *testing.T) {
	for _, tc := range []struct{ name, key string }{
		{"nonempty key", "fixture-api-key"},
		{"shell syntax remains literal", "fixture'$(printf evaluated > kind-env-evaluated)' $HOME `printf evaluated > kind-env-evaluated` \\ \" ; &"},
		{"embedded newline", "fixture first line\nfixture second line"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			encodedKey := base64.StdEncoding.EncodeToString([]byte(tc.key))
			result := runKindEnvironment(t, "kind-fixture", 0, encodedKey, 0)
			if result.err != nil || result.stderr != "" {
				t.Fatalf("make kind-env: %v; stderr=%s", result.err, result.stderr)
			}
			assertKindEnvironmentSecretRead(t, result.dir, true)
			path := filepath.Join(result.dir, "kind-env.sh")
			if err := os.WriteFile(path, []byte(result.stdout), 0o600); err != nil {
				t.Fatal(err)
			}

			// Read the exports in a fresh POSIX shell without inherited credentials.
			cmd := exec.Command("/bin/sh", "-eu", "-c", `. "$1"; printf '%s\000%s\000' "$ORBITJOB_API_KEY" "$ORBITJOB_API"`, "kind-env-test", path)
			cmd.Dir = result.dir
			cmd.Env = []string{"PATH=" + os.Getenv("PATH")}
			var stderr bytes.Buffer
			cmd.Stderr = &stderr
			out, err := cmd.Output()
			if err != nil || stderr.Len() != 0 {
				t.Fatalf("source exports: %v; stderr=%s; exports=%q", err, &stderr, result.stdout)
			}
			values := bytes.Split(out, []byte{0})
			if len(values) != 3 || string(values[0]) != tc.key || string(values[1]) != "http://localhost:18080" || len(values[2]) != 0 {
				t.Fatalf("sourced environment=%q, want key=%q and API=http://localhost:18080", out, tc.key)
			}
			if _, err := os.Stat(filepath.Join(result.dir, "kind-env-evaluated")); !os.IsNotExist(err) {
				t.Fatalf("credential shell syntax was evaluated: marker stat=%v", err)
			}
		})
	}
}

type kindEnvironmentResult struct {
	dir, stdout, stderr string
	err                 error
}

func runKindEnvironment(t *testing.T, currentContext string, contextStatus int, encodedKey string, secretStatus int) kindEnvironmentResult {
	t.Helper()
	dir := makeGateFixture(t)
	writeGateExecutable(t, filepath.Join(dir, "fakebin", "kubectl"), `#!/bin/sh
set -eu
if [ "$#" -eq 2 ] && [ "$1" = config ] && [ "$2" = current-context ]; then
  printf '%s' "$KIND_ENV_CONTEXT"
  exit "$KIND_ENV_CONTEXT_STATUS"
fi
printf '%s\n' "$@" > secret-arguments
if [ "$#" -ne 9 ] ||
   [ "$1" != --context ] || [ "$2" != kind-fixture ] ||
   [ "$3" != -n ] || [ "$4" != orbitjob-system ] ||
   [ "$5" != get ] || [ "$6" != secret ] ||
   [ "$7" != bootstrap-api-key ] || [ "$8" != -o ] ||
   [ "$9" != 'jsonpath={.data.api-key}' ]; then
  echo 'unexpected kubectl arguments' >&2
  exit 99
fi
printf '%s' "$KIND_ENV_ENCODED_KEY"
exit "$KIND_ENV_SECRET_STATUS"
`)
	cmd := exec.Command("make", "--no-print-directory", "kind-env", "KIND_CLUSTER=fixture", "APP_VERSION=0.0.0")
	cmd.Dir = dir
	cmd.Env = append(gateEnvironment("PATH", "MAKEFLAGS", "MFLAGS", "MAKEOVERRIDES", "KIND_ENV_CONTEXT", "KIND_ENV_CONTEXT_STATUS", "KIND_ENV_ENCODED_KEY", "KIND_ENV_SECRET_STATUS"),
		"PATH="+filepath.Join(dir, "fakebin")+":"+os.Getenv("PATH"),
		"KIND_ENV_CONTEXT="+currentContext,
		"KIND_ENV_CONTEXT_STATUS="+strconv.Itoa(contextStatus),
		"KIND_ENV_ENCODED_KEY="+encodedKey,
		"KIND_ENV_SECRET_STATUS="+strconv.Itoa(secretStatus))
	var stdout, stderr bytes.Buffer
	cmd.Stdout, cmd.Stderr = &stdout, &stderr
	err := cmd.Run()
	return kindEnvironmentResult{dir: dir, stdout: stdout.String(), stderr: stderr.String(), err: err}
}

func assertKindEnvironmentSecretRead(t *testing.T, dir string, wantRead bool) {
	t.Helper()
	arguments, err := os.ReadFile(filepath.Join(dir, "secret-arguments"))
	if !wantRead {
		if !os.IsNotExist(err) {
			t.Fatalf("context check did not stop before Secret read: arguments=%q, err=%v", arguments, err)
		}
		return
	}
	want := "--context\nkind-fixture\n-n\norbitjob-system\nget\nsecret\nbootstrap-api-key\n-o\njsonpath={.data.api-key}\n"
	if err != nil || string(arguments) != want {
		t.Fatalf("Secret read must pin the exact context and field: arguments=%q, err=%v", arguments, err)
	}
}
