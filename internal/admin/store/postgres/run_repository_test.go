package postgres

import (
	"context"
	"database/sql"
	"errors"
	"testing"
	"time"

	sqlmock "github.com/DATA-DOG/go-sqlmock"

	runquery "orbitjob/internal/admin/app/run/query"
	"orbitjob/internal/domain/resource"

	"orbitjob/internal/platform/scan"
)

// The admin side of the run ledger is read-only by construction: orbitjob_admin
// holds SELECT and nothing else on the control-plane tables. These tests pin
// what the reads promise the API layer: tenant scoping on every query, the
// column order the scans depend on, NULL attempt columns for a run that has not
// started, and "another tenant's row" reading as NotFoundError.

func newRunRepoMock(t *testing.T) (*RunRepository, sqlmock.Sqlmock) {
	t.Helper()
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("sqlmock.New() error = %v", err)
	}
	t.Cleanup(func() { _ = db.Close() })
	return NewRunRepository(db), mock
}

// expectRunTenantTx opens the admin read transaction: BEGIN, then the
// session-scoped-until-commit set_config that binds the RLS policies.
func expectRunTenantTx(mock sqlmock.Sqlmock, tenantID string) {
	mock.ExpectBegin()
	mock.ExpectExec(`SELECT set_config\('app\.tenant_id', \$1, true\)`).
		WithArgs(tenantID).
		WillReturnResult(sqlmock.NewResult(0, 0))
}

var runListColumns = []string{"id", "tenant_id", "source_uid", "revision_id", "occurrence_key",
	"trigger", "actor", "phase", "attempt", "max_attempts", "scheduled_for", "created_at", "updated_at"}

var runListSourceColumns = append(append([]string{}, runListColumns...), "source_name", "source_namespace", "source_kind")

var runAttemptColumns = []string{"id", "run_id", "attempt_number", "phase", "kubernetes_job_name",
	"kubernetes_job_uid", "observed_resource_version", "started_at", "completed_at", "created_at",
	"owner_run_uid", "execution_unknown_since", "execution_unknown_reason", "termination_evidence"}

var runDetailColumns = append(append(append([]string{}, runListColumns...), "workflow_run_id", "workflow_revision_id"), runAttemptColumns...)

