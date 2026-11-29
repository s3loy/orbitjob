package logarchive

import (
	"context"
	"fmt"
	"testing"
	"time"

	"github.com/google/uuid"
	corev1 "k8s.io/api/core/v1"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/apimachinery/pkg/apis/meta/v1/unstructured"
	"k8s.io/apimachinery/pkg/labels"
	"k8s.io/apimachinery/pkg/runtime"
	"k8s.io/apimachinery/pkg/runtime/schema"
	"k8s.io/apimachinery/pkg/types"
	"k8s.io/apimachinery/pkg/util/wait"
	"k8s.io/apimachinery/pkg/watch"
	dynamicfake "k8s.io/client-go/dynamic/fake"
	kubefake "k8s.io/client-go/kubernetes/fake"
	ktesting "k8s.io/client-go/testing"
	"k8s.io/client-go/tools/cache"
	"k8s.io/client-go/util/workqueue"
	api "orbitjob/api/kubernetes/workloads/v1alpha1"
	"orbitjob/internal/core/app/execution"
)

func unstructuredRun(t *testing.T, run *api.JobRun) *unstructured.Unstructured {
	t.Helper()
	data, err := runtime.DefaultUnstructuredConverter.ToUnstructured(run)
	if err != nil {
		t.Fatal(err)
	}
	obj := &unstructured.Unstructured{Object: data}
	obj.SetGroupVersionKind(api.GroupVersion.WithKind("JobRun"))
	return obj
}

func observedRunStore(t *testing.T, run *api.JobRun) cache.Store {
	t.Helper()
	store := cache.NewStore(cache.MetaNamespaceKeyFunc)
	if err := store.Add(unstructuredRun(t, run)); err != nil {
		t.Fatal(err)
	}
	return store
}

