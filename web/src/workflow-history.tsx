import { Flex, Heading, Table, Text } from '@radix-ui/themes';
import { useQuery } from '@tanstack/react-query';
import type { WorkflowRunDetail } from './api/m4';
import { withCredential } from './credential-requests';
import { Empty, PhaseBadge } from './components';
import { Facts, Raw } from './monitoring-ui';
import { M4Notice } from './m4-ui';
import { ReadOnlyWorkflowGraph } from './ReadOnlyWorkflowGraph';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { forwardState } from './monitoring-state';
import { useSession } from './session';
import { workspaceID } from './workspace';

import {
  hasPinnedGraph,
  stepsForTask,
  workflowDecisionReason,
  workflowOutcomeConflict,
} from './workflow-history-state';
const STEP_ACCESS_BATCH_SIZE = 32;
const MAX_STEP_ACCESS_PROBES = 64;

export function useWorkflowStepAccess(
  steps: WorkflowRunDetail['steps'] | undefined,
  enabled: boolean,
) {
  const { client, generation, identity, mode, targetTenant } = useSession();
  const tenant = workspaceID(identity, targetTenant);
  const group = identity?.group_id || '*';
  const ids = [...new Set(steps?.map((step) => String(step.id)))]
    .slice(0, MAX_STEP_ACCESS_PROBES)
    .sort();
  return useQuery({
    queryKey: ['workflow-step-access', generation, tenant, group, ids],
    enabled: enabled && mode === 'live' && !!client && !!tenant && ids.length > 0,
    queryFn: async () => {
      const denied = new Set<string>();
      for (let start = 0; start < ids.length; start += STEP_ACCESS_BATCH_SIZE) {
        const batch = ids.slice(start, start + STEP_ACCESS_BATCH_SIZE);
        const probes = batch.map((id) => ({
          action: 'instance:Get',
          resource: `orbitjob:${tenant}:${group}:instance/${id}`,
        }));
        const access = await withCredential(client!, () => client!.identity(probes, tenant));
        for (const [index, probe] of probes.entries()) {
          if (
            access.capabilities.some(
              ({ action, resource, allowed }) =>
                action === probe.action && resource === probe.resource && !allowed,
            )
          ) {
            denied.add(batch[index]);
          }
        }
      }
      return denied;
    },
  });
}

export function WorkflowStepLink({
  id,
  denied,
  inGraph = false,
}: {
  id: WorkflowRunDetail['steps'][number]['id'];
  denied: boolean;
  inGraph?: boolean;
}) {
  const location = useLocation();
  const label = inGraph ? `Step #${id}` : `#${id}`;
  return denied ? (
    <>
      {label}{' '}
      <Text size="1" color="gray">
        Run read access required
      </Text>
    </>
  ) : (
    <Link
      className="record-link"
      to={`/runs/${id}`}
      state={forwardState(location)}
      aria-label={inGraph ? `Step #${id} logs and attempts` : undefined}
    >
      {label}
    </Link>
  );
}

