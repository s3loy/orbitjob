package main

import (
	"archive/tar"
	"compress/gzip"
	"debug/buildinfo"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"testing"
)

func TestInstallationPackagePreservesSourceMetadata(t *testing.T) {
	for _, tc := range []struct {
		name, output, dirty string
		temporaryInSource   bool
	}{
		{name: "default dist", output: "dist"},
		{name: "unignored output", output: "custom-output"},
		{name: "temporary directory in source", output: "dist", temporaryInSource: true},
		{name: "tracked source edit", output: "dist", dirty: "cmd/orbitjob/main.go"},
		{name: "untracked source", output: "dist", dirty: "untracked.go"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			fixture := newPackageMetadataFixture(t)
			if tc.dirty != "" {
				file, err := os.OpenFile(filepath.Join(fixture.root, tc.dirty), os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o600)
				if err != nil {
					t.Fatal(err)
				}
				if _, err := file.WriteString("\n// A source change present before packaging.\n"); err != nil {
					t.Fatal(err)
				}
				if err := file.Close(); err != nil {
					t.Fatal(err)
				}
			}
			if tc.temporaryInSource {
				temporary := filepath.Join(fixture.root, "temporary")
				if err := os.Mkdir(temporary, 0o700); err != nil {
					t.Fatal(err)
				}
				fixture.env = packageMetadataEnv(fixture.env, "TMPDIR", temporary)
			}
			output := filepath.Join(fixture.root, tc.output)
			command := exec.Command("bash", "scripts/package-installation.sh", "v0.3.0", "registry.invalid/project", fixture.receipts, output, "--host-only")
			command.Dir, command.Env = fixture.root, fixture.env
			if log, err := command.CombinedOutput(); err != nil {
				t.Fatalf("package fixture: %v\n%s", err, log)
			}
			archive := filepath.Join(output, "orbitjob-install-v0.3.0-"+runtime.GOOS+"-"+runtime.GOARCH+"-local.tar.gz")
			files := packageMetadataArchive(t, archive)
			prefix := "orbitjob-install-v0.3.0/"
			state, modified := "clean", "false"
			if tc.dirty != "" {
				state, modified = "working-tree", "true"
			}
			want := "version=v0.3.0\nrevision=" + fixture.revision + "\nsource=" + state + "\n"
			if actual := string(files[prefix+"RELEASE"]); actual != want {
				t.Errorf("package source metadata: got %q, want %q", actual, want)
			}
			for _, name := range []string{"orbitjob-", "orbitjob-configure-"} {
				binary := filepath.Join(t.TempDir(), name+runtime.GOOS+"-"+runtime.GOARCH)
				if err := os.WriteFile(binary, files[prefix+"bin/"+filepath.Base(binary)], 0o700); err != nil {
					t.Fatal(err)
				}
				info, err := buildinfo.ReadFile(binary)
				if err != nil {
					t.Fatal(err)
				}
				settings := make(map[string]string)
				for _, setting := range info.Settings {
					settings[setting.Key] = setting.Value
				}
				if settings["vcs.revision"] != fixture.revision || settings["vcs.modified"] != modified {
					t.Errorf("%s Git build information: revision=%s modified=%s, want %s/%s", name, settings["vcs.revision"], settings["vcs.modified"], fixture.revision, modified)
				}
				if name == "orbitjob-" {
					actual, err := exec.Command(binary).CombinedOutput()
					if err != nil || string(actual) != want {
						t.Errorf("CLI embedded source metadata: got %q (%v), want %q", actual, err, want)
					}
				}
			}
			if tc.output == "dist" && tc.dirty == "" && fixture.git(t, "status", "--porcelain") != "" {
				t.Error("default package output changed the checkout status")
			}
		})
	}
}

