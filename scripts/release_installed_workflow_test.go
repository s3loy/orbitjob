package main

import (
	"strings"
	"testing"
)

func TestHostedInstallationRequiresLifecycleWithoutConsoleFixtures(t *testing.T) {
	job := readReleaseWorkflow(t, "verification.yml").Jobs["installation"]
	create, verify, cleanup := -1, -1, -1
	for i, step := range job.Steps {
		if strings.Contains(step.Run, "scripts/console-installed.py") ||
			strings.Contains(step.Run, "test:installed") ||
			strings.Contains(step.Run, "installed.config.ts") ||
			strings.Contains(step.Run, "admission.nativeWriters") {
			t.Fatal("installed Console fixtures must run locally")
		}
		switch {
		case strings.HasPrefix(step.Run, `kind create cluster --name "$KIND_CLUSTER_NAME" --kubeconfig "$KUBECONFIG"`):
			if step.If != "" || step.ContinueOnError {
				t.Fatal("creating the installation cluster is optional")
			}
			create = i
		case step.Run == "make kind-verify" && step.Env["ORBITJOB_VERIFY_PUBLISHED_UPGRADE"] != "true":
			if step.If != "" || step.ContinueOnError {
				t.Fatal("the installation lifecycle check is optional")
			}
			verify = i
		case step.Run == `kind delete cluster --name "$KIND_CLUSTER_NAME"`:
			if step.If != "always() && steps.prerequisites.outcome == 'success'" {
				t.Fatal("the disposable installation cluster must be cleaned up after a lifecycle failure")
			}
			cleanup = i
		}
	}
	if create < 0 || verify <= create || cleanup <= verify {
		t.Fatal("installation verification requires cluster creation, lifecycle checks, and cleanup in order")
	}
}

func TestHostedInstallationUploadsOnlyPublishedUpgradeReceipt(t *testing.T) {
	job := readReleaseWorkflow(t, "verification.yml").Jobs["installation"]
	uploads := 0
	for _, step := range job.Steps {
		if !strings.HasPrefix(step.Uses, "actions/upload-artifact@") {
			continue
		}
		uploads++
		if step.If != "inputs.verify_published_upgrade" ||
			step.With["path"] != "${{ runner.temp }}/published-upgrade.json" ||
			step.With["if-no-files-found"] != "error" {
			t.Fatalf("invalid published upgrade receipt upload: %+v", step)
		}
	}
	if uploads != 1 {
		t.Fatalf("expected one sanitized published upgrade receipt, got %d uploads", uploads)
	}
}

func TestPublishedUpgradeRequiresDedicatedClusterAndReceipt(t *testing.T) {
	job := readReleaseWorkflow(t, "verification.yml").Jobs["installation"]
	for _, step := range job.Steps {
		if step.Env["ORBITJOB_VERIFY_PUBLISHED_UPGRADE"] != "true" {
			continue
		}
		if step.If != "inputs.verify_published_upgrade" || step.ContinueOnError || step.Run != "make kind-verify" ||
			step.Env["KIND_CLUSTER_NAME"] != "orbitjob-published-upgrade" ||
			step.Env["KUBECONFIG"] != "${{ runner.temp }}/orbitjob-published-upgrade-kubeconfig" ||
			step.Env["ORBITJOB_UPGRADE_RECEIPT"] != "${{ runner.temp }}/published-upgrade.json" {
			t.Fatalf("invalid published upgrade gate: %+v", step)
		}
		return
	}
	t.Fatal("published upgrade verification step is missing")
}
