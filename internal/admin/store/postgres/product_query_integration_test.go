//go:build integration

package postgres

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"testing"

	jobquery "orbitjob/internal/admin/app/job/query"
	runquery "orbitjob/internal/admin/app/run/query"
	"orbitjob/internal/core/domain/check"
	"orbitjob/internal/core/domain/checkrun"
	"orbitjob/internal/domain/resource"
	"orbitjob/internal/platform/postgrestest"
	"orbitjob/internal/platform/scan"
)

func TestRunRepositoryMatchesOnlyTheRecordedCheckOccurrence(t *testing.T) {
	db := postgrestest.Open(t)
	ctx := t.Context()
	tenant := scan.GenerateID()
	if _, err := db.Exec(`INSERT INTO tenants(id,slug,name) VALUES($1,$2,'Check evidence')`, tenant, "evidence-"+tenant); err != nil {
		t.Fatal(err)
	}
	addCheck := func(name string) int64 {
		t.Helper()
		var id int64
		if err := db.QueryRow(`INSERT INTO checks(tenant_id,name,check_type,check_config,cron_expr)
			VALUES($1,$2,'http_health','{}','0 * * * *') RETURNING id`, tenant, name).Scan(&id); err != nil {
			t.Fatal(err)
		}
		return id
	}
	checkID, otherCheckID := addCheck("original"), addCheck("other")
	source := check.CheckSourceUID(checkID)
	var revision int64
	if err := db.QueryRow(`INSERT INTO job_definition_revisions
		(tenant_id,source_mode,source_uid,source_namespace,source_name,generation,spec_hash,normalized_spec,is_active,actor)
		VALUES($1,'check',$2,'batch','original',1,'check-hash','{}',true,'test') RETURNING id`, tenant, source).Scan(&revision); err != nil {
		t.Fatal(err)
	}
	repo := NewRunRepository(queryAdminConnection(t, db))
	for _, tc := range []struct {
		key, phase string
		resultFor  int64
		ok         bool
	}{
		{"completed", "Succeeded", checkID, true},
		{"belongs-to-another-check", "Failed", otherCheckID, false},
		{"no-retained-result", "Failed", 0, false},
		{"has-not-finished", "Running", checkID, false},
	} {
		var runID, resultID int64
		if err := db.QueryRow(`INSERT INTO job_run_control_plane(tenant_id,source_uid,revision_id,occurrence_key,trigger,actor,phase)
			VALUES($1,$2,$3,$4,'Check','test',$5) RETURNING id`, tenant, source, revision, tc.key, tc.phase).Scan(&runID); err != nil {
			t.Fatal(err)
		}
		if tc.resultFor != 0 {
			if err := db.QueryRow(`INSERT INTO check_runs(tenant_id,check_id,run_id,status,scheduled_at,started_at,finished_at)
				VALUES($1,$2,$3,'success',now(),now(),now()) RETURNING id`,
				tenant, tc.resultFor, checkrun.OccurrenceRunID(tc.key)).Scan(&resultID); err != nil {
				t.Fatal(err)
			}
		}
		run, err := repo.Get(ctx, runquery.GetInput{TenantID: tenant, ID: runID})
		if err != nil {
			t.Fatal(err)
		}
		if ref := run.CheckResult; (ref != nil) != tc.ok || (ref != nil && ref.ID != resultID) {
			t.Fatalf("occurrence %q: check result = %+v; expected match=%v to ID %d", tc.key, ref, tc.ok, resultID)
		}
		if tc.ok {
			_, err := repo.Get(ctx, runquery.GetInput{TenantID: scan.GenerateID(), ID: runID})
			var missing *resource.NotFoundError
			if !errors.As(err, &missing) {
				t.Fatalf("a different tenant must not read the source Run or result: %v", err)
			}
		}
	}
}