func TestFormalPackageUploadRequiresExactCleanSourceMetadata(t *testing.T) {
	job := readReleaseWorkflow(t, "release.yml").Jobs["chart"]
	var command string
	for _, step := range job.Steps {
		if strings.Contains(step.Run, "bash scripts/package-installation.sh") {
			command = step.Run
		}
	}
	if command == "" {
		t.Fatal("formal package command is missing")
	}
	// The fixture owner is lowercase; avoid the hosted Linux Bash case-fold
	// syntax when exercising the same metadata gate on macOS Bash 3.
	command = strings.ReplaceAll(command, "${GITHUB_REPOSITORY_OWNER,,}", "${GITHUB_REPOSITORY_OWNER}")
	for _, tc := range []struct {
		name, version, revision, source string
		valid                           bool
	}{
		{name: "verified source", version: "v0.3.0", source: "clean", valid: true},
		{name: "working tree", version: "v0.3.0", source: "working-tree"},
		{name: "wrong version", version: "v0.2.1", source: "clean"},
		{name: "wrong revision", version: "v0.3.0", revision: strings.Repeat("a", 40), source: "clean"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			fixture := newPackageMetadataFixture(t)
			fixture.write(t, "scripts/package-installation.sh", `#!/usr/bin/env bash
set -euo pipefail
mkdir -p "$4"
temporary=$(mktemp -d)
trap 'rm -rf "$temporary"' EXIT
mkdir "$temporary/orbitjob-install-$VERSION"
printf 'version=%s\nrevision=%s\nsource=%s\n' "$FIXTURE_VERSION" "$FIXTURE_REVISION" "$FIXTURE_SOURCE" > "$temporary/orbitjob-install-$VERSION/RELEASE"
tar -czf "$4/orbitjob-install-$VERSION.tar.gz" -C "$temporary" "orbitjob-install-$VERSION"
`)
			fixture.commit(t)
			revision := tc.revision
			if revision == "" {
				revision = fixture.revision
			}
			cmd := exec.Command("bash", "-e", "-c", command)
			cmd.Dir = fixture.root
			cmd.Env = append(fixture.env,
				"VERSION=v0.3.0", "RELEASE_SHA="+fixture.revision,
				"GITHUB_REPOSITORY_OWNER=fixture", "RUNNER_TEMP="+t.TempDir(),
				"GITHUB_STEP_SUMMARY="+filepath.Join(t.TempDir(), "summary"),
				"FIXTURE_VERSION="+tc.version, "FIXTURE_REVISION="+revision, "FIXTURE_SOURCE="+tc.source)
			log, err := cmd.CombinedOutput()
			if (err == nil) != tc.valid {
				t.Fatalf("upload gate valid=%v: %v\n%s", tc.valid, err, log)
			}
			if !tc.valid && !strings.Contains(string(log), "Installation package does not identify the verified clean release source") {
				t.Fatalf("invalid package failed outside the metadata gate: %v\n%s", err, log)
			}
		})
	}
}

type packageMetadataFixture struct {
	root, receipts, revision string
	env                      []string
}

