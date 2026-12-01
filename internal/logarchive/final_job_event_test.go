package logarchive

import (
	"strconv"
	"testing"
	"time"

	"github.com/DATA-DOG/go-sqlmock"
	batchv1 "k8s.io/api/batch/v1"
	corev1 "k8s.io/api/core/v1"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/apimachinery/pkg/runtime"
	"k8s.io/apimachinery/pkg/types"
	kubefake "k8s.io/client-go/kubernetes/fake"

	api "orbitjob/api/kubernetes/workloads/v1alpha1"
	"orbitjob/internal/core/app/execution"
)

func TestArchiveRetainsVerifiedFinalJobReason(t *testing.T) {
	for _, scenario := range []struct {
		name      string
		condition batchv1.JobConditionType
		foreign   bool
		missing   bool
	}{
		{name: "retained after cleanup", condition: batchv1.JobFailed},
		{name: "termination intent", condition: batchv1.JobFailureTarget},
		{name: "reused Job name", condition: batchv1.JobFailed, foreign: true},
		{name: "missing Job", condition: batchv1.JobFailed, missing: true},
	} {
		t.Run(scenario.name, func(t *testing.T) {
			finished := time.Date(2026, 11, 27, 2, 25, 53, 0, time.UTC)
			now := finished.Add(time.Second)
			dir := t.TempDir()
			s, err := Open(dir, testLimits(&now))
			if err != nil {
				t.Fatal(err)
			}
			t.Cleanup(func() { _ = s.Close() })
			id := identity(99)
			id.SourceName = "shift-invoke-pause"
			run := &api.JobRun{
				ObjectMeta: metav1.ObjectMeta{Namespace: id.Namespace, Name: id.RunName, UID: types.UID(id.RunUID)},
				Spec: api.JobRunSpec{
					ScheduledJobRef:    api.ObjectReference{Name: id.SourceName, UID: id.SourceUID},
					DefinitionRevision: id.RevisionID,
					OccurrenceKey:      id.OccurrenceKey,
				},
			}
			// The JobRun status can lag behind the ledger during finalization.
			run.Status.Attempt = 1
			job := execution.BuildJob(execution.Identity{
				RunName: id.RunName, RunUID: id.RunUID,
				RevisionID: strconv.FormatInt(id.RevisionID, 10), Attempt: 2,
			}, id.Namespace, execution.Template{})
			job.UID = "bound-job-uid"
			if scenario.foreign {
				job.UID = "replacement-uid"
			}
			job.Status.Conditions = []batchv1.JobCondition{{
				Type: scenario.condition, Status: corev1.ConditionTrue,
				Reason: "DeadlineExceeded", LastTransitionTime: metav1.NewTime(finished),
			}}
			var objects []runtime.Object
			if !scenario.missing {
				objects = append(objects, job)
			}
			db, mock, err := sqlmock.New()
			if err != nil {
				t.Fatal(err)
			}
			defer func() { _ = db.Close() }()
			beginSnapshot := func() {
				mock.ExpectBegin()
				mock.ExpectExec("SELECT set_config").WithArgs(id.TenantID).WillReturnResult(sqlmock.NewResult(0, 1))
			}
			expectRun := func() {
				beginSnapshot()
				mock.ExpectQuery("SELECT COALESCE").WithArgs(id.TenantID, id.RevisionID, id.OccurrenceKey, id.SourceUID, id.Namespace, id.SourceName).
					WillReturnRows(sqlmock.NewRows([]string{"id", "workflow_id", "phase", "finished", "source_mode"}).AddRow(id.RunID, 0, "Failed", finished, "kubernetes"))
				mock.ExpectCommit()
			}
			expectRun()
			beginSnapshot()
			mock.ExpectQuery("SELECT a.kubernetes_job_name,a.kubernetes_job_uid,a.attempt_number").
				WithArgs(id.TenantID, id.RunID, id.RevisionID, id.SourceUID, id.OccurrenceKey, id.RunUID).
				WillReturnRows(sqlmock.NewRows([]string{"job_name", "job_uid", "attempt"}).AddRow(job.Name, "bound-job-uid", 2))
			mock.ExpectCommit()
			if err := s.Register(id); err != nil {
				t.Fatal(err)
			}
			exit := Record{ID: "container-exit", Kind: "event", Stage: "completed", Attempt: 2, Text: "Container exited: Completed; exit code 0; signal 0"}
			if err := s.Append(id, []Record{exit}); err != nil {
				t.Fatal(err)
			}
			kube := kubefake.NewSimpleClientset(objects...)
			o := Observer{Kube: kube, Store: s, Repository: Repository{DB: db}, Namespaces: map[string]string{id.Namespace: id.TenantID}}
			if _, err := o.register(t.Context(), run); err != nil {
				t.Fatal(err)
			}
			wantEvent := scenario.condition == batchv1.JobFailed && !scenario.foreign && !scenario.missing
			if wantEvent {
				if err := kube.BatchV1().Jobs(id.Namespace).Delete(t.Context(), job.Name, metav1.DeleteOptions{}); err != nil {
					t.Fatal(err)
				}
				kube.ClearActions()
				now = finished.Add(time.Minute)
				expectRun()
				if _, err := o.register(t.Context(), run); err != nil {
					t.Fatal(err)
				}
				if len(kube.Actions()) != 0 {
					t.Fatal("already recorded Job failure was fetched again")
				}
				if err := s.Close(); err != nil {
					t.Fatal(err)
				}
				s, err = Open(dir, testLimits(&now))
				if err != nil {
					t.Fatal(err)
				}
			}
			page, err := s.Read(id, Query{Attempt: 2})
			if err != nil {
				t.Fatal(err)
			}
			var observedExit, observedFailure bool
			for _, row := range page.Records {
				observedExit = observedExit || row.ID == exit.ID
				if row.Text == "Kubernetes Job failed: DeadlineExceeded" {
					observedFailure = row.Stage == "completed" && row.Attempt == 2 && row.Time.Equal(finished)
				}
			}
			if !observedExit || observedFailure != wantEvent || page.Outcome != "Failed" || (wantEvent && page.State != "sealed") {
				t.Fatalf("unexpected retained outcome or evidence: %+v", page)
			}
			if err := mock.ExpectationsWereMet(); err != nil {
				t.Fatal(err)
			}
		})
	}
}
