package postgres

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/google/uuid"
	v1alpha1 "orbitjob/api/kubernetes/workloads/v1alpha1"
	checkrunquery "orbitjob/internal/admin/app/checkrun/query"
	"orbitjob/internal/core/app/projection"
	"orbitjob/internal/core/domain/check"
	"orbitjob/internal/core/domain/checkrun"
	"orbitjob/internal/core/domain/coordination"
	"orbitjob/internal/domain/queryfilter"
	"orbitjob/internal/domain/resource"
)

type CheckRunRepository struct {
	db *sql.DB
}

func NewCheckRunRepository(db *sql.DB) *CheckRunRepository {
	return &CheckRunRepository{db: db}
}

func (r *CheckRunRepository) Get(ctx context.Context, tenantID, resourceGroupID string, id int64) (checkrunquery.GetResult, error) {
	var snap checkrun.Snapshot
	var outputBytes, evalResultBytes []byte

	tx, err := WithTenant(ctx, r.db, tenantID)
	if err != nil {
		return checkrunquery.GetResult{}, fmt.Errorf("begin check_run get tx: %w", err)
	}
	defer func() { _ = tx.Rollback() }()

	err = tx.QueryRowContext(ctx, `
			SELECT id, run_id::text, tenant_id, check_id, status, severity, output, evaluation_result,
			       scheduled_at, started_at, finished_at, duration_ms, version, created_at
			FROM check_runs
			WHERE tenant_id = $1 AND id = $2
              AND ($3::text IS NULL OR EXISTS (
                SELECT 1 FROM checks c WHERE c.tenant_id = $1 AND c.id = check_runs.check_id AND c.resource_group_id = $3))
		`, tenantID, id, nullableGroup(resourceGroupID)).Scan(
		&snap.ID, &snap.RunID, &snap.TenantID, &snap.CheckID, &snap.Status, &snap.Severity,
		&outputBytes, &evalResultBytes, &snap.ScheduledAt, &snap.StartedAt, &snap.FinishedAt,
		&snap.DurationMs, &snap.Version, &snap.CreatedAt,
	)
	if err == sql.ErrNoRows {
		return checkrunquery.GetResult{}, &resource.NotFoundError{
			Resource: "check_run",
			ID:       id,
		}
	}
	if err != nil {
		return checkrunquery.GetResult{}, fmt.Errorf("get check_run: %w", err)
	}

	if outputBytes != nil {
		if err := json.Unmarshal(outputBytes, &snap.Output); err != nil {
			return checkrunquery.GetResult{}, fmt.Errorf("unmarshal output: %w", err)
		}
	}
	if evalResultBytes != nil {
		if err := json.Unmarshal(evalResultBytes, &snap.EvaluationResult); err != nil {
			return checkrunquery.GetResult{}, fmt.Errorf("unmarshal evaluation_result: %w", err)
		}
	}

	result := toGetResult(snap)
	result.ExecutionRunID, result.RecordedProbe, err = readCheckExecution(ctx, tx, snap)
	if err != nil {
		return checkrunquery.GetResult{}, err
	}
	_ = tx.Commit()
	return result, nil
}

func readCheckExecution(ctx context.Context, tx *sql.Tx, snap checkrun.Snapshot) (*int64, *checkrunquery.RecordedProbe, error) {
	if snap.ScheduledAt.IsZero() || (snap.Status != checkrun.StatusSuccess && snap.Status != checkrun.StatusFailed) {
		return nil, nil, nil
	}
	if _, err := uuid.Parse(snap.RunID); err != nil {
		return nil, nil, nil
	}
	source := check.CheckSourceUID(snap.CheckID)
	rows, err := tx.QueryContext(ctx, `
		SELECT r.id, r.occurrence_key, d.id, d.generation, d.normalized_spec::text
		FROM job_run_control_plane r
		JOIN job_definition_revisions d
		  ON d.tenant_id = r.tenant_id AND d.id = r.revision_id
		  AND d.source_uid = r.source_uid AND d.source_mode = 'check'
		WHERE r.tenant_id = $1 AND r.source_uid = $2 AND r.trigger = 'Check'
		  AND left(r.occurrence_key, 32) = $3 AND r.scheduled_for = $4
		  AND r.phase IN ('Succeeded', 'Failed', 'Canceled')
		  AND (CASE WHEN r.phase = 'Succeeded' THEN 'success' ELSE 'failed' END) = $5
		LIMIT 2
	`, snap.TenantID, source, strings.ReplaceAll(snap.RunID, "-", ""), snap.ScheduledAt, snap.Status)
	if err != nil {
		return nil, nil, fmt.Errorf("query check execution: %w", err)
	}
	defer func() { _ = rows.Close() }()

	var probe checkrunquery.RecordedProbe
	var runID int64
	var occurrence string
	var raw []byte
	if !rows.Next() {
		return nil, nil, rows.Err()
	}
	if err := rows.Scan(&runID, &occurrence, &probe.RevisionID, &probe.CheckVersion, &raw); err != nil {
		return nil, nil, fmt.Errorf("scan check execution: %w", err)
	}
	if rows.Next() {
		return nil, nil, nil
	}
	if err := rows.Err(); err != nil {
		return nil, nil, fmt.Errorf("read check execution: %w", err)
	}
	if occurrence != coordination.OccurrenceKey(source, probe.RevisionID, snap.ScheduledAt) ||
		checkrun.OccurrenceRunID(occurrence) != snap.RunID {
		return nil, nil, nil
	}
	var spec v1alpha1.ScheduledJobSpec
	if err := json.Unmarshal(raw, &spec); err != nil {
		return &runID, nil, nil
	}
	method, expected, ok := projection.RecordedHTTPProbe(spec)
	if !ok {
		return &runID, nil, nil
	}
	probe.Method, probe.ExpectedStatus, probe.TimeoutSeconds = method, expected, spec.TimeoutSeconds
	return &runID, &probe, nil
}