export function PinnedWorkflowGraph({
  run,
  deniedStepIds,
}: {
  run: WorkflowRunDetail;
  deniedStepIds: ReadonlySet<string> | undefined;
}) {
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const selected = params.get('task');
  const tasks = hasPinnedGraph(run) ? run.tasks! : [];
  const pinnedTaskNames = new Set(tasks.map(({ name }) => name));
  const task =
    tasks.find((candidate) => candidate.name === selected) ??
    tasks.find((candidate) => {
      const step = stepsForTask(run, candidate.name).at(-1);
      return (
        Boolean(step && ['Failed', 'ExecutionUnknown', 'CancelUnknown'].includes(step.phase)) ||
        run.task_decisions?.[candidate.name]?.reason === 'missing_job_reference'
      );
    }) ??
    tasks[0];
  const steps = task ? stepsForTask(run, task.name) : [];
  const decision = task ? run.task_decisions?.[task.name] : undefined;
  const snapshot = task && run.snapshot_version === 1 ? run.task_snapshots?.[task.name] : undefined;
  const jobRevision =
    snapshot?.source_uid && snapshot.name === task?.job_ref ? snapshot.revision_id : undefined;
  const decisions = Object.entries(run.task_decisions ?? {});
  function taskSelection(name: string) {
    const next = new URLSearchParams(params);
    next.set('task', name);
    return next;
  }
  function selectTask(name: string) {
    setParams(taskSelection(name), {
      replace: true,
      state: location.state,
      preventScrollReset: true,
    });
  }
  function recordedOutcome(name: string, includeSkipReason = false) {
    const skipped = run.task_decisions?.[name];
    if (skipped?.skipped)
      return includeSkipReason ? `Skipped (${workflowDecisionReason(skipped.reason)})` : 'Skipped';
    const step = stepsForTask(run, name).at(-1);
    return step ? <PhaseBadge phase={step.phase} /> : 'No recorded step';
  }
  return (
    <section aria-label="Pinned workflow history">
      <Flex gap="3" wrap="wrap" align="center">
        <Heading as="h2" size="3" weight="medium">
          Tasks in this run
        </Heading>
        <Text size="1" color="gray">
          Revision #{run.revision_id}
        </Text>
      </Flex>
      {workflowOutcomeConflict(run) && (
        <M4Notice title="Recorded outcome needs review">
          Task decisions conflict with the recorded success. Check the failed tasks to verify the
          outcome.
        </M4Notice>
      )}
      {decisions.some(([, decision]) => decision.reason === 'missing_job_reference') && (
        <M4Notice title="Job reference missing">
          A task’s ScheduledJob was unavailable. Check that the Job exists in the same namespace as
          this Workflow before starting a new run. This run did not complete successfully.
        </M4Notice>
      )}
      {!hasPinnedGraph(run) ? (
        <M4Notice title="Pinned task graph unavailable">
          {run.pinned_revision_available === false
            ? 'The pinned revision could not be loaded.'
            : 'A saved task graph is unavailable for this run.'}{' '}
          Recorded steps and decisions are available below.
        </M4Notice>
      ) : !task ? (
        <Empty title="No tasks in the pinned revision">
          The recorded revision returned an empty task list.
        </Empty>
      ) : (
        <div className="m4-task-workspace">
          <ReadOnlyWorkflowGraph
            tasks={tasks}
            selected={task.name}
            onSelect={selectTask}
            label="Pinned revision tasks"
            outcome={recordedOutcome}
          />
          <section className="m4-task-detail" aria-label="Selected pinned task">
            <Heading as="h3" size="3" weight="medium">
              {task.name}
            </Heading>
            <Facts
              rows={[
                ['Referenced Job', <code>{task.job_ref}</code>],
                ['Pinned Job revision', jobRevision === undefined ? null : `#${jobRevision}`],
                [
                  'Dependencies',
                  task.depends_on.length ? (
                    <ul className="m4-container-entries">
                      {task.depends_on.map((name) => (
                        <Flex
                          asChild
                          key={name}
                          gap="2"
                          justify="between"
                          align="center"
                          wrap="wrap"
                        >
                          <li>
                            {pinnedTaskNames.has(name) ? (
                              <Link
                                className="record-link"
                                to={{ search: `?${taskSelection(name)}` }}
                                state={location.state}
                                replace
                                preventScrollReset
                              >
                                {name}
                              </Link>
                            ) : (
                              <span>{name}</span>
                            )}
                            <Text size="1" color="gray">
                              {recordedOutcome(name, true)}
                            </Text>
                          </li>
                        </Flex>
                      ))}
                    </ul>
                  ) : (
                    'None'
                  ),
                ],
                [
                  'Recorded decision',
                  decision
                    ? decision.skipped
                      ? `Skipped (${workflowDecisionReason(decision.reason)})`
                      : 'Not skipped'
                    : 'No skip decision recorded',
                ],
                [
                  'Recorded step runs',
                  steps.length ? (
                    <ul className="m4-container-entries">
                      {steps.map((step) => (
                        <li key={String(step.id)}>
                          <WorkflowStepLink
                            id={step.id}
                            denied={deniedStepIds?.has(String(step.id)) ?? false}
                            inGraph
                          />{' '}
                          <PhaseBadge phase={step.phase} />
                          {step.attempt > 0 && (
                            <>
                              {' '}
                              · {step.attempt} {step.attempt === 1 ? 'attempt' : 'attempts'}
                            </>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    'No execution recorded for this task'
                  ),
                ],
                ['Rule combination', task.condition?.type ?? 'Unconditional'],
              ]}
            />
            {task.condition && <Raw value={task.condition} label="Pinned condition rules" />}
          </section>
        </div>
      )}
      <details className="m4-detail-disclosure" open={decisions.some(([, value]) => value.skipped)}>
        <summary>Task decisions</summary>
        {!decisions.length ? (
          <Text as="p" size="1" color="gray">
            {run.task_decisions === undefined
              ? 'Skip decisions are unavailable for this run.'
              : 'No skip decisions recorded.'}
          </Text>
        ) : (
          <Table.Root className="ledger-table m4-records" size="1">
            <Table.Header>
              <Table.Row>
                {['Task', 'Decision', 'Reason'].map((label) => (
                  <Table.ColumnHeaderCell key={label}>{label}</Table.ColumnHeaderCell>
                ))}
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {decisions.map(([name, value]) => (
                <Table.Row key={name}>
                  <Table.RowHeaderCell data-label="Task">{name}</Table.RowHeaderCell>
                  <Table.Cell data-label="Decision">
                    {value.skipped ? 'Skipped' : 'Not skipped'}
                  </Table.Cell>
                  <Table.Cell data-label="Reason">
                    {workflowDecisionReason(value.reason)}
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table.Root>
        )}
      </details>
    </section>
  );
}
