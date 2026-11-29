package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

func TestGoVetHookGroupsStagedPackagesByModule(t *testing.T) {
	repo := t.TempDir()
	script, err := filepath.Abs("hooks/go-vet.sh")
	if err != nil {
		t.Fatal(err)
	}
	var env []string
	for _, value := range os.Environ() {
		if !strings.HasPrefix(value, "GIT_") {
			env = append(env, value)
		}
	}
	runGit := func(args ...string) {
		t.Helper()
		cmd := exec.Command("git", args...)
		cmd.Dir = repo
		cmd.Env = env
		if out, err := cmd.CombinedOutput(); err != nil {
			t.Fatalf("git %v: %v: %s", args, err, out)
		}
	}
	write := func(name, content string, mode os.FileMode) {
		t.Helper()
		file := filepath.Join(repo, name)
		if err := os.MkdirAll(filepath.Dir(file), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(file, []byte(content), mode); err != nil {
			t.Fatal(err)
		}
	}
	runGit("init", "-q")
	write("go.mod", "module example.test/root\n", 0o600)
	write("lab/go.mod", "module example.test/lab\n", 0o600)
	for _, file := range []string{"root.go", "pkg/a.go", "pkg/b.go", "lab/root.go", "lab/worker/a.go", "lab/unstaged/a.go"} {
		write(file, "package example\n", 0o600)
	}
	runGit("add", "--", "go.mod", "lab/go.mod", "root.go", "pkg", "lab/root.go", "lab/worker")
	write("bin/go", "#!/bin/sh\nprintf '%s|%s\\n' \"${PWD##*/}\" \"$*\" >> \"$CALLS\"\n", 0o700)
	calls := filepath.Join(repo, "calls")
	cmd := exec.Command("bash", script)
	cmd.Dir = repo
	cmd.Env = append(env, "PATH="+filepath.Join(repo, "bin")+string(os.PathListSeparator)+os.Getenv("PATH"), "CALLS="+calls)
	if out, err := cmd.CombinedOutput(); err != nil {
		t.Fatalf("go vet hook: %v: %s", err, out)
	}
	got, err := os.ReadFile(calls)
	if err != nil {
		t.Fatal(err)
	}
	want := filepath.Base(repo) + "|vet . ./pkg\nlab|vet . ./worker\n"
	if string(got) != want {
		t.Fatalf("vet calls:\n%s\nwant:\n%s", got, want)
	}
}
