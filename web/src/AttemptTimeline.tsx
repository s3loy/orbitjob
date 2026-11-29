import './job-run-workspace.css';
import { AttemptLogs } from './AttemptLogs';
import { when } from './format';
import { Box, Button, Flex, Heading, Text, Tooltip } from '@radix-ui/themes';
import type { RunDetail } from './api/contracts';
import { PhaseBadge } from './components';
import { attemptTiming, duration, timelineModel } from './timeline';
const clock = (value: number) =>
  new Date(value).toLocaleTimeString(undefined, {
    hour12: false,
    timeZone: 'UTC',
    timeZoneName: 'short',
  });

export function AttemptTimeline({
  run,
  attempt,
  onAttempt,
  onViewArchive,
  showContainerLogs = true,
}: {
  run: RunDetail;
  attempt: number;
  onAttempt(number: number): void;
  onViewArchive?(number: number): void;
  showContainerLogs?: boolean;
}) {
  const model = timelineModel(run);
  const latest = model.attempts.at(-1);
  const selected = attempt
    ? model.attempts.find((record) => record.attempt_number === attempt)
    : latest;
  if (!selected)
    return (
      <Box id="attempt-diagnostics" className="empty-state" tabIndex={-1}>
        <Heading as="h2" size="3" weight="medium">
          {attempt ? `Attempt ${attempt} details unavailable` : 'No attempt recorded yet'}
        </Heading>
        <Text as="p" size="2" color="gray" mt="2">
          {attempt
            ? 'This Attempt is absent from the recorded timeline.'
            : 'Refresh to check whether this run has started an attempt.'}
        </Text>
        {attempt > 0 && model.attempts.length > 0 && (
          <Button variant="outline" size="1" mt="3" onClick={() => onAttempt(0)}>
            Show latest recorded attempt
          </Button>
        )}
      </Box>
    );
  const recovery =
    run.phase === 'Succeeded' &&
    selected.phase === 'Failed' &&
    latest?.phase === 'Succeeded' &&
    latest.attempt_number === run.attempt &&
    latest.attempt_number > selected.attempt_number
      ? latest
      : undefined;
  const timing = attemptTiming(selected, run.updated_at);
  return (
    <>
      <section
        id="attempt-diagnostics"
        tabIndex={-1}
        className="attempt-evidence run-attempt-evidence"
        aria-label="Selected attempt evidence"
      >
        <Flex justify="between" align="center" gap="3">
          <Heading as="h2" size="3" weight="medium">
            Attempt {selected.attempt_number}
          </Heading>
          <Flex align="center" gap="3">
            {onViewArchive && (
              <Button
                size="1"
                variant="outline"
                onClick={() => onViewArchive(selected.attempt_number)}
              >
                View retained output
              </Button>
            )}
            <PhaseBadge phase={selected.phase} />
          </Flex>
        </Flex>
        {recovery && (
          <Flex className="operation-notice" gap="3" mt="3" align="center" wrap="wrap">
            <Text as="p" size="2">
              <strong>Run succeeded on Attempt {recovery.attempt_number}.</strong>
              {recovery.completed_at && (
                <>
                  {' '}
                  That Attempt completed at{' '}
                  <time dateTime={recovery.completed_at}>{when(recovery.completed_at, 'UTC')}</time>
                  .
                </>
              )}
            </Text>
            <Button
              size="1"
              variant="outline"
              color="gray"
              onClick={(event) => {
                event.currentTarget.closest<HTMLElement>('section')?.focus({ preventScroll: true });
                onAttempt(recovery.attempt_number);
              }}
            >
              Inspect successful Attempt
            </Button>
          </Flex>
        )}
        {model.attempts.length > 1 && (
          <label className="run-attempt-picker">
            <span>Inspect attempt</span>
            <select
              aria-label="Inspect attempt"
              value={selected.attempt_number}
              onChange={(event) => onAttempt(Number(event.target.value))}
            >
              {model.attempts.map((attempt) => (
                <option key={String(attempt.id)} value={attempt.attempt_number}>
                  Attempt {attempt.attempt_number} ({attempt.phase})
                </option>
              ))}
            </select>
          </label>
        )}
        {selected.execution_unknown_since && (
          <Text as="p" size="2" color="gray" mt="2" role="status">
            Execution uncertain since {when(selected.execution_unknown_since, 'UTC')}.
            {selected.execution_unknown_reason
              ? ` Reason: ${selected.execution_unknown_reason}.`
              : ''}{' '}
            Missing workload evidence does not confirm termination.
          </Text>
        )}
        <Text as="p" size="1" color="gray" mt="3">
          Attempt timing includes dispatch and container setup.
          {onViewArchive &&
            ' In retained output, check Scheduling and preparation and Exit result for evidence of how the attempt progressed.'}
        </Text>
        <div className="attempt-facts">
          <div>
            <label>Attempt start</label>
            {when(selected.started_at, 'UTC')}
          </div>
          <div>
            <label>Attempt end</label>
            {when(selected.completed_at, 'UTC')}
          </div>
          <div>
            <label>{timing?.active ? 'Attempt elapsed at observation' : 'Attempt duration'}</label>
            {timing ? duration(timing.duration) : 'Not recorded'}
          </div>
          <div>
            <label>Worker nodes</label>
            {selected.worker_nodes?.length ? (
              <span className="mono">{selected.worker_nodes.join(', ')}</span>
            ) : selected.completed_at ? (
              'Not recorded'
            ) : (
              'Awaiting recorded evidence'
            )}
          </div>
        </div>
        <details>
          <summary>Resource identity</summary>
          <dl className="definition-list">
            <dt>Kubernetes Job</dt>
            <dd className="mono">{selected.kubernetes_job_name || 'Not recorded'}</dd>
            <dt>Job UID</dt>
            <dd className="mono">{selected.kubernetes_job_uid || 'Not recorded'}</dd>
            <dt>Resource version</dt>
            <dd className="mono">{selected.observed_resource_version || 'Not recorded'}</dd>
            <dt>Original Run UID</dt>
            <dd className="mono">{selected.owner_run_uid || 'Not recorded'}</dd>
          </dl>
        </details>
      </section>
      {showContainerLogs && (
        <AttemptLogs
          key={String(selected.id)}
          parent={{ kind: 'instance', run: String(run.id) }}
          attempt={selected.attempt_number}
        />
      )}
      {model.attempts.length > 1 && (
        <div className="run-attempt-timing">
          <section aria-label="Attempt timeline">
            <Flex justify="between" align="center" wrap="wrap" gap="3">
              <Heading as="h2" size="3" weight="medium">
                Attempts
              </Heading>
              {model.start !== null && model.end !== null && (
                <Text size="1" color="gray">
                  Recorded span: {duration(model.end - model.start)}
                </Text>
              )}
            </Flex>
            <div className="attempt-timeline">
              {model.attempts.map((attempt) => {
                const span = model.spans.find((span) => span.attempt === attempt);
                return (
                  <div className="timeline-lane" key={String(attempt.id)}>
                    <Button
                      className="lane-label"
                      variant="ghost"
                      color="gray"
                      aria-pressed={selected.attempt_number === attempt.attempt_number}
                      onClick={() => onAttempt(attempt.attempt_number)}
                    >
                      <span>
                        Attempt {attempt.attempt_number}
                        <span className="lane-phase">{attempt.phase}</span>
                      </span>
                    </Button>
                    {span ? (
                      <div className="timeline-track">
                        <Tooltip
                          content={`${when(attempt.started_at, 'UTC')} to ${when(attempt.completed_at, 'UTC')}${span.active ? ', active at last observation' : ''}`}
                        >
                          <Button
                            className={`timeline-span ${span.active ? 'ongoing' : ''} ${attempt.phase === 'Failed' ? 'is-failed' : ''}`}
                            size="1"
                            color={
                              attempt.phase === 'Failed'
                                ? 'red'
                                : attempt.phase === 'Succeeded'
                                  ? 'green'
                                  : 'gray'
                            }
                            variant={
                              selected.attempt_number === attempt.attempt_number ? 'solid' : 'soft'
                            }
                            style={{ left: `${span.left}%`, width: `${span.width}%` }}
                            aria-label={`Attempt ${attempt.attempt_number}, ${attempt.phase}, ${duration(span.duration)}${span.active ? ' observed' : ''}`}
                            aria-pressed={selected.attempt_number === attempt.attempt_number}
                            onClick={() => onAttempt(attempt.attempt_number)}
                          >
                            {span.width > 9 ? (
                              duration(span.duration)
                            ) : (
                              <span className="sr-only">{duration(span.duration)}</span>
                            )}
                          </Button>
                        </Tooltip>
                      </div>
                    ) : (
                      <Text size="1" color="gray">
                        Timing not recorded
                      </Text>
                    )}
                  </div>
                );
              })}
              {model.start !== null && model.end !== null && (
                <div className="timeline-axis">
                  <span>{clock(model.start)}</span>
                  <span>{clock(model.start + (model.end - model.start) / 2)}</span>
                  <span>{clock(model.end)}</span>
                </div>
              )}
              {model.gaps.map((gap) => (
                <Text as="p" size="1" color="gray" key={gap.to} className="timeline-gap">
                  {duration(Math.abs(gap.milliseconds))} {gap.milliseconds < 0 ? 'overlap' : 'gap'}{' '}
                  between attempts {gap.from} and {gap.to}.
                </Text>
              ))}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
