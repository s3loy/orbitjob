import { Heading, Text } from '@radix-ui/themes';
import { Facts } from './monitoring-ui';
import type { Definition, DefinitionKind, DefinitionResult } from './api/definitions';
import {
  definitionPolicyLabel as policy,
  definitionSummary,
  reviewJobChanges,
} from './definition-summary';
import { useSession } from './session';
import { JobCalendarTimes } from './JobCalendarTimes';

function executionPolicies(summary: ReturnType<typeof definitionSummary>): [string, string][] {
  return [
    ['Timeout', summary.timeout === '0' ? 'No deadline' : `${summary.timeout} seconds`],
    ['Concurrent runs', policy(summary.concurrency)],
  ];
}

export function DefinitionReview({
  kind,
  namespace,
  name,
  spec,
  savedWorkflowSpec,
  showSaveNotice = true,
}: {
  kind: DefinitionKind;
  namespace: string;
  name: string;
  spec: string;
  savedWorkflowSpec?: string;
  showSaveNotice?: boolean;
}) {
  const { mode } = useSession();
  let summary: ReturnType<typeof definitionSummary>;
  try {
    summary = definitionSummary(kind, spec);
  } catch {
    return (
      <Text as="p" size="2">
        Correct the advanced JSON to review the configuration.
      </Text>
    );
  }
  const retention = (count: string) => (count === '0' ? 'Default' : count);
  const tasksByJob = new Map<string, Set<string>>();
  for (const { name: task, job } of summary.tasks) {
    if (!task || !job) continue;
    const references = tasksByJob.get(job) ?? new Set<string>();
    references.add(task);
    tasksByJob.set(job, references);
  }
  const sharedJobs = [...tasksByJob].filter(([, tasks]) => tasks.size > 1);
  return (
    <section className="definition-summary" aria-label="Workload save summary">
      <Facts
        rows={[
          ['Name', name],
          ['Namespace', namespace],
          ['Schedule', summary.schedule],
          ...(summary.timeZone ? ([['Time zone', summary.timeZone]] as [string, string][]) : []),
          ['Starts', summary.starts],
        ]}
      />
      {kind === 'jobs' ? (
        <section>
          <Heading as="h3" size="2" weight="medium">
            Container
          </Heading>
          <Facts
            rows={[
              ['Image', <code>{summary.image}</code>],
              [
                'Command',
                summary.command.length ? (
                  <Entries entries={summary.command} label="Command entries" />
                ) : (
                  'Image default'
                ),
              ],
              [
                'Arguments',
                summary.args.length ? (
                  <Entries entries={summary.args} label="Argument entries" />
                ) : (
                  'None configured'
                ),
              ],
            ]}
          />
          {summary.resourceFields.length > 0 && <Facts rows={summary.resourceFields} />}
        </section>
      ) : (
        <section>
          <Heading as="h3" size="2" weight="medium">
            Tasks
          </Heading>
          <ol className="workflow-review-tasks">
            {summary.tasks.map((task, index) => (
              <li key={index}>
                <strong>{task.name || 'Not configured'}</strong>
                <span>
                  Job <code>{task.job || 'Not configured'}</code>
                </span>
                <span>
                  {task.dependencies.length
                    ? `Starts after ${task.dependencies.join(', ')}`
                    : 'Starts independently'}
                  {task.conditional ? ', if its conditions are met' : ''}
                </span>
              </li>
            ))}
          </ol>
          {sharedJobs.length > 0 && (
            <section aria-label="Jobs referenced by multiple tasks">
              <Heading as="h3" size="2" weight="medium">
                Jobs referenced by multiple tasks
              </Heading>
              <Text as="p" size="2" mb="2">
                Each task is evaluated separately. If several tasks run, each has its own execution
                of the Job.
              </Text>
              <ul className="workflow-review-tasks">
                {sharedJobs.map(([job, tasks]) => (
                  <li key={job}>
                    <code>{job}</code>
                    <span>{[...tasks].join(', ')}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </section>
      )}
      {kind === 'workflows' && savedWorkflowSpec && (
        <WorkflowRunPolicyChanges saved={savedWorkflowSpec} proposed={summary} />
      )}
      <details className="advanced-details review-policies">
        <summary>Run policies</summary>
        <Facts
          rows={[
            ...executionPolicies(summary),
            ...(kind === 'jobs'
              ? ([
                  ['Missed starts', policy(summary.misfire)],
                  ['Maximum attempts', summary.attempts],
                  ['Kubernetes Job backoff limit', policy(summary.backoff)],
                  ['Safe to repeat', summary.retrySafe ? 'Yes' : 'No'],
                ] as [string, string][])
              : ([['On task failure', policy(summary.failure)]] as [string, string][])),
            ['Successful runs retained', retention(summary.successfulHistory)],
            ['Failed runs retained', retention(summary.failedHistory)],
          ]}
        />
      </details>
      {showSaveNotice && mode !== 'demo' && (
        <Text as="p" size="2" color="gray">
          {summary.starts.includes('paused') || summary.starts.includes('suspended')
            ? 'Saving keeps these start restrictions.'
            : summary.schedule === 'Manual only'
              ? 'Saving a manual workload does not run it.'
              : 'The schedule can start future runs when the saved version is ready.'}
        </Text>
      )}
    </section>
  );
}

function WorkflowRunPolicyChanges({
  saved,
  proposed,
}: {
  saved: string;
  proposed: ReturnType<typeof definitionSummary>;
}) {
  let baseline: ReturnType<typeof definitionSummary>;
  try {
    baseline = definitionSummary('workflows', saved);
  } catch {
    return null;
  }
  const savedPolicies = new Map([
    ...executionPolicies(baseline),
    ['On task failure', policy(baseline.failure)],
  ]);
  const proposedPolicies = [
    ...executionPolicies(proposed),
    ['On task failure', policy(proposed.failure)] as const,
  ];
  const changes = proposedPolicies.filter(([label, value]) => savedPolicies.get(label) !== value);
  if (!changes.length) return null;
  return (
    <section className="job-definition-changes" aria-label="Workflow execution policy changes">
      <Heading as="h3" size="2" weight="medium" mb="2">
        Execution policy changes
      </Heading>
      <table>
        <thead>
          <tr>
            <th scope="col">Policy</th>
            <th scope="col">Saved value</th>
            <th scope="col">Proposed value</th>
          </tr>
        </thead>
        <tbody>
          {changes.map(([label, value]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td>{savedPolicies.get(label)}</td>
              <td>{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export function CheckedJobSchedule({ checked }: { checked: DefinitionResult }) {
  let schedule: string;
  try {
    schedule = definitionSummary('jobs', checked.spec_json).schedule;
  } catch {
    return null;
  }
  if (schedule === 'Manual only') return null;

  const preview = checked.schedule_preview;
  return (
    <section className="schedule-preview" aria-label="Checked schedule times">
      <Heading as="h3" size="2" mb="2">
        Checked schedule times
      </Heading>
      {preview ? (
        <JobCalendarTimes preview={preview} />
      ) : (
        <Text as="p" size="2" color="gray">
          Upcoming times are unavailable for this check.
        </Text>
      )}
    </section>
  );
}

export function JobDefinitionChanges({ saved, spec }: { saved: Definition; spec: string }) {
  let review: ReturnType<typeof reviewJobChanges>;
  try {
    review = reviewJobChanges(saved.spec_json, spec);
  } catch {
    return (
      <Text as="p" size="2">
        Correct the advanced JSON to compare it with the saved configuration.
      </Text>
    );
  }
  return (
    <section
      className="definition-summary job-definition-changes"
      aria-label="Job configuration changes"
    >
      <Text as="p" size="2" color="gray" mb="3">
        {saved.resource_version ? (
          <>
            Based on saved resource version <code>{saved.resource_version}</code>.
          </>
        ) : (
          'Based on the saved configuration loaded into this editor.'
        )}
      </Text>
      {review.changes.length ? (
        <table>
          <thead>
            <tr>
              <th scope="col">Field</th>
              <th scope="col">Saved value</th>
              <th scope="col">Proposed value</th>
            </tr>
          </thead>
          <tbody>
            {review.changes.map(({ label, previous, current }) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td>
                  {Array.isArray(previous) ? (
                    <Entries entries={previous} label={`Saved ${label.toLowerCase()}`} />
                  ) : (
                    previous
                  )}
                </td>
                <td>
                  {Array.isArray(current) ? (
                    <Entries entries={current} label={`Proposed ${label.toLowerCase()}`} />
                  ) : (
                    current
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <Text as="p" size="2">
          {review.sameSpec
            ? 'This configuration matches the saved version.'
            : 'No change is shown in the main Job fields. Review the advanced configuration before saving.'}
        </Text>
      )}
    </section>
  );
}

function Entries({ entries, label }: { entries: string[]; label: string }) {
  return (
    <ol className="review-entries" aria-label={label}>
      {entries.map((entry, index) => (
        <li key={index}>
          <code>{entry || '""'}</code>
        </li>
      ))}
    </ol>
  );
}
