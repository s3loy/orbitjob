package main

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"io"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"

	"gopkg.in/yaml.v3"
	corev1 "k8s.io/api/core/v1"
	rbacv1 "k8s.io/api/rbac/v1"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	kubeyaml "k8s.io/apimachinery/pkg/util/yaml"
	"orbitjob/internal/core/app/execution"
)

func TestQualificationLoadManifests(t *testing.T) {
	if err := ValidateLoadManifests("../../deploy/load/namespace.yaml", "../../deploy/load/operations-rbac.yaml"); err != nil {
		t.Fatal(err)
	}
}

func TestTenantTaskAccountFollowsOperatorInstallationConfiguration(t *testing.T) {
	for _, tc := range []struct {
		name       string
		configured *string
		want       string
		invalid    bool
	}{
		{name: "omitted", want: execution.DefaultTaskServiceAccount},
		{name: "custom", configured: new("private-registry-task"), want: "private-registry-task"},
		{name: "empty", configured: new(""), invalid: true},
		{name: "invalid", configured: new("namespace/account"), invalid: true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			bin := t.TempDir()
			if err := os.WriteFile(filepath.Join(bin, "kubectl"), []byte("#!/bin/sh\nprintf '%s\\n' \"$LOAD_OPERATOR_DEPLOYMENT_JSON\"\n"), 0o755); err != nil {
				t.Fatal(err)
			}
			env := []map[string]string{{"name": "OPERATOR_NAMESPACE_TENANTS", "value": "tasks=tenant-a"}}
			if tc.configured != nil {
				env = append(env, map[string]string{"name": "OPERATOR_TASK_SERVICE_ACCOUNT", "value": *tc.configured})
			}
			raw, err := json.Marshal(map[string]any{"spec": map[string]any{"template": map[string]any{"spec": map[string]any{"containers": []map[string]any{{"env": env}}}}}})
			if err != nil {
				t.Fatal(err)
			}
			t.Setenv("PATH", bin+string(os.PathListSeparator)+os.Getenv("PATH"))
			t.Setenv("LOAD_OPERATOR_DEPLOYMENT_JSON", string(raw))
			name, err := currentTaskServiceAccount(t.Context())
			if (err != nil) != tc.invalid || (!tc.invalid && name != tc.want) {
				t.Fatalf("account=%q err=%v; want=%q invalid=%v", name, err, tc.want, tc.invalid)
			}
			mapping, err := currentNamespaceTenants(t.Context())
			if err != nil || mapping != "tasks=tenant-a" {
				t.Fatalf("operator namespace mapping changed: mapping=%q err=%v", mapping, err)
			}
		})
	}
}

func TestTenantNamespaceManifestGrantsOperatorInTenantNamespace(t *testing.T) {
	manifest := tenantNamespaceManifest("orbitjob-tasks-tenant-a", "orbitjob-system", "private-registry-task")
	if strings.Contains(manifest, "ClusterRole") {
		t.Fatal("tenant namespace manifest must not grant cluster-wide access")
	}

	type rule struct {
		APIGroups []string `yaml:"apiGroups"`
		Resources []string `yaml:"resources"`
		Verbs     []string `yaml:"verbs"`
	}
	type subject struct {
		Kind      string `yaml:"kind"`
		Name      string `yaml:"name"`
		Namespace string `yaml:"namespace"`
	}
	type object struct {
		Kind     string `yaml:"kind"`
		Metadata struct {
			Name      string `yaml:"name"`
			Namespace string `yaml:"namespace"`
		} `yaml:"metadata"`
		Rules                        []rule    `yaml:"rules"`
		RoleRef                      subject   `yaml:"roleRef"`
		Subjects                     []subject `yaml:"subjects"`
		AutomountServiceAccountToken *bool     `yaml:"automountServiceAccountToken"`
	}

	var role, binding, account object
	documents := 0
	decoder := yaml.NewDecoder(strings.NewReader(manifest))
	for {
		var got object
		if err := decoder.Decode(&got); err != nil {
			if err == io.EOF {
				break
			}
			t.Fatalf("decode tenant namespace manifest: %v", err)
		}
		documents++
		switch got.Kind {
		case "Role":
			role = got
		case "RoleBinding":
			binding = got
		case "ServiceAccount":
			account = got
		}
	}
	if documents != 6 {
		t.Fatalf("manifest documents = %d, want 6", documents)
	}
	if account.Metadata.Name != "private-registry-task" || account.Metadata.Namespace != "orbitjob-tasks-tenant-a" || account.AutomountServiceAccountToken == nil || *account.AutomountServiceAccountToken {
		t.Fatalf("task ServiceAccount does not match the operator configuration: %+v", account)
	}
	if role.Metadata.Name != "orbitjob-operator" || role.Metadata.Namespace != "orbitjob-tasks-tenant-a" {
		t.Fatalf("operator Role metadata = %s/%s", role.Metadata.Namespace, role.Metadata.Name)
	}
	wantRules := []rule{
		{[]string{"workloads.orbitjob.io"}, []string{"scheduledjobs"}, []string{"get", "list", "watch", "update", "patch"}},
		{[]string{"workloads.orbitjob.io"}, []string{"jobruns"}, []string{"get", "list", "watch", "create", "update", "patch", "delete"}},
		{[]string{"workloads.orbitjob.io"}, []string{"workflowjobs"}, []string{"get", "list", "watch", "patch"}},
		{[]string{"workloads.orbitjob.io"}, []string{"workflowruns"}, []string{"get", "list", "watch", "patch", "delete"}},
		{[]string{"workloads.orbitjob.io"}, []string{"scheduledjobs/status", "jobruns/status", "workflowruns/status", "workflowjobs/status"}, []string{"get", "update", "patch"}},
		{[]string{"batch"}, []string{"jobs"}, []string{"get", "list", "watch", "create", "update", "patch", "delete"}},
		{[]string{""}, []string{"pods"}, []string{"get", "list", "watch", "patch"}},
	}
	if !reflect.DeepEqual(role.Rules, wantRules) {
		t.Fatalf("operator Role rules = %#v, want %#v", role.Rules, wantRules)
	}
	wantRef := subject{Kind: "Role", Name: "orbitjob-operator"}
	wantSubjects := []subject{{Kind: "ServiceAccount", Name: "orbitjob-operator", Namespace: "orbitjob-system"}}
	if binding.Metadata.Namespace != "orbitjob-tasks-tenant-a" || !reflect.DeepEqual(binding.RoleRef, wantRef) || !reflect.DeepEqual(binding.Subjects, wantSubjects) {
		t.Fatalf("operator RoleBinding = %#v", binding)
	}
}

