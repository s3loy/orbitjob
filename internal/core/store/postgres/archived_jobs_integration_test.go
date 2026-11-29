//go:build integration

package postgres

import (
	"strings"
	"testing"

	"orbitjob/internal/platform/migrate"
	"orbitjob/internal/platform/scan"
)

func TestArchivedJobsOnlyReturnsAttemptsReadyForCleanup(t *testing.T) {
	ctx := ctxStore(t)
	owner := OpenStoreDB(t)
	tenant, source := scan.GenerateID(), scan.GenerateID()
	if _, err := owner.ExecContext(ctx, `INSERT INTO tenants(id,slug,name) VALUES($1::char(26),$1::text,'Archive cleanup tenant')`, tenant); err != nil {
		t.Fatal(err)
	}
	var revisionID int64
	if err := owner.QueryRowContext(ctx, `INSERT INTO job_definition_revisions
(tenant_id,source_mode,source_uid,source_namespace,source_name,generation,spec_hash,normalized_spec,actor)
VALUES($1,'kubernetes',$2,'archive-cleanup','archive-source',1,repeat('a',64),'{}','operator') RETURNING id`, tenant, source).Scan(&revisionID); err != nil {
		t.Fatal(err)
	}

	var eligibleID int64
	for _, seed := range []struct {
		key, evidence, ownerUID, state string
		age                            int
		cleaned                        bool
	}{
		{"1", `{"protocol":"pod-hold-v1","hold_release":"pending"}`, "run-owner", "sealed", 9, false},
		{"2", `{"protocol":"pod-hold-v1","hold_release":"done","stop_boundary":"failed"}`, "run-owner", "partial", 8, false},
		{"3", `{}`, "run-owner", "sealed", 7, true},
		{"4", `{}`, "replacement-owner", "sealed", 6, false},
		{"5", `{}`, "run-owner", "collecting", 6, false},
		{"6", `{}`, "run-owner", "sealed", 1, false},
	} {
		var id int64
		key := strings.Repeat(seed.key, 64)
		if err := owner.QueryRowContext(ctx, `WITH run AS (
  INSERT INTO job_run_control_plane(tenant_id,source_uid,revision_id,occurrence_key,trigger,actor,phase,attempt)
  VALUES($1,$2,$3,$4,'Manual','operator','Canceled',1) RETURNING id
), attempt AS (
  INSERT INTO job_run_attempts_control_plane
    (tenant_id,run_id,attempt_number,phase,kubernetes_job_name,kubernetes_job_uid,owner_run_uid,termination_evidence,log_resources_cleaned_at)
  SELECT $1,id,1,'Canceled','test-job-'||id,'job-uid-'||id,'run-owner',$5::jsonb,CASE WHEN $6::boolean THEN now() END FROM run
)
INSERT INTO execution_log_archives(tenant_id,archive_id,run_id,identity_json,state,protected_until,completed_at,updated_at)
SELECT $1,$4,id,jsonb_build_object('run_name','test-run-'||id,'run_uid',$7::text),$8,
       now()+interval '15 days',now()-interval '10 minutes',now()-make_interval(mins=>$9)
FROM run RETURNING run_id`, tenant, source, revisionID, key, seed.evidence, seed.cleaned, seed.ownerUID, seed.state, seed.age).Scan(&id); err != nil {
			t.Fatalf("seed %s: %v", seed.key, err)
		}
		if seed.key == "2" {
			eligibleID = id
		}
	}

	repo := NewControlPlaneRepository(openRoleDB(t, owner, migrate.RoleRuntime))
	jobs, err := repo.ArchivedJobs(ctx, tenant)
	if err != nil || len(jobs) != 1 || jobs[0].RunID != eligibleID || jobs[0].RunUID != "run-owner" {
		t.Fatalf("unexpected cleanup candidates: jobs=%+v error=%v", jobs, err)
	}
	if err := repo.MarkArchivedJobCleaned(ctx, tenant, jobs[0]); err != nil {
		t.Fatal(err)
	}
	if jobs, err := repo.ArchivedJobs(ctx, tenant); err != nil || len(jobs) != 0 {
		t.Fatalf("cleanup candidates after acknowledgment: jobs=%+v error=%v", jobs, err)
	}
}
