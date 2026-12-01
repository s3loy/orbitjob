package postgres

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"github.com/google/uuid"
	jobcommand "orbitjob/internal/admin/app/job/command"
	runquery "orbitjob/internal/admin/app/run/query"
	"orbitjob/internal/core/domain/check"
	"orbitjob/internal/core/domain/checkrun"
	"orbitjob/internal/core/domain/jobrun"
	"orbitjob/internal/domain/resource"
	"orbitjob/internal/platform/scan"
)

// RunRepository reads the run ledger: job_run_control_plane and its attempt
// trail in job_run_attempts_control_plane.
//
// It is read-only by construction. The operator owns the ledger write, and
// orbitjob_admin holds SELECT and nothing else on the three control-plane
// tables, so a compromised API server cannot forge a run or an attempt. The
// missing INSERT grant is the design, not an omission to repair.
type RunRepository struct {
	db *sql.DB
}

// NewRunRepository creates a RunRepository.
func NewRunRepository(db *sql.DB) *RunRepository {
	return &RunRepository{db: db}
}

// HasJobTrigger confirms a retained manual trigger by its original immutable
// revision and actor. Retired revisions remain valid for this read.
func (r *RunRepository) HasJobTrigger(ctx context.Context, evidence jobcommand.JobTriggerEvidence) (bool, error) {
	tx, err := WithTenant(ctx, r.db, evidence.TenantID)
	if err != nil {
		return false, fmt.Errorf("begin trigger lookup: %w", err)
	}
	defer func() { _ = tx.Rollback() }()
	var found bool
	if err := tx.QueryRowContext(ctx, `
		SELECT EXISTS (
		  SELECT 1 FROM job_run_control_plane r
		  JOIN job_definition_revisions d
		    ON d.id = r.revision_id AND d.tenant_id = r.tenant_id AND d.source_uid = r.source_uid
		  WHERE r.tenant_id = $1 AND r.revision_id = $2 AND r.source_uid = $3
		    AND r.occurrence_key = $4 AND r.actor = $5 AND r.trigger = 'Manual'
		    AND d.source_mode = 'kubernetes'
		)
	`, evidence.TenantID, evidence.RevisionID, evidence.SourceUID, evidence.OccurrenceKey, evidence.ActorID).Scan(&found); err != nil {
		return false, fmt.Errorf("look up retained trigger: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return false, fmt.Errorf("commit trigger lookup: %w", err)
	}
	return found, nil
}

// runColumns is the run-level projection, aliased so it is unambiguous inside
// the join used by Get. occurrence_key is CHAR(64); rtrim removes the padding a
// shorter key would carry, so the caller sees the key that was written.
const runColumns = `
	r.id, r.tenant_id, r.source_uid, r.revision_id, rtrim(r.occurrence_key),
	r.trigger, r.actor, r.phase, r.attempt, r.max_attempts, r.scheduled_for, r.created_at, r.updated_at`

// List returns one page of runs for a tenant, newest first.
//
// It is a single round trip. The run list is the product's main query, so the
// attempt trail is deliberately not fetched here: doing it per row would make
// the main query N+1. Callers that need the trail read one run with Get.
func (r *RunRepository) List(ctx context.Context, in runquery.ListInput) ([]runquery.ListItem, error) {
	tx, err := WithTenant(ctx, r.db, in.TenantID)
	if err != nil {
		return nil, fmt.Errorf("begin run list tx: %w", err)
	}
	defer func() { _ = tx.Rollback() }()

	rows, err := tx.QueryContext(ctx, `
		SELECT `+runColumns+`, d.source_name, d.source_namespace, d.source_mode
		FROM job_run_control_plane r
		LEFT JOIN job_definition_revisions d
		 ON d.id=r.revision_id AND d.tenant_id=r.tenant_id AND d.source_uid=r.source_uid
 `+runFilterSQL+`
		ORDER BY r.created_at DESC, r.id DESC
		LIMIT $8 OFFSET $9
	`, append(runFilterArgs(in), in.Limit, in.Offset)...)
	if err != nil {
		return nil, fmt.Errorf("list runs: %w", err)
	}
	defer func() { _ = rows.Close() }()

	out := make([]runquery.ListItem, 0)
	for rows.Next() {
		var item runquery.ListItem
		if err := rows.Scan(
			&item.ID,
			&item.TenantID,
			&item.SourceUID,
			&item.RevisionID,
			&item.OccurrenceKey,
			&item.Trigger,
			&item.Actor,
			&item.Phase,
			&item.Attempt,
			&item.MaxAttempts,
			&item.ScheduledFor,
			&item.CreatedAt,
			&item.UpdatedAt,
			&item.SourceName,
			&item.SourceNamespace,
			&item.SourceKind,
		); err != nil {
			return nil, fmt.Errorf("scan run row: %w", err)
		}
		out = append(out, item)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate run rows: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return nil, fmt.Errorf("commit run list tx: %w", err)
	}
	return out, nil
}

// getRunSQL joins a run to its attempts in one round trip. A run with no attempt
// yet still returns one row, with the attempt columns NULL, so "has not started"
// and "does not exist" stay distinguishable without a second query.
const getRunSQL = `
	SELECT ` + runColumns + `,
	       w.id, w.revision_id,
	       a.id, a.run_id, a.attempt_number, a.phase, a.kubernetes_job_name,
	       a.kubernetes_job_uid, a.observed_resource_version,
	       a.started_at, a.completed_at, a.created_at,
	       a.owner_run_uid, a.execution_unknown_since, a.execution_unknown_reason,
	       a.termination_evidence
	FROM job_run_control_plane r
	LEFT JOIN (
	  workflow_run_control_plane w
	  JOIN job_definition_revisions d
	    ON d.id = w.revision_id AND d.tenant_id = w.tenant_id
	   AND d.source_uid = w.source_uid AND d.source_mode = 'workflow'
	) ON w.id = r.workflow_run_id AND w.tenant_id = r.tenant_id AND r.trigger = 'Workflow'
	LEFT JOIN job_run_attempts_control_plane a
	  ON a.tenant_id = r.tenant_id AND a.run_id = r.id
	WHERE r.tenant_id = $1 AND r.id = $2
	ORDER BY a.attempt_number`

// Get returns one run with its attempt trail, or NotFoundError when the run is
// not in the caller's tenant.
func (r *RunRepository) Get(ctx context.Context, in runquery.GetInput) (runquery.GetItem, error) {
	tx, err := WithTenant(ctx, r.db, in.TenantID)
	if err != nil {
		return runquery.GetItem{}, fmt.Errorf("begin run get tx: %w", err)
	}
	defer func() { _ = tx.Rollback() }()

	rows, err := tx.QueryContext(ctx, getRunSQL, in.TenantID, in.ID)
	if err != nil {
		return runquery.GetItem{}, fmt.Errorf("get run: %w", err)
	}
	defer func() { _ = rows.Close() }()

	out := runquery.GetItem{Attempts: []runquery.AttemptItem{}}
	found := false
	for rows.Next() {
		var (
			workflowRunID      sql.NullInt64
			workflowRevisionID sql.NullInt64
			attemptID          sql.NullInt64
			attemptRunID       sql.NullInt64
			attemptNo          sql.NullInt64
			attemptPhase       sql.NullString
			jobName            sql.NullString
			jobUID             sql.NullString
			observedRV         sql.NullString
			startedAt          sql.NullTime
			completedAt        sql.NullTime
			attemptAt          sql.NullTime
			ownerRunUID        sql.NullString
			unknownSince       sql.NullTime
			unknownReason      sql.NullString
			termination        []byte
		)
		if err := rows.Scan(
			&out.ID,
			&out.TenantID,
			&out.SourceUID,
			&out.RevisionID,
			&out.OccurrenceKey,
			&out.Trigger,
			&out.Actor,
			&out.Phase,
			&out.Attempt,
			&out.MaxAttempts,
			&out.ScheduledFor,
			&out.CreatedAt,
			&out.UpdatedAt,
			&workflowRunID,
			&workflowRevisionID,
			&attemptID,
			&attemptRunID,
			&attemptNo,
			&attemptPhase,
			&jobName,
			&jobUID,
			&observedRV,
			&startedAt,
			&completedAt,
			&attemptAt,
			&ownerRunUID,
			&unknownSince,
			&unknownReason,
			&termination,
		); err != nil {
			return runquery.GetItem{}, fmt.Errorf("scan run detail row: %w", err)
		}
		found = true
		if out.ParentWorkflow == nil && workflowRunID.Valid && workflowRevisionID.Valid {
			out.ParentWorkflow = &runquery.WorkflowRunReference{RunID: workflowRunID.Int64, RevisionID: workflowRevisionID.Int64}
		}

		if !attemptID.Valid {
			continue
		}
		out.Attempts = append(out.Attempts, runquery.AttemptItem{
			ID:                      attemptID.Int64,
			RunID:                   attemptRunID.Int64,
			AttemptNumber:           int(attemptNo.Int64),
			Phase:                   attemptPhase.String,
			KubernetesJobName:       jobName.String,
			KubernetesJobUID:        scan.NullStringPtr(jobUID),
			ObservedResourceVersion: scan.NullStringPtr(observedRV),
			WorkerNodes:             jobrun.RecordedWorkerNodes(termination, jobUID.String),
			StartedAt:               scan.NullTimePtr(startedAt),
			CompletedAt:             scan.NullTimePtr(completedAt),
			CreatedAt:               attemptAt.Time,
			OwnerRunUID:             scan.NullStringPtr(ownerRunUID),
			ExecutionUnknownSince:   scan.NullTimePtr(unknownSince),
			ExecutionUnknownReason:  scan.NullStringPtr(unknownReason),
		})
	}
	if err := rows.Err(); err != nil {
		return runquery.GetItem{}, fmt.Errorf("iterate run detail rows: %w", err)
	}
	if !found {
		return runquery.GetItem{}, &resource.NotFoundError{Resource: "run", ID: in.ID}
	}
	if out.Trigger == string(jobrun.Check) && (out.Phase == string(jobrun.Succeeded) || out.Phase == string(jobrun.Failed)) {
		checkID, ok := check.CheckIDFromSourceUID(out.SourceUID)
		resultKey, parseErr := uuid.Parse(checkrun.OccurrenceRunID(out.OccurrenceKey))
		if ok && parseErr == nil {
			var result runquery.CheckResultReference
			err := tx.QueryRowContext(ctx, `
				SELECT r.id, COALESCE(c.resource_group_id::text, '')
				FROM check_runs r
				JOIN checks c ON c.tenant_id = r.tenant_id AND c.id = r.check_id
				WHERE r.tenant_id = $1 AND r.check_id = $2 AND r.run_id = $3
				  AND r.status IN ('success', 'failed')`,
				in.TenantID, checkID, resultKey,
			).Scan(&result.ID, &result.ResourceGroupID)
			if err == nil {
				out.CheckResult = &result
			} else if !errors.Is(err, sql.ErrNoRows) {
				return runquery.GetItem{}, fmt.Errorf("get recorded Check result: %w", err)
			}
		}
	}
	if err := tx.Commit(); err != nil {
		return runquery.GetItem{}, fmt.Errorf("commit run get tx: %w", err)
	}
	return out, nil
}

// ListAttempts returns the attempt trail for one run in attempt order. The join
// through the run is how the run id is scoped to the tenant: an attempt carries
// its own tenant_id, but the run is what the caller asked for.
func (r *RunRepository) ListAttempts(ctx context.Context, in runquery.GetInput) ([]runquery.AttemptItem, error) {
	tx, err := WithTenant(ctx, r.db, in.TenantID)
	if err != nil {
		return nil, fmt.Errorf("begin attempt list tx: %w", err)
	}
	defer func() { _ = tx.Rollback() }()

	rows, err := tx.QueryContext(ctx, `
		SELECT a.id, a.run_id, a.attempt_number, a.phase, a.kubernetes_job_name,
		       a.kubernetes_job_uid, a.observed_resource_version,
		       a.started_at, a.completed_at, a.created_at,
		       a.owner_run_uid, a.execution_unknown_since, a.execution_unknown_reason,
		       a.termination_evidence
		FROM job_run_attempts_control_plane a
		JOIN job_run_control_plane r
		  ON r.tenant_id = a.tenant_id AND r.id = a.run_id
		WHERE r.tenant_id = $1 AND r.id = $2
		ORDER BY a.attempt_number
	`, in.TenantID, in.ID)
	if err != nil {
		return nil, fmt.Errorf("list attempts: %w", err)
	}
	defer func() { _ = rows.Close() }()

	out := []runquery.AttemptItem{}
	for rows.Next() {
		var (
			item          runquery.AttemptItem
			jobUID        sql.NullString
			observedRV    sql.NullString
			startedAt     sql.NullTime
			completedAt   sql.NullTime
			ownerRunUID   sql.NullString
			unknownSince  sql.NullTime
			unknownReason sql.NullString
			termination   []byte
		)
		if err := rows.Scan(
			&item.ID,
			&item.RunID,
			&item.AttemptNumber,
			&item.Phase,
			&item.KubernetesJobName,
			&jobUID,
			&observedRV,
			&startedAt,
			&completedAt,
			&item.CreatedAt,
			&ownerRunUID,
			&unknownSince,
			&unknownReason,
			&termination,
		); err != nil {
			return nil, fmt.Errorf("scan attempt row: %w", err)
		}
		item.KubernetesJobUID = scan.NullStringPtr(jobUID)
		item.ObservedResourceVersion = scan.NullStringPtr(observedRV)
		item.WorkerNodes = jobrun.RecordedWorkerNodes(termination, jobUID.String)
		item.StartedAt = scan.NullTimePtr(startedAt)
		item.CompletedAt = scan.NullTimePtr(completedAt)
		item.OwnerRunUID = scan.NullStringPtr(ownerRunUID)
		item.ExecutionUnknownSince = scan.NullTimePtr(unknownSince)
		item.ExecutionUnknownReason = scan.NullStringPtr(unknownReason)
		out = append(out, item)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate attempt rows: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return nil, fmt.Errorf("commit attempt list tx: %w", err)
	}
	return out, nil
}