func newPackageMetadataFixture(t *testing.T) *packageMetadataFixture {
	t.Helper()
	base := t.TempDir()
	fixture := &packageMetadataFixture{root: filepath.Join(base, "source"), receipts: filepath.Join(base, "receipts")}
	for _, path := range []string{fixture.root, fixture.receipts, filepath.Join(base, "tools"), filepath.Join(base, "temporary")} {
		if err := os.Mkdir(path, 0o700); err != nil {
			t.Fatal(err)
		}
	}
	for _, entry := range os.Environ() {
		key := strings.SplitN(entry, "=", 2)[0]
		if strings.HasPrefix(key, "GIT_") || key == "TMPDIR" || key == "GOOS" || key == "GOARCH" || key == "GOFLAGS" || key == "GOENV" || key == "GOWORK" || key == "GOTOOLCHAIN" || key == "PATH" {
			continue
		}
		fixture.env = append(fixture.env, entry)
	}
	fixture.env = append(fixture.env, "GIT_CONFIG_NOSYSTEM=1", "GIT_CONFIG_GLOBAL="+os.DevNull, "GOENV=off", "GOWORK=off", "GOFLAGS=", "GOTOOLCHAIN=local", "TMPDIR="+filepath.Join(base, "temporary"), "PATH="+filepath.Join(base, "tools")+string(os.PathListSeparator)+os.Getenv("PATH"))
	script, err := os.ReadFile("package-installation.sh")
	if err != nil {
		t.Fatal(err)
	}
	fixture.write(t, "scripts/package-installation.sh", string(script))
	ignore, err := os.ReadFile(filepath.Join("..", ".gitignore"))
	if err != nil {
		t.Fatal(err)
	}
	fixture.write(t, ".gitignore", string(ignore))
	fixture.write(t, "go.mod", "module packaging.test\n\ngo 1.24.0\n")
	program := `package main
import "fmt"
var releaseVersion, releaseRevision, releaseSource string
func main() { fmt.Printf("version=%s\nrevision=%s\nsource=%s\n", releaseVersion, releaseRevision, releaseSource) }
`
	fixture.write(t, "cmd/orbitjob/main.go", program)
	fixture.write(t, "cmd/configure/main.go", program)
	fixture.write(t, "scripts/validate-release-version.sh", "#!/usr/bin/env bash\nexit 0\n")
	fixture.write(t, "scripts/package_documentation.py", "# Documentation relocation is tested separately.\n")
	fixture.write(t, "LICENSE", "Fixture license\n")
	fixture.write(t, "charts/orbitjob/Chart.yaml", "name: orbitjob\nversion: 0.3.0\nappVersion: 0.3.0\n")
	manifest := regexp.MustCompile(`(?ms)^installation_docs=\(\n(.*?)^\)`).FindSubmatch(script)
	if len(manifest) != 2 {
		t.Fatal("installation documentation manifest is missing")
	}
	for _, name := range strings.Fields(string(manifest[1])) {
		fixture.write(t, name, "# Fixture\n")
	}
	for i, component := range []string{"admin-api", "scheduler", "operator", "migrate", "bootstrap", "log-archive", "admission"} {
		if err := os.WriteFile(filepath.Join(fixture.receipts, component+".digest"), []byte(fmt.Sprintf("sha256:%064x\n", i+1)), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	helm := `#!/usr/bin/env python3
import pathlib, re, sys
if sys.argv[1] == 'package':
    destination = pathlib.Path(sys.argv[sys.argv.index('--destination') + 1])
    (destination / 'orbitjob-0.3.0.tgz').write_text('fixture chart')
elif sys.argv[1] == 'template':
    values = pathlib.Path(sys.argv[sys.argv.index('-f') + 1]).read_text()
    registry = re.search(r'imageRegistry: "([^"]+)"', values)[1]
    for repository, tag, digest in re.findall(r'repository: ([^,]+), tag: "([^"]+)", digest: "([^"]+)"', values):
        print('image: ' + registry + '/' + repository + ':' + tag + '@' + digest)
else:
    sys.exit('unexpected Helm command')
`
	if err := os.WriteFile(filepath.Join(base, "tools", "helm"), []byte(helm), 0o700); err != nil {
		t.Fatal(err)
	}
	fixture.git(t, "init", "-q", "-b", "main")
	fixture.git(t, "config", "user.name", "OrbitJob Test")
	fixture.git(t, "config", "user.email", "orbitjob@example.invalid")
	fixture.commit(t)
	return fixture
}

func (fixture *packageMetadataFixture) write(t *testing.T, name, contents string) {
	t.Helper()
	path := filepath.Join(fixture.root, name)
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(contents), 0o600); err != nil {
		t.Fatal(err)
	}
}

func (fixture *packageMetadataFixture) git(t *testing.T, args ...string) string {
	t.Helper()
	cmd := exec.Command("git", args...)
	cmd.Dir, cmd.Env = fixture.root, fixture.env
	out, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatalf("fixture git %v: %v\n%s", args, err, out)
	}
	return strings.TrimSpace(string(out))
}

func (fixture *packageMetadataFixture) commit(t *testing.T) {
	t.Helper()
	fixture.git(t, "add", ".")
	fixture.git(t, "commit", "-q", "-m", "Fixture")
	fixture.revision = fixture.git(t, "rev-parse", "HEAD")
}

func packageMetadataEnv(env []string, key, value string) []string {
	result := make([]string, 0, len(env)+1)
	for _, entry := range env {
		if !strings.HasPrefix(entry, key+"=") {
			result = append(result, entry)
		}
	}
	return append(result, key+"="+value)
}

func packageMetadataArchive(t *testing.T, name string) map[string][]byte {
	t.Helper()
	file, err := os.Open(name)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = file.Close() }()
	compressed, err := gzip.NewReader(file)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = compressed.Close() }()
	archive := tar.NewReader(compressed)
	files := make(map[string][]byte)
	for {
		header, err := archive.Next()
		if err == io.EOF {
			return files
		}
		if err != nil {
			t.Fatal(err)
		}
		if header.Typeflag != tar.TypeReg {
			continue
		}
		files[header.Name], err = io.ReadAll(archive)
		if err != nil {
			t.Fatal(err)
		}
	}
}
