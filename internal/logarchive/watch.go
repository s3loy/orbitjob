package logarchive

import (
	"context"
	"errors"
	"log/slog"
	"sync"
	"time"

	corev1 "k8s.io/api/core/v1"
	"k8s.io/apimachinery/pkg/api/meta"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/apimachinery/pkg/apis/meta/v1/unstructured"
	"k8s.io/apimachinery/pkg/runtime"
	"k8s.io/apimachinery/pkg/types"
	"k8s.io/apimachinery/pkg/watch"
	"k8s.io/client-go/dynamic"
	"k8s.io/client-go/kubernetes"
	"k8s.io/client-go/tools/cache"
	"k8s.io/client-go/util/workqueue"
	api "orbitjob/api/kubernetes/workloads/v1alpha1"
	"orbitjob/internal/core/app/execution"
)

const (
	observationInterval = 2 * time.Second
	activeRunRefresh    = 5 * time.Second
	diagnosticGrace     = time.Minute
)

type observedCollection struct {
	namespace string
	pod       bool
}

type observationKey struct {
	observedCollection
	name string
	uid  types.UID
}

// Run tracks the namespace-scoped objects that carry new evidence. The watch
// clients do not have a request-wide deadline that would interrupt healthy
// streams; ordinary owner GETs and initial LISTs still have finite deadlines.
func (o *Observer) Run(ctx context.Context, watchKube kubernetes.Interface, watchDynamic dynamic.Interface) {
	ctx, cancel := context.WithCancel(ctx)
	queue := workqueue.NewTypedRateLimitingQueue(workqueue.NewTypedItemExponentialFailureRateLimiter[observationKey](observationInterval, 30*time.Second))
	var workers sync.WaitGroup
	defer func() {
		cancel()
		queue.ShutDown()
		workers.Wait()
	}()
	stores := make(map[observedCollection]cache.Store, len(o.Namespaces)*2)
	tenants := make(map[string]struct{}, len(o.Namespaces))
	for namespace, tenant := range o.Namespaces {
		tenants[tenant] = struct{}{}
		for collection, informer := range archiveInformers(namespace, watchKube, watchDynamic) {
			if err := startObservation(informer, collection, queue); err != nil {
				observationFailure(ctx, "execution archive watch setup", err)
				return
			}
			stores[collection] = informer.GetStore()
			workers.Go(func() { informer.RunWithContext(ctx) })
		}
	}
	workers.Go(func() { o.maintain(ctx, tenants) })
	workers.Go(func() {
		<-ctx.Done()
		queue.ShutDown()
	})
	for ctx.Err() == nil {
		key, shutdown := queue.Get()
		if shutdown {
			return
		}
		pass, finish := context.WithTimeout(ctx, 15*time.Second)
		after, err := o.observeChange(pass, stores[key.observedCollection], key)
		finish()
		switch {
		case err != nil && !settledObservation(err):
			slog.DebugContext(ctx, "archive resource observation pending", "error", err)
			queue.AddRateLimited(key)
		default:
			queue.Forget(key)
			if after != 0 {
				queue.AddAfter(key, after)
			}
		}
		queue.Done(key)
	}
}

func settledObservation(err error) bool {
	return errors.Is(err, ErrSealed) || errors.Is(err, ErrMissing) || errors.Is(err, ErrQuarantined) || errors.Is(err, ErrInvalidSource)
}

func archiveInformers(namespace string, kube kubernetes.Interface, dyn dynamic.Interface) map[observedCollection]cache.SharedIndexInformer {
	runs := dyn.Resource(runResource).Namespace(namespace)
	pods := kube.CoreV1().Pods(namespace)
	return map[observedCollection]cache.SharedIndexInformer{
		{namespace: namespace}: cache.NewSharedIndexInformer(cache.ToListWatcherWithWatchListSemantics(&cache.ListWatch{
			ListWithContextFunc: func(ctx context.Context, options metav1.ListOptions) (runtime.Object, error) {
				ctx, cancel := context.WithTimeout(ctx, 10*time.Second)
				defer cancel()
				return runs.List(ctx, options)
			},
			WatchFuncWithContext: runs.Watch,
		}, dyn), &unstructured.Unstructured{}, 0, nil),
		{namespace: namespace, pod: true}: cache.NewSharedIndexInformer(cache.ToListWatcherWithWatchListSemantics(&cache.ListWatch{
			ListWithContextFunc: func(ctx context.Context, options metav1.ListOptions) (runtime.Object, error) {
				ctx, cancel := context.WithTimeout(ctx, 10*time.Second)
				defer cancel()
				options.LabelSelector = execution.LabelRunUID
				return pods.List(ctx, options)
			},
			WatchFuncWithContext: func(ctx context.Context, options metav1.ListOptions) (watch.Interface, error) {
				options.LabelSelector = execution.LabelRunUID
				return pods.Watch(ctx, options)
			},
		}, kube), &corev1.Pod{}, 0, nil),
	}
}