func TestRunRepository_List(t *testing.T) {
	now := time.Date(2026, 9, 1, 8, 0, 0, 0, time.UTC)
	scheduled := now.Add(-5 * time.Minute)
	repo, mock := newRunRepoMock(t)
	expectRunTenantTx(mock, runStoreFixtureTenantID)
	rows := sqlmock.NewRows(runListSourceColumns)
	rows.AddRow(7, runStoreFixtureTenantID, "nightly", 11, "occ-1", "Schedule", "key-9", "Running", 2, 3, scheduled, now, now, "nightly", "prod", "kubernetes")
	rows.AddRow(6, runStoreFixtureTenantID, "nightly", 11, "occ-2", "Manual", "key-1", "Succeeded", 1, 3, nil, now, now, nil, nil, nil)
	mock.ExpectQuery("FROM job_run_control_plane r").
		WithArgs(runStoreFixtureTenantID, "Running", "", "", "", "", "", 50, 0).
		WillReturnRows(rows)
	mock.ExpectCommit()

	got, err := repo.List(context.Background(), runquery.ListInput{
		TenantID: runStoreFixtureTenantID, Phase: "Running", Limit: 50, Offset: 0,
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(got) != 2 {
		t.Fatalf("got %d runs, want 2", len(got))
	}
	// rtrim(occurrence_key) means the caller sees the key that was written.
	if got[0].ID != 7 || got[0].OccurrenceKey != "occ-1" || got[0].Phase != "Running" || got[0].Attempt != 2 {
		t.Fatalf("first row did not survive the scan: %+v", got[0])
	}
	if got[1].Trigger != "Manual" || got[1].Actor != "key-1" {
		t.Fatalf("second row did not survive the scan: %+v", got[1])
	}
	if got[0].ScheduledFor == nil || !got[0].ScheduledFor.Equal(scheduled) || got[1].ScheduledFor != nil {
		t.Fatalf("scheduled time was fabricated or lost: %+v", got)
	}
	if got[0].SourceName == nil || *got[0].SourceName != "nightly" || got[0].SourceKind == nil || *got[0].SourceKind != "kubernetes" || got[1].SourceName != nil || got[1].SourceNamespace != nil || got[1].SourceKind != nil {
		t.Fatalf("source metadata was fabricated or lost: %+v", got)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatalf("unmet expectations: %v", err)
	}
}

func TestRunRepository_ListEmptyPageIsNotAnError(t *testing.T) {
	repo, mock := newRunRepoMock(t)
	expectRunTenantTx(mock, runStoreFixtureTenantID)
	mock.ExpectQuery("FROM job_run_control_plane r").
		WillReturnRows(sqlmock.NewRows(runListSourceColumns))
	mock.ExpectCommit()

	got, err := repo.List(context.Background(), runquery.ListInput{TenantID: runStoreFixtureTenantID, Limit: 50})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got == nil || len(got) != 0 {
		t.Fatalf("got %+v, want an empty page", got)
	}
}

func TestRunRepository_GetRunWithAttemptTrail(t *testing.T) {
	now := time.Date(2026, 9, 1, 8, 0, 0, 0, time.UTC)
	scheduled := now.Add(-5 * time.Minute)
	repo, mock := newRunRepoMock(t)
	expectRunTenantTx(mock, runStoreFixtureTenantID)

	// The LEFT JOIN returns one row per attempt; the run columns repeat.
	detailRows := sqlmock.NewRows(runDetailColumns)
	detailRows.AddRow(7, runStoreFixtureTenantID, "nightly", 11, "occ-1", "Workflow", "key-9", "Running", 2, 3, scheduled, now, now, 18, 34,
		1, 7, 1, "Failed", "oj-nightly-00000001", "uid-1", "rv-1", now, now, now, nil, nil, nil, workerProof)
	detailRows.AddRow(7, runStoreFixtureTenantID, "nightly", 11, "occ-1", "Workflow", "key-9", "Running", 2, 3, scheduled, now, now, 18, 34,
		2, 7, 2, "Running", "oj-nightly-00000002", nil, nil, nil, nil, now, nil, nil, nil, nil)
	mock.ExpectQuery("LEFT JOIN job_run_attempts_control_plane").
		WithArgs(runStoreFixtureTenantID, int64(7)).
		WillReturnRows(detailRows)
	mock.ExpectCommit()

	got, err := repo.Get(context.Background(), runquery.GetInput{TenantID: runStoreFixtureTenantID, ID: 7})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got.ID != 7 || got.Phase != "Running" || got.MaxAttempts != 3 {
		t.Fatalf("run row did not survive the scan: %+v", got)
	}
	if got.ScheduledFor == nil || !got.ScheduledFor.Equal(scheduled) || !got.CreatedAt.Equal(now) {
		t.Fatalf("planned time and row creation time must remain distinct: %+v", got)
	}
	if len(got.Attempts) != 2 {
		t.Fatalf("got %d attempts, want 2", len(got.Attempts))
	}
	if got.ParentWorkflow == nil || got.ParentWorkflow.RunID != 18 || got.ParentWorkflow.RevisionID != 34 {
		t.Fatalf("expected exact parent Workflow identity, got %+v", got.ParentWorkflow)
	}
	first, second := got.Attempts[0], got.Attempts[1]
	if first.AttemptNumber != 1 || first.Phase != "Failed" || first.KubernetesJobUID == nil || *first.KubernetesJobUID != "uid-1" {
		t.Fatalf("first attempt did not survive the scan: %+v", first)
	}
	if len(first.WorkerNodes) != 1 || first.WorkerNodes[0] != "worker-a" {
		t.Fatalf("first attempt worker nodes = %v", first.WorkerNodes)
	}
	if second.KubernetesJobUID != nil || second.StartedAt != nil || second.WorkerNodes != nil {
		t.Fatalf("NULL attempt columns must stay nil: %+v", second)
	}
}

func TestRunRepository_GetRunWithoutAttempts(t *testing.T) {
	now := time.Now()
	repo, mock := newRunRepoMock(t)
	expectRunTenantTx(mock, runStoreFixtureTenantID)

	// A run with no attempt yet returns one row with NULL attempt columns, so
	// "has not started" stays distinguishable from "does not exist".
	detailRows := sqlmock.NewRows(runDetailColumns)
	detailRows.AddRow(9, runStoreFixtureTenantID, "hourly", 12, "occ-9", "Schedule", "", "Pending", 0, 1, nil, now, now,
		nil, nil,
		nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil)
	mock.ExpectQuery("LEFT JOIN job_run_attempts_control_plane").
		WithArgs(runStoreFixtureTenantID, int64(9)).
		WillReturnRows(detailRows)
	mock.ExpectCommit()

	got, err := repo.Get(context.Background(), runquery.GetInput{TenantID: runStoreFixtureTenantID, ID: 9})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got.ID != 9 || got.Attempt != 0 {
		t.Fatalf("run row did not survive the scan: %+v", got)
	}
	if got.ScheduledFor != nil {
		t.Fatalf("old schedule row must leave missing planned time unknown: %+v", got)
	}
	if got.Attempts == nil || len(got.Attempts) != 0 {
		t.Fatalf("got attempts %+v, want an empty trail", got.Attempts)
	}
	if got.ParentWorkflow != nil {
		t.Fatalf("standalone Run gained a parent: %+v", got.ParentWorkflow)
	}
}

func TestRunRepository_GetMissingRunIsNotFound(t *testing.T) {
	repo, mock := newRunRepoMock(t)
	expectRunTenantTx(mock, runStoreFixtureTenantID)
	// No rows: the join found nothing for this tenant, which must read as
	// NotFoundError rather than an empty run.
	mock.ExpectQuery("LEFT JOIN job_run_attempts_control_plane").
		WithArgs(runStoreFixtureTenantID, int64(99)).
		WillReturnRows(sqlmock.NewRows(runDetailColumns))
	mock.ExpectRollback()

	_, err := repo.Get(context.Background(), runquery.GetInput{TenantID: runStoreFixtureTenantID, ID: 99})
	var nf *resource.NotFoundError
	if !errors.As(err, &nf) {
		t.Fatalf("got %v, want *resource.NotFoundError", err)
	}
	if nf.Resource != "run" {
		t.Fatalf("not-found names resource %q, want %q", nf.Resource, "run")
	}
}

func TestRunRepository_ListAttempts(t *testing.T) {
	now := time.Now()
	repo, mock := newRunRepoMock(t)
	expectRunTenantTx(mock, runStoreFixtureTenantID)
	rows := sqlmock.NewRows(runAttemptColumns)
	rows.AddRow(2, 7, 2, "Running", "oj-nightly-00000002", nil, "rv-2", nil, nil, now, nil, nil, nil, nil)
	rows.AddRow(1, 7, 1, "Failed", "oj-nightly-00000001", "uid-1", "rv-1", now, now, now, nil, nil, nil, workerProof)
	mock.ExpectQuery("JOIN job_run_control_plane r").
		WithArgs(runStoreFixtureTenantID, int64(7)).
		WillReturnRows(rows)
	mock.ExpectCommit()

	got, err := repo.ListAttempts(context.Background(), runquery.GetInput{TenantID: runStoreFixtureTenantID, ID: 7})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(got) != 2 || got[0].AttemptNumber != 2 || got[1].AttemptNumber != 1 {
		t.Fatalf("unexpected trail: %+v", got)
	}
	if got[1].KubernetesJobUID == nil || *got[1].KubernetesJobUID != "uid-1" {
		t.Fatalf("job uid did not survive the scan: %+v", got[1])
	}
	if got[0].WorkerNodes != nil || len(got[1].WorkerNodes) != 1 || got[1].WorkerNodes[0] != "worker-a" {
		t.Fatalf("attempt placement did not survive the scan: %+v", got)
	}
}

func TestRunRepository_GetCancelTarget(t *testing.T) {
	t.Run("found", func(t *testing.T) {
		repo, mock := newRunRepoMock(t)
		expectRunTenantTx(mock, runStoreFixtureTenantID)
		mock.ExpectQuery("JOIN job_definition_revisions d").
			WithArgs(runStoreFixtureTenantID, int64(7)).
			WillReturnRows(sqlmock.NewRows([]string{"phase", "occurrence_key", "source_name", "source_namespace", "source_uid", "revision_id", "trigger"}).
				AddRow("Running", "occ-1", "nightly", "jobs", "def-1", 11, "Manual"))
		mock.ExpectCommit()

		got, err := repo.GetCancelTarget(context.Background(), runquery.GetInput{TenantID: runStoreFixtureTenantID, ID: 7})
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if got.Phase != "Running" || got.OccurrenceKey != "occ-1" ||
			got.ScheduledJobName != "nightly" || got.Namespace != "jobs" {
			t.Fatalf("cancel target did not survive the scan: %+v", got)
		}
	})

	t.Run("a run outside the tenant reads as not found", func(t *testing.T) {
		repo, mock := newRunRepoMock(t)
		expectRunTenantTx(mock, runStoreFixtureTenantID)
		mock.ExpectQuery("JOIN job_definition_revisions d").
			WillReturnError(sql.ErrNoRows)
		mock.ExpectRollback()

		_, err := repo.GetCancelTarget(context.Background(), runquery.GetInput{TenantID: runStoreFixtureTenantID, ID: 99})
		var nf *resource.NotFoundError
		if !errors.As(err, &nf) {
			t.Fatalf("got %v, want *resource.NotFoundError", err)
		}
	})
}

var runStoreFixtureTenantID = scan.GenerateID()

const workerProof = `{"source":"pods","job_uid":"uid-1","pods":[{"uid":"pod-1","node_name":"worker-a","containers":[{"name":"task","state":{"terminated":{"finishedAt":"2026-10-29T00:00:00Z"}}}]}]}`
