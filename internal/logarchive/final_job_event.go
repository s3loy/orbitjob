package logarchive

import (
	"context"
	"database/sql"
	"errors"
	"strconv"
	"strings"

	batchv1 "k8s.io/api/batch/v1"
	corev1 "k8s.io/api/core/v1"
	apierrors "k8s.io/apimachinery/pkg/api/errors"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"

	api "orbitjob/api/kubernetes/workloads/v1alpha1"
	"orbitjob/internal/core/app/execution"
)

func (s *Store) wantsFinalJobEvent(id Identity, key string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	m := s.items[id.Key()]
	if m == nil || m.Identity.RunUID != id.RunUID || m.SealedAt != nil || m.State == "deleted" || m.State == "expired" {
		return false
	}
	for _, row := range m.Events {
		if row.ID == key {
			return false
		}
	}
	return true
}

// Read only the failed Run's last Attempt. Its persisted binding determines
// the Job to inspect even when the JobRun object's status update arrives late.
func (o *Observer) readFinalJobEvent(ctx context.Context, id Identity, key string) (*Record, error) {
	tx, err := tenantTx(ctx, o.Repository.DB, id.TenantID)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()
	var name, uid string
	var attempt int
	err = tx.QueryRowContext(ctx, `SELECT a.kubernetes_job_name,a.kubernetes_job_uid,a.attempt_number
 FROM job_run_control_plane r JOIN job_run_attempts_control_plane a
 ON a.tenant_id=r.tenant_id AND a.run_id=r.id AND a.attempt_number=r.attempt
 WHERE r.tenant_id=$1 AND r.id=$2 AND r.revision_id=$3 AND r.source_uid=$4 AND r.occurrence_key=$5
 AND r.phase='Failed' AND a.phase='Failed' AND a.owner_run_uid=$6 AND a.kubernetes_job_uid IS NOT NULL`,
		id.TenantID, id.RunID, id.RevisionID, id.SourceUID, id.OccurrenceKey, id.RunUID).Scan(&name, &uid, &attempt)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if err = tx.Commit(); err != nil {
		return nil, err
	}
	if name == "" || uid == "" {
		return nil, nil
	}
	job, err := o.Kube.BatchV1().Jobs(id.Namespace).Get(ctx, name, metav1.GetOptions{})
	if apierrors.IsNotFound(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	owner := metav1.GetControllerOf(job)
	identity, err := execution.IdentityFromJob(job)
	if err != nil || string(job.UID) != uid || owner == nil || owner.APIVersion != api.GroupVersion.String() ||
		owner.Kind != "JobRun" || owner.Name != id.RunName || string(owner.UID) != id.RunUID ||
		identity.RunName != id.RunName || identity.RunUID != id.RunUID ||
		identity.RevisionID != strconv.FormatInt(id.RevisionID, 10) || identity.Attempt != attempt {
		return nil, nil
	}
	for _, condition := range job.Status.Conditions {
		if condition.Type == batchv1.JobFailed && condition.Status == corev1.ConditionTrue {
			text := "Kubernetes Job failed"
			if reason := strings.TrimSpace(condition.Reason); reason != "" && len(reason) <= 128 {
				text += ": " + reason
			}
			return &Record{ID: key, Kind: "event", Stage: "completed", Attempt: attempt, Time: condition.LastTransitionTime.Time, Text: text}, nil
		}
	}
	return nil, nil
}