func TestJobScheduleFilterBeforePagination(t *testing.T) {
	db := postgrestest.Open(t)
	ctx := t.Context()
	tenant, other := scan.GenerateID(), scan.GenerateID()
	for _, id := range []string{tenant, other} {
		if _, err := db.Exec(`INSERT INTO tenants(id,slug,name) VALUES($1,$2,'Scheduled work')`, id, "schedule-"+id); err != nil {
			t.Fatal(err)
		}
	}
	for _, row := range []struct {
		name, namespace, tenant, spec string
	}{
		{"scheduled", "batch", tenant, `{"schedule":"0 2 * * *"}`},
		{"paused-schedule", "batch", tenant, `{"schedule":"0 4 * * *","suspend":true}`},
		{"manual-empty", "batch", tenant, `{"schedule":""}`},
		{"manual-missing", "batch", tenant, `{}`},
		{"other-namespace", "tools", tenant, `{"schedule":"0 3 * * *"}`},
		{"other-workspace", "batch", other, `{"schedule":"0 1 * * *"}`},
	} {
		if _, err := db.Exec(`INSERT INTO job_definition_revisions
			(tenant_id,source_mode,source_uid,source_namespace,source_name,generation,spec_hash,normalized_spec,is_active,actor)
			VALUES($1,'kubernetes',$2,$3,$2,1,'hash',$4,true,'test')`, row.tenant, row.name, row.namespace, row.spec); err != nil {
			t.Fatal(err)
		}
	}
	repo := NewJobRepository(queryAdminConnection(t, db))
	for _, tc := range []struct {
		schedule string
		want     []string
	}{
		{"with", []string{"paused-schedule", "scheduled"}},
		{"without", []string{"manual-missing", "manual-empty"}},
	} {
		var got []string
		for offset := range len(tc.want) + 1 {
			rows, err := repo.List(ctx, jobquery.ListInput{
				TenantID: tenant, Namespace: "batch", Schedule: tc.schedule, Limit: 1, Offset: offset,
			})
			if err != nil {
				t.Fatal(err)
			}
			for _, row := range rows {
				got = append(got, row.Name)
			}
		}
		if !slices.Equal(got, tc.want) {
			t.Fatalf("schedule=%s: got %v, want %v", tc.schedule, got, tc.want)
		}
	}
}

func TestProductExactJobFiltersAndPinnedRunMetadata(t *testing.T) {
	db := postgrestest.Open(t)
	ctx := context.Background()
	tenant, foreign := scan.GenerateID(), scan.GenerateID()
	for _, id := range []string{tenant, foreign} {
		if _, err := db.Exec(`INSERT INTO tenants(id,slug,name) VALUES($1,$2,'Product query')`, id, "product-"+id); err != nil {
			t.Fatal(err)
		}
	}
	ids := map[string]int64{}
	for index, row := range []struct {
		tenant, uid, namespace, name, mode string
		generation                         int
		active                             bool
	}{
		{tenant, "old-source", "prod", "old-name", "kubernetes", 1, false},
		{tenant, "old-source", "changed", "new-name", "kubernetes", 2, true},
		{tenant, "match-one", "prod", "API_% one", "kubernetes", 1, true},
		{tenant, "match-two", "prod", "API_% two", "function", 1, true},
		{tenant, "outside", "other", "API_% outside", "kubernetes", 1, true},
		{foreign, "foreign-source", "prod", "API_% foreign", "kubernetes", 1, true},
	} {
		var id int64
		if err := db.QueryRow(`INSERT INTO job_definition_revisions(tenant_id,source_mode,source_uid,source_namespace,source_name,generation,spec_hash,normalized_spec,is_active,actor)
		 VALUES($1,$2,$3,$4,$5,$6,'hash','{}',$7,'test') RETURNING id`, row.tenant, row.mode, row.uid, row.namespace, row.name, row.generation, row.active).Scan(&id); err != nil {
			t.Fatal(err)
		}
		ids[fmt.Sprint(index)] = id
	}
	admin := queryAdminConnection(t, db)
	jobs := NewJobRepository(admin)
	for offset := range 1 {
		rows, err := jobs.List(ctx, jobquery.ListInput{TenantID: tenant, Namespace: "prod", Search: "api_%", Limit: 1, Offset: offset})
		if err != nil || len(rows) != 1 || rows[0].Namespace != "prod" || rows[0].TenantID != tenant || rows[0].SourceKind == "" {
			t.Fatalf("filtered page=%+v error=%v", rows, err)
		}
	}
	rows, err := jobs.List(ctx, jobquery.ListInput{TenantID: tenant, Namespace: "prod", Search: "api_%", Limit: 1, Offset: 1})
	if err != nil || len(rows) != 0 {
		t.Fatalf("pagination before filtering: rows=%+v error=%v", rows, err)
	}
	rows, err = jobs.List(ctx, jobquery.ListInput{TenantID: tenant, Namespace: "prod", SourceUID: "match-two", Limit: 10})
	if err != nil || len(rows) != 0 {
		t.Fatalf("exact identity=%+v error=%v", rows, err)
	}
	for index, row := range []struct {
		uid      string
		revision int64
	}{{"old-source", ids["0"]}, {"mismatched-source", ids["0"]}, {"foreign-source", ids["5"]}} {
		if _, err := db.Exec(`INSERT INTO job_run_control_plane(tenant_id,source_uid,revision_id,occurrence_key,trigger,actor,phase) VALUES($1,$2,$3,$4,'Manual','test','Pending')`, tenant, row.uid, row.revision, fmt.Sprint("product-run-", index)); err != nil {
			t.Fatal(err)
		}
	}
	runs, err := NewRunRepository(admin).List(ctx, runquery.ListInput{TenantID: tenant, Limit: 10})
	if err != nil || len(runs) != 3 {
		t.Fatalf("runs=%+v error=%v", runs, err)
	}
	for _, run := range runs {
		if run.SourceUID == "old-source" {
			if run.SourceName == nil || *run.SourceName != "old-name" || run.SourceNamespace == nil || *run.SourceNamespace != "prod" || run.SourceKind == nil || *run.SourceKind != "kubernetes" {
				t.Fatalf("used active rather than exact pinned revision: %+v", run)
			}
		} else if run.SourceName != nil || run.SourceNamespace != nil || run.SourceKind != nil {
			t.Fatalf("foreign/mismatched revision leaked metadata: %+v", run)
		}
	}
}

