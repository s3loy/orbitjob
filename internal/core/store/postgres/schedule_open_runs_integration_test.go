//go:build integration

package postgres

import (
	"context"
	"database/sql"
	"fmt"
	"slices"
	"strings"
	"testing"
	"time"

	"orbitjob/internal/core/domain/jobrun"
	"orbitjob/internal/platform/migrate"
	"orbitjob/internal/platform/scan"
)

func TestOpenRunsForSourcesGroupsOnlyRequestedNonterminalTenantRuns(t *testing.T) {
	owner := OpenStoreDB(t)
	ctx := ctxStore(t)
	primary, foreign := scan.GenerateID(), scan.GenerateID()
	if _, err := owner.ExecContext(ctx, `INSERT INTO tenants(id,slug,name) VALUES
($1::char(26),$1::text,'Primary scheduling tenant'), ($2::char(26),$2::text,'Foreign scheduling tenant')`, primary, foreign); err != nil {
		t.Fatal(err)
	}
	makeSource := func(tenant, mode string) (string, int64) {
		t.Helper()
		uid := scan.GenerateID()
		var id int64
		if err := owner.QueryRowContext(ctx, `INSERT INTO job_definition_revisions
(tenant_id,source_mode,source_uid,source_namespace,source_name,generation,spec_hash,normalized_spec,actor)
VALUES($1,$2,$3,'batch-schedule','test-source',1,repeat('a',64),'{}','projection') RETURNING id`, tenant, mode, uid).Scan(&id); err != nil {
			t.Fatal(err)
		}
		return uid, id
	}
	makeRun := func(tenant, source string, revisionID int64, key string, trigger jobrun.Trigger, phase jobrun.Phase, scheduledFor any) int64 {
		t.Helper()
		var id int64
		if err := owner.QueryRowContext(ctx, `INSERT INTO job_run_control_plane
(tenant_id,source_uid,revision_id,occurrence_key,trigger,phase,scheduled_for,actor)
VALUES($1,$2,$3,$4,$5,$6,$7,'original-actor') RETURNING id`, tenant, source, revisionID, strings.Repeat(key, 64), trigger, phase, scheduledFor).Scan(&id); err != nil {
			t.Fatal(err)
		}
		return id
	}
	nativeSource, nativeRev := makeSource(primary, "kubernetes")
	functionSource, functionRev := makeSource(primary, "function")
	unrequestedSource, unrequestedRev := makeSource(primary, "check")
	foreignSource, foreignRev := makeSource(foreign, "kubernetes")
	scheduledFor := time.Date(2026, 3, 1, 2, 0, 0, 0, time.UTC)
	pending := makeRun(primary, nativeSource, nativeRev, "1", jobrun.Schedule, jobrun.Pending, scheduledFor)
	makeRun(primary, nativeSource, nativeRev, "2", jobrun.Schedule, jobrun.Succeeded, scheduledFor)
	makeRun(primary, nativeSource, nativeRev, "3", jobrun.Manual, jobrun.Failed, nil)
	unknown := makeRun(primary, nativeSource, nativeRev, "4", jobrun.Manual, jobrun.ExecutionUnknown, nil)
	makeRun(primary, functionSource, functionRev, "5", jobrun.Function, jobrun.Canceled, nil)
	stopping := makeRun(primary, functionSource, functionRev, "6", jobrun.Function, jobrun.CancelUnknown, nil)
	makeRun(primary, unrequestedSource, unrequestedRev, "7", jobrun.Check, jobrun.Running, nil)
	foreignRun := makeRun(foreign, foreignSource, foreignRev, "8", jobrun.Manual, jobrun.Running, nil)

	runtimeDB := openRoleDB(t, owner, migrate.RoleRuntime)
	runtimeDB.SetMaxOpenConns(1)
	repo := NewControlPlaneRepository(runtimeDB)
	wantedSources := []string{nativeSource, functionSource, foreignSource}
	runs, err := repo.OpenRunsForSources(ctx, primary, wantedSources)
	if err != nil {
		t.Fatal(err)
	}
	sameID := func(run jobrun.OpenRun, id int64) bool { return run.ID == id }
	if len(runs) != 2 || !slices.EqualFunc(runs[nativeSource], []int64{pending, unknown}, sameID) ||
		!slices.EqualFunc(runs[functionSource], []int64{stopping}, sameID) {
		t.Fatalf("unexpected grouped runs: %+v", runs)
	}
	first := runs[nativeSource][0]
	if first.RevisionID != nativeRev || first.OccurrenceKey != strings.Repeat("1", 64) || first.Phase != jobrun.Pending ||
		first.Trigger != jobrun.Schedule || !first.ScheduledFor.Equal(scheduledFor) || first.Actor != "original-actor" {
		t.Fatalf("scheduled repair lost run identity or fields: %+v", first)
	}
	if f := runs[functionSource][0]; f.RevisionID != functionRev || f.Trigger != jobrun.Function || f.Phase != jobrun.CancelUnknown || !f.ScheduledFor.IsZero() {
		t.Fatalf("function repair lost run identity or fields: %+v", f)
	}
	foreignRows, err := repo.OpenRunsForSources(ctx, foreign, wantedSources)
	if err != nil || len(foreignRows) != 1 || len(foreignRows[foreignSource]) != 1 || foreignRows[foreignSource][0].ID != foreignRun {
		t.Fatalf("pooled connection did not switch tenants: rows=%+v error=%v", foreignRows, err)
	}
	if err := repo.WithTenantTransaction(ctx, primary, func(ctx context.Context, tx *sql.Tx) error {
		var count int
		if err := tx.QueryRowContext(ctx, `SELECT count(*) FROM job_run_control_plane WHERE id=$1`, foreignRun).Scan(&count); err != nil {
			return err
		}
		if count != 0 {
			return fmt.Errorf("operator RLS exposed another tenant's ledger row")
		}
		return nil
	}); err != nil {
		t.Fatal(err)
	}
}
