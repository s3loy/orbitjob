package main

import (
	"os"
	"reflect"
	"testing"

	sqlmock "github.com/DATA-DOG/go-sqlmock"
	"k8s.io/client-go/kubernetes/fake"

	"orbitjob/internal/core/app/execution"
	"orbitjob/internal/operator"
)

func TestTaskServiceAccountConfigurationAndRuntimeWiring(t *testing.T) {
	for _, configured := range []string{"orbitjob-task", "private-registry-task", "task.identity", "123", "true", "on", "null"} {
		t.Run(configured, func(t *testing.T) {
			t.Setenv(envTaskServiceAccount, configured)
			name, err := loadTaskServiceAccountName()
			if err != nil {
				t.Fatal(err)
			}
			tenants := operator.NamespaceTenantResolver{Tenants: map[string]string{"tasks": "tenant-a", "tasks-alt": "tenant-b"}}
			rt := buildRuntime(operator.Controller{Kubernetes: fake.NewSimpleClientset(), Queue: operator.NewQueue()}, nil, tenants, name)
			if rt.TaskServiceAccountName != configured || !reflect.DeepEqual(rt.Tenants, tenants) {
				t.Fatalf("runtime lost installation configuration: account=%q tenants=%+v", rt.TaskServiceAccountName, rt.Tenants)
			}
		})
	}
}

func TestTaskServiceAccountDefaultIsDedicatedAccount(t *testing.T) {
	// LookupEnv distinguishes an omitted setting from an explicitly empty one.
	t.Setenv(envTaskServiceAccount, "")
	if err := os.Unsetenv(envTaskServiceAccount); err != nil {
		t.Fatal(err)
	}
	name, err := loadTaskServiceAccountName()
	if err != nil || name != execution.DefaultTaskServiceAccount {
		t.Fatalf("default account=%q err=%v", name, err)
	}
}

func TestTaskServiceAccountRejectsInvalidInstallationConfiguration(t *testing.T) {
	for _, name := range []string{"", " ", "namespace/account", "task,admin", "UPPERCASE"} {
		t.Run(name, func(t *testing.T) {
			t.Setenv(envTaskServiceAccount, name)
			if _, err := loadTaskServiceAccountName(); err == nil {
				t.Fatalf("accepted invalid ServiceAccount %q", name)
			}
		})
	}
}

func TestRunRejectsInvalidTaskServiceAccountBeforeBuildingController(t *testing.T) {
	clearDSNEnv(t)
	t.Setenv("OPERATOR_DSN", "postgres://operator-test")
	t.Setenv("OPERATOR_NAMESPACE_TENANTS", "tasks=tenant-a")
	t.Setenv(envTaskServiceAccount, "namespace/account")
	db, _, err := sqlmock.New()
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = db.Close() })
	recorder := stubWiring(t)
	openDBSucceeding(t, db, recorder)
	requireRunError(t, envTaskServiceAccount+" must be a valid Kubernetes ServiceAccount name")
}