func TestGetRecordedJobVerifiesTenantSourceAndRevision(t *testing.T) {
	db := postgrestest.Open(t)
	tenant, other := scan.GenerateID(), scan.GenerateID()
	for _, id := range []string{tenant, other} {
		if _, err := db.Exec(`INSERT INTO tenants(id,slug,name) VALUES($1,$2,'Recorded revision')`, id, "recorded-"+id); err != nil {
			t.Fatal(err)
		}
	}
	var recordedID, currentID int64
	for _, row := range []struct {
		id         *int64
		generation int
		active     bool
		spec       string
	}{
		{&recordedID, 1, false, `{"timeoutSeconds":120,"jobTemplate":{"args":["recorded"],"resources":{"requests":{"cpu":"2","memory":"96Mi"},"limits":{"cpu":"2","memory":"192Mi"}}}}`},
		{&currentID, 2, true, `{"timeoutSeconds":121,"jobTemplate":{"args":["current"],"resources":{"requests":{"cpu":"100m"},"limits":{"cpu":"1"}}}}`},
	} {
		if err := db.QueryRow(`INSERT INTO job_definition_revisions
			(tenant_id,source_mode,source_uid,source_namespace,source_name,generation,spec_hash,normalized_spec,is_active,actor)
			VALUES($1,'kubernetes','saved-source','batch','audit',$2,'hash',$3,$4,'reviewer')
			RETURNING id`, tenant, row.generation, row.spec, row.active).Scan(row.id); err != nil {
			t.Fatal(err)
		}
	}
	get := jobquery.NewGetJobUseCase(NewJobRepository(queryAdminConnection(t, db)))
	recorded, err := get.Get(t.Context(), jobquery.GetInput{TenantID: tenant, ID: recordedID, RecordedSourceUID: "saved-source"})
	if err != nil || recorded.ID != recordedID || recorded.TimeoutSeconds != 120 ||
		!slices.Equal(recorded.JobTemplate.Args, []string{"recorded"}) ||
		recorded.JobTemplate.Resources == nil || recorded.JobTemplate.Resources.Requests["cpu"] != "2" ||
		recorded.JobTemplate.Resources.Limits["memory"] != "192Mi" {
		t.Fatalf("recorded definition=%+v error=%v", recorded, err)
	}
	current, err := get.Get(t.Context(), jobquery.GetInput{TenantID: tenant, ID: currentID})
	if err != nil || current.ID != currentID || current.TimeoutSeconds != 121 ||
		current.JobTemplate.Resources == nil || current.JobTemplate.Resources.Requests["cpu"] != "100m" {
		t.Fatalf("current definition=%+v error=%v", current, err)
	}
	for _, in := range []jobquery.GetInput{
		{TenantID: tenant, ID: recordedID},
		{TenantID: tenant, ID: recordedID, RecordedSourceUID: "different-source"},
		{TenantID: other, ID: recordedID, RecordedSourceUID: "saved-source"},
	} {
		var missing *resource.NotFoundError
		if _, err := get.Get(t.Context(), in); !errors.As(err, &missing) {
			t.Fatalf("input %+v should miss the selected revision: %v", in, err)
		}
	}
}
