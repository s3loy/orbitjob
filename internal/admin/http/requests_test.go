package http

import (
	"testing"

	"orbitjob/internal/platform/scan"
)

func TestListJobsRequest_ToListInput(t *testing.T) {
	req := ListJobsRequest{
		TenantID: requestFixtureIdentityTenantID,
		Schedule: "with",
		Limit:    20,
		Offset:   40,
	}

	got := req.ToListInput()

	if got.TenantID != req.TenantID {
		t.Fatalf("expected tenant_id=%q, got %q", req.TenantID, got.TenantID)
	}
	if got.Limit != req.Limit {
		t.Fatalf("expected limit=%d, got %d", req.Limit, got.Limit)
	}
	if got.Schedule != req.Schedule {
		t.Fatalf("expected schedule=%q, got %q", req.Schedule, got.Schedule)
	}
	if got.Offset != req.Offset {
		t.Fatalf("expected offset=%d, got %d", req.Offset, got.Offset)
	}
}

func TestGetJobRequest_ToGetInput(t *testing.T) {
	req := GetJobRequest{
		ID:       42,
		TenantID: requestFixtureIdentityTenantID,
	}

	got := req.ToGetInput()

	if got.ID != req.ID {
		t.Fatalf("expected id=%d, got %d", req.ID, got.ID)
	}
	if got.TenantID != req.TenantID {
		t.Fatalf("expected tenant_id=%q, got %q", req.TenantID, got.TenantID)
	}
}

var requestFixtureIdentityTenantID = scan.GenerateID()