const checkRunListFilter = `FROM check_runs
	WHERE tenant_id = $1
	  AND ($2::bigint IS NULL OR check_id = $2)
	  AND ($3::text IS NULL OR status = $3)
	  AND ($4::text IS NULL OR EXISTS (
	    SELECT 1 FROM checks c WHERE c.tenant_id = $1 AND c.id = check_runs.check_id AND c.resource_group_id = $4))
	  AND (NULLIF($5, '')::timestamptz IS NULL OR created_at >= NULLIF($5, '')::timestamptz)
	  AND (NULLIF($6, '')::timestamptz IS NULL OR created_at < NULLIF($6, '')::timestamptz)`

func (r *CheckRunRepository) List(ctx context.Context, in checkrunquery.ListCheckRunsInput) ([]checkrunquery.ListItem, int, error) {
	limit := in.Limit
	if limit <= 0 {
		limit = 20
	}
	if limit > 100 {
		limit = 100
	}

	tx, err := WithTenant(ctx, r.db, in.TenantID)
	if err != nil {
		return nil, 0, fmt.Errorf("begin check_run list tx: %w", err)
	}
	defer func() { _ = tx.Rollback() }()

	filter := []any{in.TenantID, in.CheckID, in.Status, nullableGroup(in.ResourceGroupID), queryfilter.MicrosecondBound(in.CreatedFrom), queryfilter.MicrosecondBound(in.CreatedBefore)}
	var total int
	err = tx.QueryRowContext(ctx, `SELECT COUNT(*) `+checkRunListFilter, filter...).Scan(&total)
	if err != nil {
		return nil, 0, fmt.Errorf("count check_runs: %w", err)
	}

	rows, err := tx.QueryContext(ctx, `
		SELECT id, run_id::text, check_id, status, severity, duration_ms, created_at `+
		checkRunListFilter+` ORDER BY created_at DESC, id DESC LIMIT $7 OFFSET $8`, append(filter, limit, in.Offset)...)
	if err != nil {
		return nil, 0, fmt.Errorf("list check_runs: %w", err)
	}
	defer func() { _ = rows.Close() }()

	items := make([]checkrunquery.ListItem, 0)
	for rows.Next() {
		var item checkrunquery.ListItem
		var severity sql.NullString
		var durationMs sql.NullInt32
		err := rows.Scan(
			&item.ID, &item.RunID, &item.CheckID, &item.Status, &severity, &durationMs, &item.CreatedAt,
		)
		if err != nil {
			return nil, 0, fmt.Errorf("scan check_run: %w", err)
		}
		if severity.Valid {
			item.Severity = &severity.String
		}
		if durationMs.Valid {
			ms := int(durationMs.Int32)
			item.DurationMs = &ms
		}
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, fmt.Errorf("iterate check_runs: %w", err)
	}

	_ = tx.Commit()
	return items, total, nil
}

func toGetResult(snap checkrun.Snapshot) checkrunquery.GetResult {
	return checkrunquery.GetResult{
		ID:               snap.ID,
		RunID:            snap.RunID,
		TenantID:         snap.TenantID,
		CheckID:          snap.CheckID,
		Status:           snap.Status,
		Severity:         snap.Severity,
		Output:           snap.Output,
		EvaluationResult: snap.EvaluationResult,
		ScheduledAt:      snap.ScheduledAt,
		StartedAt:        snap.StartedAt,
		FinishedAt:       snap.FinishedAt,
		DurationMs:       snap.DurationMs,
		Version:          snap.Version,
		CreatedAt:        snap.CreatedAt,
	}
}
