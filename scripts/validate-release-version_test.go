package main

import (
	"encoding/json"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

func TestValidateReleaseVersion(t *testing.T) {
	tests := []struct {
		name  string
		value string
		valid bool
	}{
		{name: "release", value: "v1.2.3", valid: true},
		{name: "numeric prerelease zero", value: "v1.2.3-0", valid: true},
		{name: "alphanumeric prerelease", value: "v1.2.3-rc.1", valid: true},
		{name: "alphanumeric leading zero", value: "v1.2.3-alpha-01", valid: true},
		{name: "build metadata", value: "v1.2.3+build.01", valid: false},
		{name: "missing prefix", value: "1.2.3", valid: false},
		{name: "invalid version", value: "vfoo", valid: false},
		{name: "major leading zero", value: "v01.2.3", valid: false},
		{name: "minor leading zero", value: "v1.02.3", valid: false},
		{name: "patch leading zero", value: "v1.2.03", valid: false},
		{name: "numeric prerelease leading zero", value: "v1.2.3-01", valid: false},
		{name: "nested numeric prerelease leading zero", value: "v1.2.3-rc.01", valid: false},
		{name: "empty prerelease", value: "v1.2.3-", valid: false},
		{name: "empty identifier", value: "v1.2.3-rc..1", valid: false},
		{name: "shell metacharacter", value: "v1.2.3;echo-owned", valid: false},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			chart := releaseChart(t, strings.TrimPrefix(tt.value, "v"), "version: "+strings.TrimPrefix(tt.value, "v")+"\nappVersion: \""+strings.TrimPrefix(tt.value, "v")+"\"\n")
			err := exec.Command("bash", "validate-release-version.sh", tt.value, chart, filepath.Dir(chart)).Run()
			if tt.valid && err != nil {
				t.Fatalf("valid version %q rejected: %v", tt.value, err)
			}
			if !tt.valid && err == nil {
				t.Fatalf("invalid version %q accepted", tt.value)
			}
		})
	}
}

func TestValidateReleaseVersionRequiresMatchingChart(t *testing.T) {
	for _, tt := range []struct {
		name, chart string
		valid       bool
	}{
		{"matching scalars", "version: 1.2.3\nappVersion: \"1.2.3\"\n", true},
		{"matching quoted scalars", "version: '1.2.3' # chart\nappVersion: \"1.2.3\" # image\n", true},
		{"stale chart", "version: 1.2.2\nappVersion: \"1.2.3\"\n", false},
		{"stale image", "version: 1.2.3\nappVersion: \"1.2.2\"\n", false},
		{"missing chart version", "appVersion: \"1.2.3\"\n", false},
		{"missing image version", "version: 1.2.3\n", false},
		{"duplicate version", "version: 1.2.3\nversion: 1.2.3\nappVersion: 1.2.3\n", false},
		{"duplicate appVersion", "version: 1.2.3\nappVersion: 1.2.3\nappVersion: 1.2.3\n", false},
		{"mismatched quote", "version: 1.2.3\nappVersion: '1.2.3\"\n", false},
		{"nested fields", "metadata:\n  version: 1.2.3\n  appVersion: 1.2.3\n", false},
		{"missing file", "", false},
	} {
		t.Run(tt.name, func(t *testing.T) {
			chart := releaseChart(t, "1.2.3", tt.chart)
			if tt.chart == "" {
				if err := os.Remove(chart); err != nil {
					t.Fatal(err)
				}
			}
			out, err := exec.Command("bash", "validate-release-version.sh", "v1.2.3", chart, filepath.Dir(chart)).CombinedOutput()
			if (err == nil) != tt.valid {
				t.Fatalf("valid=%v, err=%v: %s", tt.valid, err, out)
			}
		})
	}
}