func startObservation(informer cache.SharedIndexInformer, collection observedCollection, queue workqueue.TypedRateLimitingInterface[observationKey]) error {
	if err := informer.SetTransform(func(obj any) (any, error) {
		if m, err := meta.Accessor(obj); err == nil {
			m.SetManagedFields(nil)
		}
		return obj, nil
	}); err != nil {
		return err
	}
	if err := informer.SetWatchErrorHandlerWithContext(func(ctx context.Context, _ *cache.Reflector, err error) {
		observationFailure(ctx, "execution archive resource watch", err)
	}); err != nil {
		return err
	}
	enqueue := func(obj any) {
		if m, err := meta.Accessor(obj); err == nil && m.GetNamespace() == collection.namespace && m.GetUID() != "" {
			queue.Add(observationKey{observedCollection: collection, name: m.GetName(), uid: m.GetUID()})
		}
	}
	_, err := informer.AddEventHandler(cache.ResourceEventHandlerFuncs{
		AddFunc: enqueue,
		UpdateFunc: func(old, obj any) {
			before, beforeErr := meta.Accessor(old)
			after, afterErr := meta.Accessor(obj)
			if beforeErr == nil && afterErr == nil && (before.GetUID() != after.GetUID() || before.GetResourceVersion() != after.GetResourceVersion()) {
				enqueue(obj)
			}
		},
	})
	return err
}

func (o *Observer) observeChange(ctx context.Context, store cache.Store, key observationKey) (time.Duration, error) {
	obj, exists, err := store.GetByKey(key.namespace + "/" + key.name)
	if err != nil || !exists {
		return 0, err
	}
	m, err := meta.Accessor(obj)
	if err != nil || m.GetUID() != key.uid {
		return 0, err
	}
	if key.pod {
		id, err := o.observePod(ctx, obj.(*corev1.Pod))
		if err != nil {
			return 0, err
		}
		// Independent Kubernetes diagnostic events need not update the Pod. A
		// short drain window after seal captures those events without polling
		// every retained Pod for the full history window.
		seal := o.Store.archiveSeal(id)
		if seal.IsZero() || o.Store.limits.Now().Sub(seal) < diagnosticGrace {
			return observationInterval, nil
		}
		return 0, nil
	}
	var run api.JobRun
	if err := runtime.DefaultUnstructuredConverter.FromUnstructured(obj.(*unstructured.Unstructured).Object, &run); err != nil {
		return 0, err
	}
	id, err := o.register(ctx, &run)
	if err != nil {
		return 0, err
	}
	// The authoritative DB phase can change before the next CR update, and
	// sealing also depends on a quiet interval. Only open archives need a
	// scheduled recheck when Kubernetes has not changed.
	if o.Store.archiveSeal(id).IsZero() {
		return activeRunRefresh, nil
	}
	return 0, nil
}

func (s *Store) archiveSeal(id Identity) time.Time {
	s.mu.Lock()
	defer s.mu.Unlock()
	if m := s.items[id.Key()]; m != nil && m.Identity.RunUID == id.RunUID && m.SealedAt != nil {
		return *m.SealedAt
	}
	return time.Time{}
}

func (o *Observer) maintain(ctx context.Context, tenants map[string]struct{}) {
	ticker := time.NewTicker(observationInterval)
	defer ticker.Stop()
	var nextReap time.Time
	for {
		pass, finish := context.WithTimeout(ctx, 30*time.Second)
		reap := !time.Now().Before(nextReap)
		var failures []error
		if reap {
			nextReap = time.Now().Add(time.Minute)
			_, err := o.Store.Sweep()
			failures = append(failures, err)
		}
		failures = append(failures, o.flushDirectory(pass))
		for tenant := range tenants {
			failures = append(failures, o.maintainDirectory(pass, tenant))
			if reap {
				failures = append(failures, o.Repository.Reap(pass, tenant))
			}
		}
		if reap {
			failures = append(failures, o.Store.Reap())
		}
		if err := errors.Join(failures...); err != nil {
			observationFailure(ctx, "execution archive maintenance", err)
		}
		finish()
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

func observationFailure(ctx context.Context, message string, err error) {
	if ctx.Err() == nil {
		observationErrors.Inc()
		slog.WarnContext(ctx, message, "error", err)
	}
}
