package main

import (
	"bufio"
	"bytes"
	"encoding/json"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"testing"

	corev1 "k8s.io/api/core/v1"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/apimachinery/pkg/util/validation"
	kubeyaml "k8s.io/apimachinery/pkg/util/yaml"
)

func TestHelmTaskAccountNamesRemainKubernetesStrings(t *testing.T) {
	chart := os.Getenv("ORBITJOB_CHART_UNDER_TEST")
	if chart == "" {
		chart = "../charts/orbitjob"
	}
	for _, name := range []string{"123", "true", "on", "null"} {
		t.Run(name, func(t *testing.T) {
			if problems := validation.IsDNS1123Subdomain(name); len(problems) != 0 {
				t.Fatalf("regression name must be a valid Kubernetes name: %v", problems)
			}
			values, err := json.Marshal(map[string]any{
				"taskNamespace": map[string]any{"name": name, "serviceAccountName": name},
				"operator":      map[string]any{"namespaceTenants": name + "=tenant-a," + name + "-alt=tenant-b"},
			})
			if err != nil {
				t.Fatal(err)
			}
			path := filepath.Join(t.TempDir(), "values.json")
			if err := os.WriteFile(path, values, 0o600); err != nil {
				t.Fatal(err)
			}
			manifest, err := exec.Command("helm", "template", "account-test", chart, "--namespace", "orbitjob-account-test", "-f", path).CombinedOutput()
			if err != nil {
				t.Fatalf("render chart: %v\n%s", err, manifest)
			}
			accounts := map[string]int{}
			reader := kubeyaml.NewYAMLReader(bufio.NewReader(bytes.NewReader(manifest)))
			for {
				doc, err := reader.Read()
				if err == io.EOF {
					break
				}
				if err != nil {
					t.Fatal(err)
				}
				raw, err := kubeyaml.ToJSON(doc)
				if err != nil {
					t.Fatal(err)
				}
				var object struct {
					Kind     string            `json:"kind"`
					Metadata metav1.ObjectMeta `json:"metadata"`
				}
				if err := json.Unmarshal(raw, &object); err != nil {
					t.Fatalf("Kubernetes object metadata is not string encoded: %v\n%s", err, doc)
				}
				if object.Kind == "Namespace" && object.Metadata.Name != name {
					t.Fatalf("namespace name decoded as %q, want %q", object.Metadata.Name, name)
				}
				if object.Kind != "ServiceAccount" || object.Metadata.Name != name {
					continue
				}
				var account corev1.ServiceAccount
				if err := json.Unmarshal(raw, &account); err != nil {
					t.Fatalf("decode Kubernetes ServiceAccount: %v\n%s", err, doc)
				}
				if account.AutomountServiceAccountToken == nil || *account.AutomountServiceAccountToken {
					t.Fatalf("task ServiceAccount token must remain disabled: %+v", account)
				}
				accounts[account.Namespace]++
			}
			if len(accounts) != 2 || accounts[name] != 1 || accounts[name+"-alt"] != 1 {
				t.Fatalf("decoded task ServiceAccounts=%v, want exactly one in each mapped namespace", accounts)
			}
		})
	}
}
