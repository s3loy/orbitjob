package execution

import (
	"fmt"
	"testing"

	"k8s.io/client-go/kubernetes/fake"
)

func TestTaskServiceAccountReachesCreatedJobForEveryPolicyVersion(t *testing.T) {
	for _, version := range []int32{0, 1} {
		for _, account := range []string{"", "private-registry-task"} {
			t.Run(fmt.Sprintf("v%d/%s", version, account), func(t *testing.T) {
				client := fake.NewSimpleClientset()
				adapter := Adapter{Client: KubernetesJobClient{Client: client.BatchV1(), Core: client.CoreV1()}}
				job := BuildJob(identity(), "finance", Template{ExecutionPolicyVersion: version, Image: "task"}, JobOptions{ServiceAccountName: account})
				if _, err := adapter.Ensure(t.Context(), job); err != nil {
					t.Fatal(err)
				}
				created, found, err := adapter.Get(t.Context(), job.Namespace, job.Name)
				if err != nil || !found {
					t.Fatalf("created Job missing: found=%v err=%v", found, err)
				}
				want := account
				if want == "" {
					want = DefaultTaskServiceAccount
				}
				pod := created.Spec.Template.Spec
				if pod.ServiceAccountName != want || pod.AutomountServiceAccountToken == nil || *pod.AutomountServiceAccountToken {
					t.Fatalf("created Pod identity=%q automount=%v; want %q and false", pod.ServiceAccountName, pod.AutomountServiceAccountToken, want)
				}
			})
		}
	}
}