func TestTenantTaskNamesRemainKubernetesStrings(t *testing.T) {
	for _, name := range []string{"123", "true", "on", "null"} {
		t.Run(name, func(t *testing.T) {
			manifest := tenantNamespaceManifest(name, name, name)
			reader := kubeyaml.NewYAMLReader(bufio.NewReader(bytes.NewBufferString(manifest)))
			accounts := 0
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
					Subjects []rbacv1.Subject  `json:"subjects"`
				}
				if err := json.Unmarshal(raw, &object); err != nil {
					t.Fatalf("Kubernetes metadata and binding identities must be strings: %v\n%s", err, doc)
				}
				if object.Metadata.Name == "" || (object.Kind != "Namespace" && object.Metadata.Namespace != name) {
					t.Fatalf("decoded identity differs: kind=%q name=%q namespace=%q", object.Kind, object.Metadata.Name, object.Metadata.Namespace)
				}
				for _, subject := range object.Subjects {
					if subject.Namespace != name {
						t.Fatalf("binding subject namespace=%q, want %q", subject.Namespace, name)
					}
				}
				if object.Kind != "ServiceAccount" {
					continue
				}
				var account corev1.ServiceAccount
				if err := json.Unmarshal(raw, &account); err != nil {
					t.Fatal(err)
				}
				if account.Name != name || account.AutomountServiceAccountToken == nil || *account.AutomountServiceAccountToken {
					t.Fatalf("decoded ServiceAccount lost its identity or token setting: %+v", account)
				}
				accounts++
			}
			if accounts != 1 {
				t.Fatalf("decoded %d ServiceAccounts, want exactly one", accounts)
			}
		})
	}
}

func TestWithBackoffRetriesOnRateLimit(t *testing.T) {
	attempts := 0
	err := withBackoff(context.Background(), func() error {
		attempts++
		if attempts < 3 {
			return &APIError{StatusCode: 429, Message: "rate limited"}
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	if attempts != 3 {
		t.Fatalf("attempts = %d, want 3", attempts)
	}
}

func TestWithBackoffDoesNotRetryClientError(t *testing.T) {
	attempts := 0
	err := withBackoff(context.Background(), func() error {
		attempts++
		return &APIError{StatusCode: 400, Message: "bad request"}
	})
	if err == nil {
		t.Fatal("expected error")
	}
	if attempts != 1 {
		t.Fatalf("attempts = %d, want 1 (no retry on 400)", attempts)
	}
}

func TestWithBackoffGivesUpAfterCap(t *testing.T) {
	attempts := 0
	err := withBackoff(context.Background(), func() error {
		attempts++
		return &APIError{StatusCode: 0, Message: "connection refused"}
	})
	if err == nil {
		t.Fatal("expected error")
	}
	if attempts != 5 {
		t.Fatalf("attempts = %d, want 5 (initial + 4 retries)", attempts)
	}
}
