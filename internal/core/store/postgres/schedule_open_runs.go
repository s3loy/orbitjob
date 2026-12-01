package postgres

import (
	"context"
	"database/sql"

	"github.com/lib/pq"

	"orbitjob/internal/core/domain/jobrun"
)

const scheduleOpenRunsSQL = `
SELECT source_uid, id, revision_id, occurrence_key, phase, scheduled_for, trigger, actor
FROM job_run_control_plane
WHERE tenant_id=$1 AND source_uid=ANY($2) AND phase <> ALL($3)
ORDER BY source_uid, id`

// OpenRunsForSources lists nonterminal runs for the scheduler's active-source
// snapshot in one tenant-scoped read. Repair still uses each run's pinned revision.
func (r *ControlPlaneRepository) OpenRunsForSources(ctx context.Context, tenantID string, sourceUIDs []string) (map[string][]jobrun.OpenRun, error) {
	if len(sourceUIDs) == 0 {
		return nil, nil
	}
	bySource := make(map[string][]jobrun.OpenRun)
	err := r.WithTenantTransaction(ctx, tenantID, func(ctx context.Context, tx *sql.Tx) error {
		rows, err := tx.QueryContext(ctx, scheduleOpenRunsSQL, tenantID, pq.Array(sourceUIDs), pq.Array(terminalPhases()))
		if err != nil {
			return err
		}
		defer func() { _ = rows.Close() }()
		for rows.Next() {
			var sourceUID string
			var run jobrun.OpenRun
			var scheduledFor sql.NullTime
			if err := rows.Scan(&sourceUID, &run.ID, &run.RevisionID, &run.OccurrenceKey, &run.Phase, &scheduledFor, &run.Trigger, &run.Actor); err != nil {
				return err
			}
			run.ScheduledFor = scheduledFor.Time
			bySource[sourceUID] = append(bySource[sourceUID], run)
		}
		return rows.Err()
	})
	if err != nil {
		return nil, err
	}
	return bySource, nil
}
