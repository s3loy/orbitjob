//go:build integration

package postgres

import (
	"testing"
	"time"

	"orbitjob/internal/core/domain/sli"
	"orbitjob/internal/core/domain/slo"
)

func TestSLIWindowCountsOnlyEventsInsidePartialBuckets(t *testing.T) {
	f := seedSLIRetirement(t, false)
	// Leave the production fixture's current event outside these windows.
	base := time.Now().UTC().Add(-24 * time.Hour).Truncate(time.Hour)
	repo := NewSLISnapshotRepository(f.operator)
	current, err := repo.AggregateWindow(t.Context(), f.tenant, f.sliID, f.evaluation.EventTime, f.evaluation.EventTime.Add(time.Second))
	if err != nil || current.TotalEventsCount != 1 || current.GoodEventsCount != 1 ||
		current.StatisticsSemantics != sli.EventTime || current.MissingReason != "" {
		t.Fatalf("one-second window for the recorded v2 sample: aggregate=%+v err=%v", current, err)
	}
	for _, sample := range []struct {
		offset time.Duration
		good   bool
	}{
		{3*time.Minute + 29*time.Second, true},
		{3*time.Minute + 30*time.Second, true},
		{4*time.Minute + 20*time.Second, false},
		{4*time.Minute + 31*time.Second, true},
		{5 * time.Minute, true},
		{10*time.Minute + time.Second, false},
	} {
		at := base.Add(sample.offset)
		bucket := at.Truncate(defaultSnapshotWindow)
		_, err := f.owner.ExecContext(t.Context(), `INSERT INTO sli_snapshot_events
			(tenant_id,run_id,sli_id,window_start,is_good,event_time)
			VALUES($1,nextval(pg_get_serial_sequence('job_run_control_plane','id')),$2,$3,$4,$5)`, f.tenant, f.sliID, bucket, sample.good, at)
		if err != nil {
			t.Fatal(err)
		}
		if err := repo.IncrementSnapshot(t.Context(), f.tenant, f.sliID, bucket, sample.good); err != nil {
			t.Fatal(err)
		}
	}
	missingAt := base.Add(4*time.Minute + 19*time.Second)
	_, err = f.owner.ExecContext(t.Context(), `INSERT INTO sli_snapshot_events
		(tenant_id,run_id,sli_id,window_start,event_time,evaluation_state,missing_reason)
		VALUES($1,nextval(pg_get_serial_sequence('job_run_control_plane','id')),$2,$3,$4,'unavailable','task_timing_unavailable')`,
		f.tenant, f.sliID, base, missingAt)
	if err != nil {
		t.Fatal(err)
	}
	missing, err := repo.AggregateWindow(t.Context(), f.tenant, f.sliID, missingAt, missingAt.Add(time.Second))
	if err != nil || missing.TotalEventsCount != 0 || missing.MissingReason != "task_timing_unavailable" {
		t.Fatalf("window containing only an unavailable event: aggregate=%+v err=%v", missing, err)
	}
	for _, tc := range []struct {
		name        string
		start, end  time.Duration
		good, total int64
	}{
		{"one failed sample in a one-minute window", 3*time.Minute + 31*time.Second, 4*time.Minute + 31*time.Second, 0, 1},
		{"inclusive start exclusive end", 3*time.Minute + 30*time.Second, 4*time.Minute + 30*time.Second, 1, 2},
		{"outside sample times within populated bucket", time.Second, 2 * time.Second, 0, 0},
		{"two partial buckets and one complete bucket", 4 * time.Minute, 10*time.Minute + time.Second, 2, 3},
		{"aligned complete buckets", 0, 10 * time.Minute, 4, 5},
	} {
		t.Run(tc.name, func(t *testing.T) {
			got, err := repo.AggregateWindow(t.Context(), f.tenant, f.sliID, base.Add(tc.start), base.Add(tc.end))
			if err != nil || got.GoodEventsCount != tc.good || got.TotalEventsCount != tc.total || got.MissingReason != "" {
				t.Fatalf("window aggregate=%+v, err=%v; want %d good of %d", got, err, tc.good, tc.total)
			}
		})
	}

	// A pre-cutover bucket has counts but no reliable individual timestamps.
	legacy := base.Add(-defaultSnapshotWindow)
	if err := repo.IncrementSnapshot(t.Context(), f.tenant, f.sliID, legacy, false); err != nil {
		t.Fatal(err)
	}
	partial, err := repo.AggregateWindow(t.Context(), f.tenant, f.sliID, legacy.Add(time.Minute), base.Add(10*time.Minute))
	if err != nil || partial.MissingReason != slo.ReasonDependencyUnavailable || partial.StatisticsSemantics != sli.LegacyProcessing {
		t.Fatalf("incomplete historical boundary: aggregate=%+v err=%v", partial, err)
	}
	full, err := repo.AggregateWindow(t.Context(), f.tenant, f.sliID, legacy, base)
	if err != nil || full.TotalEventsCount != 1 || full.GoodEventsCount != 0 || full.MissingReason != "" {
		t.Fatalf("complete historical bucket: aggregate=%+v err=%v", full, err)
	}
}
