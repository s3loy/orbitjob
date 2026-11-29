package controlplane

import (
	"context"
	"errors"
	"slices"
	"testing"
	"time"

	v1alpha1 "orbitjob/api/kubernetes/workloads/v1alpha1"
	"orbitjob/internal/core/domain/jobrun"
	"orbitjob/internal/core/domain/revision"
	"orbitjob/internal/platform/scan"
)

type batchedScheduleRuns struct {
	fakeRuns
	open            map[string][]jobrun.OpenRun
	checkedTenants  []string
	checkedSources  []string
	admittedTenants []string
	occurrenceFound string
	failingTenant   string
	singleLookups   int
}

func (f *batchedScheduleRuns) OpenRuns(ctx context.Context, tenant, sourceUID string) ([]jobrun.OpenRun, error) {
	f.singleLookups++
	return f.fakeRuns.OpenRuns(ctx, tenant, sourceUID)
}

func (f *batchedScheduleRuns) OpenRunsForSources(_ context.Context, tenant string, sourceUIDs []string) (map[string][]jobrun.OpenRun, error) {
	f.checkedTenants = append(f.checkedTenants, tenant)
	f.checkedSources = append(f.checkedSources, sourceUIDs...)
	if tenant == f.failingTenant {
		return nil, errors.New("open-run query failed")
	}
	return f.open, nil
}

func (f *batchedScheduleRuns) RunByOccurrence(_ context.Context, _, sourceUID, _ string) (jobrun.StoredRun, bool, error) {
	return jobrun.StoredRun{}, f.occurrenceFound == sourceUID, nil
}

func (f *batchedScheduleRuns) CreateOccurrenceForTenant(ctx context.Context, tenant string, run jobrun.JobRun, maxAttempts int, actor string) (jobrun.StoredRun, bool, error) {
	f.admittedTenants = append(f.admittedTenants, tenant)
	return f.fakeRuns.CreateOccurrenceForTenant(ctx, tenant, run, maxAttempts, actor)
}

func TestTickIdleDefinitionsRequireOneOpenRunQueryAndNoSourceChecks(t *testing.T) {
	at := time.Date(2026, 3, 1, 2, 0, 30, 0, time.UTC)
	definitions := []revision.Revision{
		revisionWith(t, 1, v1alpha1.ScheduledJobSpec{}),
		revisionWith(t, 2, v1alpha1.ScheduledJobSpec{}),
		revisionWith(t, 3, v1alpha1.ScheduledJobSpec{Schedule: "0 2 * * *", Suspend: true}),
		revisionWith(t, 4, v1alpha1.ScheduledJobSpec{Schedule: "0 12 * * *"}),
		revisionWith(t, 5, v1alpha1.ScheduledJobSpec{Schedule: "0 2 * * *"}),
	}
	var sourceUIDs []string
	for i := range definitions {
		definitions[i].Identity.SourceUID = scan.GenerateID()
		sourceUIDs = append(sourceUIDs, definitions[i].Identity.SourceUID)
	}
	runs := &batchedScheduleRuns{occurrenceFound: definitions[4].Identity.SourceUID}
	pub := &fakePublisher{}
	scheduler := schedulerAt(at, &fakeRevisions{revisions: definitions}, runs, pub)
	sourceChecks := 0
	scheduler.SourceExists = func(context.Context, revision.Revision) (bool, error) {
		sourceChecks++
		return true, nil
	}
	if n, err := scheduler.Tick(t.Context()); err != nil || n != 0 {
		t.Fatalf("tick=%d err=%v", n, err)
	}
	if sourceChecks != 0 || len(pub.published) != 0 || len(runs.recorded) != 0 {
		t.Fatalf("idle tick checked %d sources, published %d runs, and created %d runs", sourceChecks, len(pub.published), len(runs.recorded))
	}
	if runs.singleLookups != 0 || !slices.Equal(runs.checkedTenants, []string{controlplaneTenant}) || !slices.Equal(runs.checkedSources, sourceUIDs) {
		t.Fatalf("single lookups=%d batch tenants=%v batch sources=%v", runs.singleLookups, runs.checkedTenants, runs.checkedSources)
	}
}

