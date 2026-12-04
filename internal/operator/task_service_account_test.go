package operator

import (
	"encoding/json"
	"fmt"
	"testing"

	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/client-go/kubernetes/fake"

	"orbitjob/internal/core/app/execution"
	"orbitjob/internal/core/domain/jobrun"
	"orbitjob/internal/core/domain/revision"
)

func TestReconcileUsesInstallationAccountInEveryMappedNamespace(t *testing.T) {
	for _, version := range []int32{0, 1} {
		for _, namespace := range []string{"finance", "finance-alt"} {
			t.Run(fmt.Sprintf("v%d/%s", version, namespace), func(t *testing.T) {
				obj := jobRunObject(t)
				obj.SetNamespace(namespace)
				// Unsupported fields in either the Run or pinned template cannot
				// replace the installation-owned identity.
				obj.Object["spec"].(map[string]any)["serviceAccountName"] = "privileged"
				source := scheduledJobObject(t)
				source.SetNamespace(namespace)
				dyn := fakeDynamic(t, &obj, &source)
				var declared map[string]any
				if err := json.Unmarshal([]byte(pinnedSpec), &declared); err != nil {
					t.Fatal(err)
				}
				declared["executionPolicyVersion"] = version
				declared["jobTemplate"].(map[string]any)["serviceAccountName"] = "privileged"
				raw, err := json.Marshal(declared)
				if err != nil {
					t.Fatal(err)
				}
				rev := revisionFor(t, 7, string(raw))
				rev.Identity.Namespace = namespace
				runs := &fakeRuns{found: true, stored: jobrun.StoredRun{ID: 11, RevisionID: 7, Phase: jobrun.Pending, MaxAttempts: 2, Epoch: 4}}
				jobs := &fakeJobs{}
				rt := newRuntime(t, dyn, &fakeRevisions{byID: map[int64]revision.Revision{7: rev}}, runs, jobs)
				rt.Tenants = NamespaceTenantResolver{Tenants: map[string]string{"finance": executionTenant, "finance-alt": executionTenant}}
				rt.TaskServiceAccountName = "private-registry-task"
				if err := rt.ReconcileJobRun(t.Context(), obj); err != nil {
					t.Fatal(err)
				}
				created := jobs.lastCreated()
				if created == nil {
					t.Fatal("no Kubernetes Job created")
				}
				pod := created.Spec.Template.Spec
				if created.Namespace != namespace || pod.ServiceAccountName != rt.TaskServiceAccountName || pod.AutomountServiceAccountToken == nil || *pod.AutomountServiceAccountToken {
					t.Fatalf("wrong workload identity: namespace=%q account=%q automount=%v", created.Namespace, pod.ServiceAccountName, pod.AutomountServiceAccountToken)
				}
			})
		}
	}
}

func TestServiceAccountChangeAdoptsExistingJobWithoutMutatingIt(t *testing.T) {
	obj := jobRunObject(t)
	legacy := execution.BuildJob(execution.Identity{RunName: obj.GetName(), RunUID: string(obj.GetUID()), RevisionID: "7", Attempt: 1}, obj.GetNamespace(), execution.Template{Image: "task"})
	legacy.Spec.Template.Spec.ServiceAccountName = "default"
	legacy.UID = "legacy-job-uid"
	legacy.ResourceVersion = "100"
	client := fake.NewSimpleClientset(legacy)
	runs := &fakeRuns{found: true, stored: jobrun.StoredRun{ID: 11, RevisionID: 7, Phase: jobrun.Pending, MaxAttempts: 2, Epoch: 4}}
	rt := newRuntime(t, fakeDynamic(t, &obj), &fakeRevisions{byID: map[int64]revision.Revision{7: revisionFor(t, 7, pinnedSpec)}}, runs, execution.Adapter{Client: execution.KubernetesJobClient{Client: client.BatchV1(), Core: client.CoreV1()}})
	rt.TaskServiceAccountName = "new-dedicated-account"
	if err := rt.ReconcileJobRun(t.Context(), obj); err != nil {
		t.Fatal(err)
	}
	actual, err := client.BatchV1().Jobs(legacy.Namespace).Get(t.Context(), legacy.Name, metav1.GetOptions{})
	if err != nil {
		t.Fatal(err)
	}
	for _, action := range client.Actions() {
		if action.GetVerb() != "get" {
			t.Fatalf("adopting a legacy Job mutated Kubernetes: %s", action.GetVerb())
		}
	}
	if actual.Spec.Template.Spec.ServiceAccountName != "default" || len(runs.attempts) != 1 || runs.attempts[0].attempt.KubernetesJobUID != "legacy-job-uid" {
		t.Fatalf("configuration change disturbed adoption: account=%q attempts=%+v", actual.Spec.Template.Spec.ServiceAccountName, runs.attempts)
	}
}

func TestServiceAccountChangeDoesNotRecreateBoundLegacyJob(t *testing.T) {
	rt, runs, jobs := recoveryFixture(t)
	jobs.job.Spec.Template.Spec.ServiceAccountName = "default"
	rt.TaskServiceAccountName = "new-dedicated-account"
	if _, err := rt.RecoverExecutions(t.Context(), []string{executionTenant}, 10, &ExecutionRecoveryCursor{}); err != nil {
		t.Fatal(err)
	}
	if jobs.job.Spec.Template.Spec.ServiceAccountName != "default" || len(jobs.created) != 0 || len(jobs.deleted) != 0 || runs.stored.AttemptUID != string(jobs.job.UID) {
		t.Fatalf("configuration change disturbed bound legacy execution: run=%+v creates=%d deletes=%v", runs.stored, len(jobs.created), jobs.deleted)
	}
}
