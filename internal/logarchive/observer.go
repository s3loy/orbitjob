package logarchive

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"strconv"
	"time"

	apierrors "k8s.io/apimachinery/pkg/api/errors"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/apimachinery/pkg/runtime"
	"k8s.io/apimachinery/pkg/runtime/schema"
	"k8s.io/client-go/dynamic"
	"k8s.io/client-go/kubernetes"
	api "orbitjob/api/kubernetes/workloads/v1alpha1"
	"orbitjob/internal/core/app/execution"
)

var runResource = schema.GroupVersionResource{Group: "workloads.orbitjob.io", Version: "v1alpha1", Resource: "jobruns"}

type Observer struct {
	Store      *Store
	Repository Repository
	Kube       kubernetes.Interface
	Dynamic    dynamic.Interface
	Namespaces map[string]string
}

func (o *Observer) register(ctx context.Context, run *api.JobRun) (Identity, error) {
	tenant := o.Namespaces[run.Namespace]
	if tenant == "" {
		return Identity{}, fmt.Errorf("unmapped archive namespace")
	}
	id := Identity{TenantID: tenant, SourceUID: run.Spec.ScheduledJobRef.UID, SourceName: run.Spec.ScheduledJobRef.Name, OccurrenceKey: run.Spec.OccurrenceKey, Namespace: run.Namespace, RevisionID: run.Spec.DefinitionRevision, RunName: run.Name, RunUID: string(run.UID), CreatedAt: run.CreationTimestamp.Time}
	id, phase, finished, err := o.Repository.Discover(ctx, id)
	if err != nil {
		return id, err
	}
	if finished != nil && o.Store.limits.Now().Sub(*finished) > Retention {
		if _, e := o.Store.Snapshot(id); e == ErrMissing {
			return id, ErrMissing
		}
	}
	if err = o.Store.Register(id); err != nil {
		if errors.Is(err, ErrCapacity) {
			m := Manifest{Identity: id, State: "capacity", CompletedAt: finished}
			if finished != nil {
				until := o.Store.limits.Now().Add(Retention)
				m.ProtectedUntil = &until
			}
			if syncErr := o.Repository.Sync(ctx, m); syncErr != nil {
				return id, syncErr
			}
		}
		return id, err
	}
	records := runEvents(id, run, phase)
	if phase == "Failed" && finished != nil && o.Kube != nil {
		key := eventID(id.RunUID, "final-job-failure")
		if o.Store.wantsFinalJobEvent(id, key) {
			readCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
			row, err := o.readFinalJobEvent(readCtx, id, key)
			cancel()
			if err != nil {
				observationFailure(ctx, "archive final Job observation", err)
			}
			if row != nil {
				records = append(records, *row)
			}
		}
	}
	// ErrCapacity from Append means the omission was recorded in the control block.
	if err = o.Store.Append(id, records); err != nil && !errors.Is(err, ErrSealed) && (finished == nil || !errors.Is(err, ErrCapacity)) {
		return id, err
	}
	if finished != nil {
		if err = o.Store.Complete(id, phase, *finished); err != nil {
			return id, err
		}
	}
	return id, o.Store.sealWhenQuiet(id)
}

// ResolvePod verifies the complete live owner chain before persisting a source.
func (o *Observer) ResolvePod(ctx context.Context, namespace, podName, podUID string, restart int32) (Identity, Source, error) {
	return o.resolvePod(ctx, namespace, podName, podUID, restart, true)
}

