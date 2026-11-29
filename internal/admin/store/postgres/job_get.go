package postgres

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"

	v1alpha1 "orbitjob/api/kubernetes/workloads/v1alpha1"
	query "orbitjob/internal/admin/app/job/query"
	"orbitjob/internal/domain/resource"
)

// Get reads a ScheduledJob definition from its projected revision.
//
// A job is a ScheduledJob Custom Resource; the API serves the revision the
// operator projected from it. Active lookup is the default. Run evidence can
// read an exact retained revision when it also provides the recorded source.
func (r *JobRepository) Get(ctx context.Context, in query.GetInput) (query.GetItem, error) {
	tx, err := WithTenant(ctx, r.db, in.TenantID)
	if err != nil {
		return query.GetItem{}, fmt.Errorf("begin job get tx: %w", err)
	}
	defer func() { _ = tx.Rollback() }()

	const definitionSQL = `
		SELECT id, tenant_id, source_mode, source_uid, source_namespace, source_name,
		       generation, rtrim(spec_hash), normalized_spec::text, actor, created_at
		FROM job_definition_revisions
		WHERE tenant_id = $1 AND id = $2 AND source_mode = 'kubernetes'
	`
	var row *sql.Row
	if in.RecordedSourceUID == "" {
		row = tx.QueryRowContext(ctx, definitionSQL+" AND is_active", in.TenantID, in.ID)
	} else {
		row = tx.QueryRowContext(ctx, definitionSQL+" AND source_uid = $3", in.TenantID, in.ID, in.RecordedSourceUID)
	}

	item, err := scanDefinitionDetail(row)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return query.GetItem{}, &resource.NotFoundError{Resource: "job", ID: in.ID}
		}
		return query.GetItem{}, fmt.Errorf("query job definition: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return query.GetItem{}, fmt.Errorf("commit job get tx: %w", err)
	}
	return item, nil
}

func scanDefinitionDetail(scanner rowScanner) (query.GetItem, error) {
	var (
		out query.GetItem
		raw []byte
	)
	if err := scanner.Scan(
		&out.ID,
		&out.TenantID,
		&out.SourceMode,
		&out.SourceUID,
		&out.Namespace,
		&out.Name,
		&out.Generation,
		&out.SpecHash,
		&raw,
		&out.Actor,
		&out.CreatedAt,
	); err != nil {
		return query.GetItem{}, err
	}

	spec, err := decodeScheduledJobSpec(raw)
	if err != nil {
		return query.GetItem{}, err
	}
	out.Schedule = spec.Schedule
	out.Suspend = spec.Suspend
	out.ConcurrencyPolicy = string(spec.ConcurrencyPolicy)
	out.MisfirePolicy = string(spec.MisfirePolicy)
	out.TimeoutSeconds = spec.TimeoutSeconds
	out.RetryMaxAttempts = spec.RetryPolicy.MaxAttempts
	out.JobTemplate = query.JobTemplate{
		Image:        spec.JobTemplate.Image,
		Command:      spec.JobTemplate.Command,
		Args:         spec.JobTemplate.Args,
		BackoffLimit: spec.JobTemplate.BackoffLimit,
		Resources:    spec.JobTemplate.Resources,
	}
	out.ScheduleSummary = query.BuildScheduleSummary(out.Schedule, out.Suspend)
	return out, nil
}

// decodeScheduledJobSpec decodes a revision's normalized spec. The projection
// stores the full ScheduledJob spec, so a row that does not parse is a
// write-side defect rather than a missing definition; return the error instead
// of an empty job that would read as "exists, does nothing".
func decodeScheduledJobSpec(raw []byte) (v1alpha1.ScheduledJobSpec, error) {
	var spec v1alpha1.ScheduledJobSpec
	if len(raw) == 0 {
		return spec, nil
	}
	if err := json.Unmarshal(raw, &spec); err != nil {
		return v1alpha1.ScheduledJobSpec{}, fmt.Errorf("decode normalized spec: %w", err)
	}
	return spec, nil
}