func TestTickRepairsOpenRunsForInvokeOnlyAndSuspendedDefinitions(t *testing.T) {
	for _, testCase := range []struct {
		name      string
		mode      string
		trigger   jobrun.Trigger
		suspended bool
	}{
		{name: "manual", mode: "kubernetes", trigger: jobrun.Manual},
		{name: "suspended", mode: "kubernetes", trigger: jobrun.Schedule, suspended: true},
		{name: "function", mode: "function", trigger: jobrun.Function},
		{name: "check", mode: "check", trigger: jobrun.Check},
	} {
		t.Run(testCase.name, func(t *testing.T) {
			at := time.Date(2026, 3, 1, 2, 0, 30, 0, time.UTC)
			spec := v1alpha1.ScheduledJobSpec{Suspend: testCase.suspended, TimeoutSeconds: 11}
			if testCase.suspended {
				spec.Schedule = "0 2 * * *"
			}
			rev := revisionWith(t, 3, spec)
			rev.Identity.SourceMode = testCase.mode
			open := jobrun.OpenRun{ID: 8, RevisionID: rev.ID, OccurrenceKey: "original-occurrence", Phase: jobrun.CancelUnknown, Trigger: testCase.trigger, Actor: "original-actor"}
			runs := &batchedScheduleRuns{}
			pub := &fakePublisher{}
			scheduler := schedulerAt(at, &fakeRevisions{revisions: []revision.Revision{rev}}, runs, pub)
			var checkedSources []string
			scheduler.SourceExists = func(_ context.Context, rev revision.Revision) (bool, error) {
				checkedSources = append(checkedSources, rev.Identity.SourceUID)
				return true, nil
			}
			if n, err := scheduler.Tick(t.Context()); err != nil || n != 0 || len(checkedSources) != 0 || len(pub.published) != 0 {
				t.Fatalf("previous idle tick created=%d err=%v checked=%v published=%d", n, err, checkedSources, len(pub.published))
			}
			runs.open = map[string][]jobrun.OpenRun{rev.Identity.SourceUID: {open}}
			if n, err := scheduler.Tick(t.Context()); err != nil || n != 0 {
				t.Fatalf("tick=%d err=%v", n, err)
			}
			if !slices.Equal(checkedSources, []string{rev.Identity.SourceUID}) || len(pub.published) != 1 || len(runs.recorded) != 0 {
				t.Fatalf("source checks=%v repairs=%d recorded=%d", checkedSources, len(pub.published), len(runs.recorded))
			}
			repaired := pub.published[0]
			if repaired.Spec.Trigger != v1alpha1.Trigger(testCase.trigger) || !repaired.Spec.CancelRequested || repaired.Spec.Actor != open.Actor || repaired.Spec.TimeoutSeconds != spec.TimeoutSeconds {
				t.Fatalf("unexpected repair: %+v", repaired.Spec)
			}
			if haveOwner := len(repaired.OwnerReferences) != 0; haveOwner != (testCase.mode == "kubernetes") {
				t.Fatalf("unexpected owner references for %s source: %+v", testCase.mode, repaired.OwnerReferences)
			}
		})
	}
}

func TestTickBatchesPerTenantAndDoesNotScheduleAfterFailedRepairLookup(t *testing.T) {
	at := time.Date(2026, 3, 1, 2, 0, 30, 0, time.UTC)
	rev := revisionWith(t, 3, v1alpha1.ScheduledJobSpec{Schedule: "0 2 * * *"})
	brokenTenant, healthyTenant := scan.GenerateID(), scan.GenerateID()
	runs := &batchedScheduleRuns{failingTenant: brokenTenant}
	scheduler := schedulerAt(at, &fakeRevisions{revisions: []revision.Revision{rev}}, runs, &fakePublisher{})
	scheduler.Tenants = []string{brokenTenant, healthyTenant}
	if n, err := scheduler.Tick(t.Context()); err != nil || n != 1 {
		t.Fatalf("tick=%d err=%v", n, err)
	}
	if !slices.Equal(runs.checkedTenants, scheduler.Tenants) || !slices.Equal(runs.admittedTenants, []string{healthyTenant}) || runs.singleLookups != 0 {
		t.Fatalf("batch tenants=%v admission tenants=%v single lookups=%d", runs.checkedTenants, runs.admittedTenants, runs.singleLookups)
	}
}

func TestTickChecksCurrentSourceBeforeRepairsAndEveryOccurrence(t *testing.T) {
	for _, testCase := range []struct {
		name          string
		failAt        int
		wantCreated   int
		wantPublished int
	}{
		{name: "missing before repair", failAt: 1},
		{name: "removed after repair", failAt: 2, wantPublished: 1},
		{name: "replaced between occurrences", failAt: 3, wantCreated: 1, wantPublished: 2},
	} {
		t.Run(testCase.name, func(t *testing.T) {
			at := time.Date(2026, 3, 1, 2, 3, 30, 0, time.UTC)
			rev := revisionWith(t, 3, v1alpha1.ScheduledJobSpec{Schedule: "0 * * * *", MisfirePolicy: v1alpha1.CatchUpBounded})
			runs := &fakeRuns{openRuns: []jobrun.OpenRun{{ID: 7, RevisionID: rev.ID, OccurrenceKey: "original-occurrence", Phase: jobrun.Running}}}
			pub := &fakePublisher{}
			scheduler := schedulerAt(at, &fakeRevisions{revisions: []revision.Revision{rev}}, runs, pub)
			scheduler.MisfireGrace, scheduler.MaxCatchUp = 3*time.Hour, 3
			checks := 0
			scheduler.SourceExists = func(context.Context, revision.Revision) (bool, error) {
				checks++
				return checks < testCase.failAt, nil
			}
			if n, err := scheduler.Tick(t.Context()); err != nil || n != testCase.wantCreated {
				t.Fatalf("tick=%d err=%v", n, err)
			}
			if checks != testCase.failAt || len(pub.published) != testCase.wantPublished {
				t.Fatalf("source checks=%d published=%d", checks, len(pub.published))
			}
		})
	}
}