func (o *Observer) resolvePod(ctx context.Context, namespace, podName, podUID string, restart int32, events bool) (Identity, Source, error) {
	if o.Namespaces[namespace] == "" {
		return Identity{}, Source{}, fmt.Errorf("%w: unmapped collector namespace", ErrInvalidSource)
	}
	pod, err := o.Kube.CoreV1().Pods(namespace).Get(ctx, podName, metav1.GetOptions{})
	if err != nil {
		if apierrors.IsNotFound(err) {
			return Identity{}, Source{}, fmt.Errorf("%w: source Pod no longer retained", ErrInvalidSource)
		}
		return Identity{}, Source{}, err
	}
	if string(pod.UID) != podUID {
		return Identity{}, Source{}, fmt.Errorf("%w: collector Pod UID mismatch", ErrInvalidSource)
	}
	owner := metav1.GetControllerOf(pod)
	if owner == nil || owner.APIVersion != "batch/v1" || owner.Kind != "Job" {
		return Identity{}, Source{}, fmt.Errorf("%w: Pod has no execution Job owner", ErrInvalidSource)
	}
	job, err := o.Kube.BatchV1().Jobs(namespace).Get(ctx, owner.Name, metav1.GetOptions{})
	if err != nil {
		if apierrors.IsNotFound(err) {
			return Identity{}, Source{}, fmt.Errorf("%w: source Job no longer retained", ErrInvalidSource)
		}
		return Identity{}, Source{}, err
	}
	if job.UID != owner.UID {
		return Identity{}, Source{}, fmt.Errorf("%w: collector Job UID mismatch", ErrInvalidSource)
	}
	identity, err := execution.IdentityFromJob(job)
	if err != nil {
		return Identity{}, Source{}, fmt.Errorf("%w: source is not a valid managed execution", ErrInvalidSource)
	}
	for _, key := range []string{execution.LabelRunName, execution.LabelRunUID, execution.LabelRevisionID, execution.LabelAttempt} {
		if pod.Labels[key] != job.Labels[key] {
			return Identity{}, Source{}, fmt.Errorf("%w: collector Pod execution label mismatch", ErrInvalidSource)
		}
	}
	ref := metav1.GetControllerOf(job)
	if ref == nil || ref.Kind != "JobRun" || ref.APIVersion != api.GroupVersion.String() || ref.Name != identity.RunName || string(ref.UID) != identity.RunUID {
		return Identity{}, Source{}, fmt.Errorf("%w: collector JobRun owner mismatch", ErrInvalidSource)
	}
	raw, err := o.Dynamic.Resource(runResource).Namespace(namespace).Get(ctx, identity.RunName, metav1.GetOptions{})
	if err != nil {
		if apierrors.IsNotFound(err) {
			return Identity{}, Source{}, fmt.Errorf("%w: source JobRun no longer retained", ErrInvalidSource)
		}
		return Identity{}, Source{}, err
	}
	var run api.JobRun
	if err = runtime.DefaultUnstructuredConverter.FromUnstructured(raw.Object, &run); err != nil {
		return Identity{}, Source{}, err
	}
	if string(run.UID) != identity.RunUID {
		return Identity{}, Source{}, fmt.Errorf("%w: collector JobRun UID mismatch", ErrInvalidSource)
	}
	if identity.RevisionID != strconv.FormatInt(run.Spec.DefinitionRevision, 10) {
		return Identity{}, Source{}, fmt.Errorf("%w: Job revision differs from pinned JobRun", ErrInvalidSource)
	}
	if len(pod.Spec.Containers) != 1 || pod.Spec.Containers[0].Name != "task" {
		return Identity{}, Source{}, fmt.Errorf("%w: unexpected execution container", ErrInvalidSource)
	}
	source := Source{Namespace: namespace, PodName: podName, PodUID: podUID, JobUID: string(job.UID), Attempt: identity.Attempt, Container: "task", Restart: restart}
	var id Identity
	var finished *time.Time
	if events {
		id, err = o.register(ctx, &run)
	} else {
		// Batch verification may register metadata, but never appends evidence
		// before all sources have been resolved. The observer records events.
		id = Identity{TenantID: o.Namespaces[namespace], SourceUID: run.Spec.ScheduledJobRef.UID, SourceName: run.Spec.ScheduledJobRef.Name, OccurrenceKey: run.Spec.OccurrenceKey, Namespace: namespace, RevisionID: run.Spec.DefinitionRevision, RunName: run.Name, RunUID: string(run.UID), CreatedAt: run.CreationTimestamp.Time}
		id, _, finished, err = o.Repository.Discover(ctx, id)
		if err == nil && finished != nil && o.Store.limits.Now().Sub(*finished) > Retention {
			if _, snapshotErr := o.Store.Snapshot(id); errors.Is(snapshotErr, ErrMissing) {
				err = ErrSealed
			}
		}
	}
	if err != nil {
		return id, Source{}, err
	}
	if err = o.Repository.VerifyAttempt(ctx, id, source); err != nil {
		return id, Source{}, err
	}
	if !events {
		if err = o.Store.Register(id); err != nil {
			if errors.Is(err, ErrCapacity) {
				m := Manifest{Identity: id, State: "capacity", CompletedAt: finished}
				if finished != nil {
					until := o.Store.limits.Now().Add(Retention)
					m.ProtectedUntil = &until
				}
				if syncErr := o.Repository.Sync(ctx, m); syncErr != nil {
					return id, Source{}, syncErr
				}
			}
			return id, Source{}, err
		}
	}
	return id, source, o.Store.Bind(id, source)
}

func eventID(parts ...string) string {
	h := sha256.New()
	for _, p := range parts {
		_, _ = h.Write([]byte(p))
		_, _ = h.Write([]byte{0})
	}
	return hex.EncodeToString(h.Sum(nil))
}
