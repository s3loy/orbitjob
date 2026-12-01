package logarchive

import (
	"encoding/json"
	"errors"
	"testing"
	"time"

	"github.com/DATA-DOG/go-sqlmock"
	"github.com/google/uuid"
)

func TestDirectoryProjectionRestoresLateEvidenceProtectionAfterRestart(t *testing.T) {
	now := time.Now().UTC().Truncate(time.Second)
	dir := t.TempDir()
	s, err := Open(dir, testLimits(&now))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = s.Close() })
	id := identity(1)
	if err := s.Register(id); err != nil {
		t.Fatal(err)
	}
	change := func() directoryProjection {
		t.Helper()
		p := s.directoryChanges(128)
		if len(p) != 1 || p[0].identity != id {
			t.Fatalf("expected one projection for the durable archive: %+v", p)
		}
		return p[0]
	}
	s.acknowledgeDirectory(change())
	appendOutput := func(text string) {
		t.Helper()
		if err := s.Append(id, []Record{{ID: uuid.NewString(), Kind: "stdout", Text: text, Attempt: 1}}); err != nil {
			t.Fatal(err)
		}
	}
	appendOutput("active record\n")
	if got := s.directoryChanges(128); len(got) != 0 {
		t.Fatalf("ordinary active output caused a directory write: %+v", got)
	}
	completed := now
	if err := s.Complete(id, "Canceled", completed); err != nil {
		t.Fatal(err)
	}
	if err := s.Seal(id); err != nil {
		t.Fatal(err)
	}
	sealed := change()
	if sealed.state != "sealed" || !sealed.protected.Equal(now.Add(Retention)) {
		t.Fatalf("seal protection was not projected: %+v", sealed)
	}
	now = now.Add(time.Hour)
	appendOutput("late record\n")
	// An older SQL transaction must not acknowledge the newer PVC commit.
	s.acknowledgeDirectory(sealed)
	if p := change(); !p.protected.Equal(now.Add(Retention)) {
		t.Fatalf("new protection disappeared when acknowledging earlier work: %+v", p)
	}
	if err := s.Close(); err != nil {
		t.Fatal(err)
	}
	s, err = Open(dir, testLimits(&now))
	if err != nil {
		t.Fatal(err)
	}
	if p := change(); p.state != "sealed" || !p.completed.Equal(completed) || !p.protected.Equal(now.Add(Retention)) {
		t.Fatalf("restart lost unprojected retention or terminal state: %+v", p)
	}
	page, err := s.Read(id, Query{Search: "late record"})
	if err != nil || len(page.Records) != 1 || page.Records[0].Text != "late record\n" || page.Outcome != "Canceled" {
		t.Fatalf("late output or canceled outcome absent after restart: %+v / %v", page, err)
	}
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = db.Close() }()
	o := Observer{Store: s, Repository: Repository{DB: db}}
	writeErr := errors.New("temporary test write failure")
	mock.ExpectBegin().WillReturnError(writeErr)
	if err := o.flushDirectory(t.Context()); !errors.Is(err, writeErr) {
		t.Fatalf("projection write failure was not returned: %v", err)
	}
	mock.ExpectBegin()
	mock.ExpectExec("SELECT set_config").WithArgs(id.TenantID).WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectExec("INSERT INTO execution_log_archives").WithArgs(id.TenantID, id.Key(), id.RunID, id.FunctionID, nil, sqlmock.AnyArg(), "sealed", now.Add(Retention), completed).WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectCommit()
	if err := o.flushDirectory(t.Context()); err != nil {
		t.Fatal(err)
	}
	if err := o.flushDirectory(t.Context()); err != nil {
		t.Fatalf("settled archive produced idle directory work: %v", err)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestDirectoryMaintenanceDeletesSealedArchiveWithoutJobRun(t *testing.T) {
	now := time.Now().UTC().Truncate(time.Second)
	s := openTest(t, &now)
	id := identity(2)
	if err := s.Register(id); err != nil {
		t.Fatal(err)
	}
	if err := s.Append(id, []Record{{ID: uuid.NewString(), Kind: "stdout", Text: "retained before explicit deletion", Attempt: 1}}); err != nil {
		t.Fatal(err)
	}
	if err := s.Complete(id, "Canceled", now); err != nil {
		t.Fatal(err)
	}
	if err := s.Seal(id); err != nil {
		t.Fatal(err)
	}
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = db.Close() }()
	data, err := json.Marshal(id)
	if err != nil {
		t.Fatal(err)
	}
	mock.ExpectBegin()
	mock.ExpectExec("SELECT set_config").WithArgs(id.TenantID).WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectQuery("SELECT identity_json,cleanup_requested_at IS NOT NULL FROM execution_log_archives").WithArgs(id.TenantID).
		WillReturnRows(sqlmock.NewRows([]string{"identity_json", "manual"}).AddRow(data, true))
	mock.ExpectCommit()
	mock.ExpectBegin()
	mock.ExpectExec("SELECT set_config").WithArgs(id.TenantID).WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectExec("INSERT INTO execution_log_archives").WithArgs(id.TenantID, id.Key(), id.RunID, id.FunctionID, nil, sqlmock.AnyArg(), "deleted", now.Add(Retention), now).WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectCommit()
	o := Observer{Store: s, Repository: Repository{DB: db}}
	if err := o.maintainDirectory(t.Context(), id.TenantID); err != nil {
		t.Fatal(err)
	}
	page, err := s.Read(id, Query{})
	if err != nil || page.State != "deleted" || page.Outcome != "Canceled" || len(page.Records) != 0 {
		t.Fatalf("cleanup lost the terminal summary or retained explicit-delete data: %+v / %v", page, err)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}
