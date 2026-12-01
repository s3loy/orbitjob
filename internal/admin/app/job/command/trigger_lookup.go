package command

import (
	"context"
	"strings"

	"orbitjob/internal/domain/resource"
	"orbitjob/internal/domain/validation"
)

type JobTriggerEvidence struct {
	TenantID      string
	RevisionID    int64
	SourceUID     string
	OccurrenceKey string
	ActorID       string
}

type jobTriggerEvidenceReader interface {
	HasJobTrigger(ctx context.Context, evidence JobTriggerEvidence) (bool, error)
}

// TriggerLookup reads the ledger only. Recovery never publishes a JobRun.
type TriggerLookup struct {
	reader jobTriggerEvidenceReader
}

func NewTriggerLookup(reader jobTriggerEvidenceReader) *TriggerLookup {
	return &TriggerLookup{reader: reader}
}

type TriggerLookupResult struct {
	RevisionID    int64  `json:"revision_id"`
	SourceUID     string `json:"source_uid"`
	OccurrenceKey string `json:"occurrence_key"`
}

func (uc *TriggerLookup) Get(ctx context.Context, in TriggerInput, sourceUID string) (TriggerLookupResult, error) {
	input, err := normalizeTriggerInput(in)
	if err != nil {
		return TriggerLookupResult{}, err
	}
	if input.IdempotencyKey == "" {
		return TriggerLookupResult{}, validation.New("idempotency_key", "the original request key is required")
	}
	if sourceUID == "" || len(sourceUID) > 256 || strings.TrimSpace(sourceUID) != sourceUID || strings.ContainsRune(sourceUID, '\x00') {
		return TriggerLookupResult{}, validation.New("source_uid", "use the source UID from the original Job revision")
	}
	occurrence, err := manualOccurrenceKey(input, sourceUID)
	if err != nil {
		return TriggerLookupResult{}, err
	}
	found, err := uc.reader.HasJobTrigger(ctx, JobTriggerEvidence{
		TenantID: input.TenantID, RevisionID: input.JobID, SourceUID: sourceUID,
		OccurrenceKey: occurrence, ActorID: input.ActorID,
	})
	if err != nil {
		return TriggerLookupResult{}, err
	}
	if !found {
		return TriggerLookupResult{}, &resource.NotFoundError{Resource: "retained trigger", ID: input.JobID}
	}
	return TriggerLookupResult{RevisionID: input.JobID, SourceUID: sourceUID, OccurrenceKey: occurrence}, nil
}