func releaseChart(t *testing.T, version, contents string) string {
	t.Helper()
	chart := filepath.Join(t.TempDir(), "Chart.yaml")
	if err := os.WriteFile(chart, []byte(contents), 0o600); err != nil {
		t.Fatal(err)
	}
	root := filepath.Dir(chart)
	for name, contents := range map[string]string{
		"internal/admin/http/openapi.go": "Info: OpenAPIInfo{Version: " + quoteReleaseVersion(t, version) + "}",
		"api/openapi.yaml":               "info:\n  version: " + quoteReleaseVersion(t, version) + "\npaths: {}\n",
		"web/package.json":               `{"version":` + quoteReleaseVersion(t, version) + `,"dependencies":{"fixture":"0.2.1"}}`,
		"web/package-lock.json":          `{"version":` + quoteReleaseVersion(t, version) + `,"packages":{"":{"version":` + quoteReleaseVersion(t, version) + `},"node_modules/fixture":{"version":"0.2.1"}}}`,
		"published-release.env":          "VERSION=v0.2.1\n",
	} {
		releaseVersionFixtureFile(t, root, name, contents)
	}
	return chart
}

func quoteReleaseVersion(t *testing.T, value string) string {
	t.Helper()
	out, err := json.Marshal(value)
	if err != nil {
		t.Fatal(err)
	}
	return string(out)
}

func releaseVersionFixtureFile(t *testing.T, root, name, contents string) {
	t.Helper()
	path := filepath.Join(root, filepath.FromSlash(name))
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(contents), 0o600); err != nil {
		t.Fatal(err)
	}
}

func TestValidateReleaseVersionRejectsProductDrift(t *testing.T) {
	for _, tc := range []struct{ name, path, contents, diagnostic string }{
		{"owner", "internal/admin/http/openapi.go", `Info: OpenAPIInfo{Version: "0.1.0"}`, "OpenAPI source"},
		{"generated", "api/openapi.yaml", "info:\n  version: 0.1.0\npaths: {}\n", "OpenAPI info.version"},
		{"console", "web/package.json", `{"version":"0.0.0"}`, "Console package.version"},
		{"lock root", "web/package-lock.json", `{"version":"0.0.0","packages":{"":{"version":"1.2.3"}}}`, "Console lock.version"},
		{"lock package", "web/package-lock.json", `{"version":"1.2.3","packages":{"":{"version":"0.0.0"}}}`, "Console lock.packages[root].version"},
		{"missing field", "web/package.json", `{}`, "Console package.version"},
		{"invalid metadata", "web/package.json", `{`, "Product version check failed"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			chart := releaseChart(t, "1.2.3", "version: 1.2.3\nappVersion: 1.2.3\n")
			root := filepath.Dir(chart)
			releaseVersionFixtureFile(t, root, tc.path, tc.contents)
			out, err := exec.Command("bash", "validate-release-version.sh", "v1.2.3", chart, root).CombinedOutput()
			if err == nil || !strings.Contains(string(out), tc.diagnostic) {
				t.Fatalf("product mismatch was not identified: err=%v, output=%s", err, out)
			}
		})
	}
}

func TestValidateReleaseVersionRetainsIndependentVersions(t *testing.T) {
	chart := releaseChart(t, "1.2.3", "version: 1.2.3\nappVersion: 1.2.3\n")
	root := filepath.Dir(chart)
	paths := []string{"web/package.json", "web/package-lock.json", "published-release.env"}
	before := make(map[string]string)
	for _, name := range paths {
		data, err := os.ReadFile(filepath.Join(root, name))
		if err != nil {
			t.Fatal(err)
		}
		before[name] = string(data)
	}
	if out, err := exec.Command("bash", "validate-release-version.sh", "v1.2.3", chart, root).CombinedOutput(); err != nil {
		t.Fatalf("independent versions rejected: %v: %s", err, out)
	}
	for _, name := range paths {
		data, err := os.ReadFile(filepath.Join(root, name))
		if err != nil || string(data) != before[name] {
			t.Errorf("independent metadata changed: %s (error %v)", name, err)
		}
	}
}