func TestArchiveWatchInitialHistoryIdleAndRelist(t *testing.T) {
	const namespace = "managed"
	const history = 46
	fixture := func(namespace string, name string) *unstructured.Unstructured {
		return unstructuredRun(t, &api.JobRun{ObjectMeta: metav1.ObjectMeta{
			Namespace: namespace, Name: name, UID: types.UID(uuid.NewString()), ResourceVersion: "1",
		}})
	}
	runs := make([]runtime.Object, 0, history+1)
	for i := range history {
		runs = append(runs, fixture(namespace, fmt.Sprintf("run-%d", i)))
	}
	runs = append(runs, fixture("unmanaged", "foreign-run"))
	dyn := dynamicfake.NewSimpleDynamicClientWithCustomListKinds(runtime.NewScheme(), map[schema.GroupVersionResource]string{runResource: "JobRunList"}, runs...)
	stream := watch.NewRaceFreeFake()
	firstWatch := make(chan struct{})
	dyn.PrependWatchReactor("jobruns", func(_ ktesting.Action) (bool, watch.Interface, error) {
		select {
		case <-firstWatch:
			return false, nil, nil
		default:
			close(firstWatch)
			return true, stream, nil
		}
	})
	managedPod := &corev1.Pod{ObjectMeta: metav1.ObjectMeta{Namespace: namespace, Name: "task", UID: types.UID(uuid.NewString()), Labels: map[string]string{execution.LabelRunUID: string(runs[0].(*unstructured.Unstructured).GetUID())}}}
	kube := kubefake.NewSimpleClientset(managedPod, &corev1.Pod{ObjectMeta: metav1.ObjectMeta{Namespace: namespace, Name: "unlabelled", UID: types.UID(uuid.NewString())}})
	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()
	queue := workqueue.NewTypedRateLimitingQueue(workqueue.NewTypedItemExponentialFailureRateLimiter[observationKey](time.Second, time.Second))
	defer queue.ShutDown()
	for class, informer := range archiveInformers(namespace, kube, dyn) {
		if err := startObservation(informer, class, queue); err != nil {
			t.Fatal(err)
		}
		go informer.RunWithContext(ctx)
	}
	await := func(f func() bool) {
		t.Helper()
		if err := wait.PollUntilContextTimeout(ctx, 10*time.Millisecond, 8*time.Second, true, func(context.Context) (bool, error) { return f(), nil }); err != nil {
			t.Fatal(err)
		}
	}
	count := func(client interface{ Actions() []ktesting.Action }, resource, verb string) int {
		n := 0
		for _, a := range client.Actions() {
			if a.Matches(verb, resource) {
				if a.GetNamespace() != namespace {
					t.Fatalf("%s %s outside the mapped namespace: %q", verb, resource, a.GetNamespace())
				}
				n++
			}
		}
		return n
	}
	await(func() bool { return queue.Len() == history+1 && count(kube, "pods", "watch") == 1 })
	for range history + 1 {
		key, _ := queue.Get()
		if key.pod && (key.name != managedPod.Name || key.uid != managedPod.UID) {
			t.Fatalf("unmanaged pod entered the watcher queue: %+v", key)
		}
		queue.Done(key)
	}
	if n := count(dyn, "jobruns", "list"); n != 1 || count(kube, "pods", "list") != 1 {
		t.Fatalf("expected one initial list per collection: jobs=%d pods=%d", n, count(kube, "pods", "list"))
	}
	for _, a := range kube.Actions() {
		switch action := a.(type) {
		case ktesting.ListAction:
			if !action.GetListRestrictions().Labels.Matches(labels.Set(managedPod.Labels)) || action.GetListRestrictions().Labels.Empty() {
				t.Fatal("Pod list lost the managed-run label selector")
			}
		case ktesting.WatchAction:
			if !action.GetWatchRestrictions().Labels.Matches(labels.Set(managedPod.Labels)) || action.GetWatchRestrictions().Labels.Empty() {
				t.Fatal("Pod watch lost the managed-run label selector")
			}
		}
	}
	await(func() bool {
		select {
		case <-firstWatch:
			return true
		default:
			return false
		}
	})
	changed := runs[0].(*unstructured.Unstructured).DeepCopy()
	changed.SetResourceVersion("2")
	stream.Modify(changed)
	await(func() bool { return queue.Len() == 1 })
	key, _ := queue.Get()
	queue.Done(key)
	if key.uid != changed.GetUID() || count(dyn, "jobruns", "list") != 1 {
		t.Fatalf("a single update required a history rescan: %+v", key)
	}
	// Model a watch that lost its revision boundary while the client was away.
	// The replacement list contains one newer object, not 46 new observations.
	if _, err := dyn.Resource(runResource).Namespace(namespace).Update(ctx, changed, metav1.UpdateOptions{}); err != nil {
		t.Fatal(err)
	}
	offlineChange := runs[1].(*unstructured.Unstructured).DeepCopy()
	offlineChange.SetResourceVersion("3")
	if _, err := dyn.Resource(runResource).Namespace(namespace).Update(ctx, offlineChange, metav1.UpdateOptions{}); err != nil {
		t.Fatal(err)
	}
	stream.Error(&metav1.Status{Status: metav1.StatusFailure, Code: 410, Reason: metav1.StatusReasonExpired, Message: "test watch expired"})
	await(func() bool { return count(dyn, "jobruns", "list") >= 2 && queue.Len() > 0 })
	key, _ = queue.Get()
	queue.Done(key)
	if key.uid != offlineChange.GetUID() || queue.Len() != 0 {
		t.Fatalf("watch expiration did not recover only the missed change: %+v; pending %d", key, queue.Len())
	}
}

func TestArchiveObservationStopsWhenIdle(t *testing.T) {
	now := time.Now()
	o := Observer{Store: openTest(t, &now)}
	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()
	stopped := make(chan struct{})
	go func() {
		o.Run(ctx, nil, nil)
		close(stopped)
	}()
	select {
	case <-stopped:
		t.Fatal("idle observer returned before cancellation")
	case <-time.After(25 * time.Millisecond):
	}
	cancel()
	select {
	case <-stopped:
	case <-time.After(time.Second):
		t.Fatal("idle queue blocked observer shutdown")
	}
}
