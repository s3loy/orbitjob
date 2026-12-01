import '../job-run-workspace.css';
import { when } from '../format';
import { Box, Button, Flex, Select, Table, Tabs, Text, TextField, Tooltip } from '@radix-ui/themes';
import { RefreshCw, Search } from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { forwardState, useBack } from '../monitoring-state';
import { Back } from '../monitoring-ui';
import { workloadOrigin } from '../workload-origin';
import { pageLimit, pageLimitParams, pageOffset, pageParams } from '../list-state';
import { useSession } from '../session';
import { Empty, ErrorState, Loading, PageHeading, Paging, RunTable } from '../components';
import { TriggerAction } from './TriggerAction';
import { useAdministrationAuthenticationError } from '../administration-state';
import { withCredential } from '../credential-requests';
import { SourceControlPanel } from '../SourceControlPanel';
import { jobCreationNeedsNamespace } from '../job-creation';
import { JobCreationUnavailable } from '../JobCreationUnavailable';
import { CopyWorkspaceLink, WorkspaceLinkGuard } from '../SharedWorkspaceLink';
import type { RunDetail } from '../api/contracts';
import { queryWindow, queryWindowParams } from '../api/query-window';
import { HistoryWindow } from '../HistoryWindow';
import { jobScheduleParts } from '../schedule-generator';
import { JobCalendarTimes } from '../JobCalendarTimes';
import { ExecutionResourcesSummary } from '../ExecutionResourcesFields';

const concurrencyLabels = new Map([
  ['Allow', 'Allow overlapping runs'],
  ['Forbid', 'Prevent overlapping runs'],
  ['Replace', 'Stop earlier runs for scheduled starts'],
]);
const missedStartLabels = new Map([
  ['Skip', 'Skip missed starts'],
  ['FireOnce', 'Run once after a missed start'],
  ['CatchUpBounded', 'Catch up within the limit'],
]);

export function Jobs() {
  const location = useLocation();
  const { client, generation, identity, mode } = useSession();
  const rejected = useAdministrationAuthenticationError(client);
  const needsNamespace = jobCreationNeedsNamespace(mode, identity);
  const [params, setParams] = useSearchParams();
  const pendingParams = useRef(params);
  useLayoutEffect(() => {
    pendingParams.current = params;
  }, [params]);
  const limit = pageLimit(params);
  const offset = pageOffset(params);
  const search = params.get('search') ?? '';
  const namespace = params.get('namespace') || '';
  const scheduleParam = params.get('schedule');
  const schedule =
    scheduleParam === 'with' || scheduleParam === 'without' ? scheduleParam : undefined;
  const scheduleSupport = useQuery({
    queryKey: ['job-schedule-filter-support', generation],
    queryFn: () => client!.supportsJobScheduleFilter(),
    enabled: !rejected && !!client,
    staleTime: Infinity,
    retry: false,
  });
  function filter(name: string, value: string) {
    // Router updates can share one render; compose input changes until the URL commits.
    const next = new URLSearchParams(pendingParams.current);
    next.delete('offset');
    next.delete('page');
    if (value) next.set(name, value);
    else next.delete(name);
    pendingParams.current = next;
    setParams(next, { replace: true });
  }
  const query = useQuery({
    queryKey: ['jobs', generation, offset, limit, search, namespace, schedule],
    queryFn: () =>
      withCredential(client!, () => client!.jobs(offset, search, { namespace, schedule, limit })),
    enabled: !rejected && (!schedule || scheduleSupport.data === true),
  });
  const items = query.data ?? [];
  const hasFilters = Boolean(search || namespace || schedule);
  const clearFilters = () => {
    const next = new URLSearchParams(pendingParams.current);
    ['search', 'namespace', 'schedule', 'offset', 'page'].forEach((key) => next.delete(key));
    pendingParams.current = next;
    setParams(next, { replace: true, state: location.state });
  };
  if (rejected)
    return (
      <>
        <PageHeading title="Jobs" />
        <ErrorState error={rejected} />
      </>
    );
  return (
    <div className="jobs-list">
      <PageHeading
        title="Jobs"
        action={
          <Flex className="jobs-heading-actions" gap="2" wrap="wrap">
            <Button
              size="1"
              variant="outline"
              color="gray"
              disabled={query.isFetching || (!!schedule && scheduleSupport.data !== true)}
              onClick={() => void query.refetch()}
            >
              <RefreshCw size={16} aria-hidden />
              Refresh
            </Button>
            {!needsNamespace && (
              <Button asChild size="1">
                <Link to="/manifests/job" state={forwardState(location)}>
                  Create a job
                </Link>
              </Button>
            )}
          </Flex>
        }
      />
      {needsNamespace && <JobCreationUnavailable />}
      <div className="jobs-filters" data-schedule-filter={scheduleSupport.data === true}>
        <div>
          <label htmlFor="jobs-search">Search jobs</label>
          <TextField.Root
            id="jobs-search"
            size="2"
            maxLength={128}
            value={search}
            onChange={(event) => filter('search', event.target.value)}
          >
            <TextField.Slot>
              <Search size={16} aria-hidden />
            </TextField.Slot>
          </TextField.Root>
        </div>
        <div>
          <label htmlFor="jobs-namespace">Namespace</label>
          <TextField.Root
            id="jobs-namespace"
            size="2"
            placeholder="All namespaces"
            value={namespace}
            onChange={(event) => filter('namespace', event.target.value)}
          />
        </div>
        {scheduleSupport.data === true && (
          <div className="job-schedule-filter">
            <label id="jobs-schedule-label">Schedule</label>
            <Select.Root
              value={schedule ?? 'all'}
              onValueChange={(value) => filter('schedule', value === 'all' ? '' : value)}
            >
              <Select.Trigger aria-labelledby="jobs-schedule-label" />
              <Select.Content>
                <Select.Item value="all">All jobs</Select.Item>
                <Select.Item value="with">With schedule</Select.Item>
                <Select.Item value="without">Without schedule</Select.Item>
              </Select.Content>
            </Select.Root>
          </div>
        )}
      </div>
      {schedule && scheduleSupport.error ? (
        <ErrorState error={scheduleSupport.error} retry={() => void scheduleSupport.refetch()} />
      ) : schedule && scheduleSupport.data === false ? (
        <Empty title="Schedule filter unavailable">
          <Text as="p" size="2" color="gray">
            This server cannot filter jobs by schedule.
          </Text>
          <Button size="1" variant="outline" mt="3" onClick={() => filter('schedule', '')}>
            Show jobs without this filter
          </Button>
        </Empty>
      ) : query.isPending ? (
        <Loading />
      ) : query.error ? (
        <ErrorState error={query.error} retry={() => void query.refetch()} />
      ) : !items.length ? (
        <Empty title={hasFilters ? 'No matching jobs' : 'No jobs yet'}>
          {hasFilters ? (
            <>
              <Text as="p" size="2" color="gray">
                Change or clear the filters.
              </Text>
              <Button size="1" variant="outline" mt="3" onClick={clearFilters}>
                Clear filters
              </Button>
            </>
          ) : !needsNamespace ? (
            <>
              <Text as="p" size="2" color="gray" mb="3">
                Create a job to run a container on a schedule or when needed.
              </Text>
              <Button asChild size="2">
                <Link to="/manifests/job" state={forwardState(location)}>
                  Create your first job
                </Link>
              </Button>
            </>
          ) : null}
        </Empty>
      ) : (
        <Table.Root className="ledger-table jobs-table" size="1">
          <Table.Header>
            <Table.Row>
              <Table.ColumnHeaderCell className="job-name-col">Job</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell className="hide-mobile">Schedule</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell className="job-mode-col">Run mode</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell className="hide-tablet">
                Overlapping runs
              </Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell className="job-action-col">Action</Table.ColumnHeaderCell>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {items.map((job) => {
              const origin = workloadOrigin(job);
              const schedule = job.schedule_summary || job.schedule;
              return (
                <Table.Row key={String(job.id)}>
                  <Table.RowHeaderCell>
                    <Link
                      className="record-link"
                      to={origin.to || `/jobs/${job.id}`}
                      state={forwardState(location)}
                    >
                      {job.name}
                    </Link>
                    <Text as="p" size="1" color="gray">
                      {job.namespace}
                    </Text>
                  </Table.RowHeaderCell>
                  <Table.Cell className="hide-mobile">
                    <Tooltip content={job.schedule || 'No automatic schedule'}>
                      <Text className="job-schedule" size="2">
                        {schedule || 'Manual only'}
                      </Text>
                    </Tooltip>
                  </Table.Cell>
                  <Table.Cell>
                    <span className={`job-mode${job.suspend ? ' is-paused' : ''}`}>
                      {origin.actionable
                        ? job.suspend
                          ? 'Paused'
                          : job.schedule
                            ? 'Scheduled'
                            : 'Manual'
                        : origin.label}
                    </span>
                    {job.schedule && (
                      <span className="job-schedule compact-schedule">{schedule}</span>
                    )}
                  </Table.Cell>
                  <Table.Cell className="hide-tablet">
                    <Text size="2">
                      {job.concurrency_policy === 'Forbid'
                        ? 'Prevent overlap'
                        : job.concurrency_policy === 'Allow'
                          ? 'Allow overlap'
                          : job.concurrency_policy === 'Replace'
                            ? 'Replace previous'
                            : job.concurrency_policy}
                    </Text>
                  </Table.Cell>
                  <Table.Cell>
                    {origin.actionable ? (
                      <TriggerAction job={job} compact />
                    ) : origin.to ? (
                      <Link className="record-link" to={origin.to} state={forwardState(location)}>
                        Open {origin.label}
                      </Link>
                    ) : (
                      <Text size="1" color="gray">
                        Read only
                      </Text>
                    )}
                  </Table.Cell>
                </Table.Row>
              );
            })}
          </Table.Body>
        </Table.Root>
      )}
      {query.data && (
        <Paging
          limit={limit}
          setLimit={(n) => setParams(pageLimitParams(params, n), { state: location.state })}
          offset={offset}
          count={query.data.length}
          setOffset={(value) => {
            const next = pageParams(params, value);

            setParams(next, { state: location.state });
          }}
        />
      )}
    </div>
  );
}

export function JobView() {
  return (
    <WorkspaceLinkGuard subject="Job">
      <JobDetail />
    </WorkspaceLinkGuard>
  );
}

function JobDetail() {
  const location = useLocation();
  const back = useBack('/jobs');
  const backLabel = back.startsWith('/runs/') ? 'Back to Run' : 'Back to Jobs';
  const { id = '' } = useParams();
  const { client, generation, account, mode } = useSession();
  const cache = useQueryClient();
  const rejected = useAdministrationAuthenticationError(client);
  const [params, setParams] = useSearchParams();
  const limit = pageLimit(params);
  const offset = pageOffset(params);
  const window = queryWindow(params);
  const hasTimeWindow = Boolean(window.error || window.created_from || window.created_before);
  const definitionSelected = params.get('tab') === 'definition';
  const job = useQuery({
    queryKey: definitionSelected ? ['job', generation, id, 'calendar'] : ['job', generation, id],
    queryFn: () =>
      withCredential(client!, () => client!.job(id, { schedulePreview: definitionSelected })),
    enabled: !rejected,
  });
  const item = job.data;
  const origin = item && workloadOrigin(item);
  const actionAccess = useQuery({
    queryKey: ['job-detail-actions', generation, id, item?.tenant_id],
    enabled: mode === 'live' && !!origin?.actionable && !rejected,
    queryFn: () => {
      const target = job.data!;
      const definition = `orbitjob:${target.tenant_id}:*:job/${target.namespace}/${target.name}`;
      return withCredential(client!, () =>
        client!.identity(
          [
            { action: 'job:Get', resource: definition },
            { action: 'job:Apply', resource: definition },
            { action: 'job:Trigger', resource: `orbitjob:${target.tenant_id}:*:job/${target.id}` },
          ],
          target.tenant_id,
        ),
      );
    },
  });
  const support = useQuery({
    queryKey: ['job-run-history-support', generation],
    queryFn: () => withCredential(client!, () => client!.runHistorySupport()),
    enabled: !rejected,
  });
  const canQueryRuns =
    !rejected &&
    Boolean(job.data) &&
    support.data?.correlation === true &&
    !window.error &&
    (!hasTimeWindow || support.data.timeWindow);
  const runs = useQuery({
    queryKey: [
      'job-runs',
      generation,
      job.data?.source_uid,
      window.created_from,
      window.created_before,
      offset,
      limit,
    ],
    enabled: canQueryRuns,
    queryFn: () =>
      withCredential(client!, () =>
        client!.runs({
          source_uid: job.data!.source_uid,
          created_from: window.created_from,
          created_before: window.created_before,
          offset,
          limit,
        }),
      ),
  });
  if (rejected || job.error || !item || !origin)
    return (
      <>
        <Back to={back}>{backLabel}</Back>
        {rejected || job.error ? (
          <>
            <PageHeading title="Job unavailable" />
            <ErrorState error={(rejected ?? job.error)!} retry={() => void job.refetch()} />
          </>
        ) : (
          <Loading />
        )}
      </>
    );
  function actionAvailable(action: string) {
    const decision = actionAccess.data?.capabilities.find(
      (capability) => capability.action === action,
    );
    return !actionAccess.isLoading && decision?.allowed !== false;
  }
  const previousRunId = /^\/runs\/([1-9]\d*)(?:\?|$)/.exec(back)?.[1];
  const previousRun = previousRunId
    ? cache.getQueryData<RunDetail>(['run', generation, previousRunId])
    : undefined;
  const relatedRun =
    previousRun?.source_uid === item.source_uid && previousRun.tenant_id === item.tenant_id
      ? previousRun
      : undefined;
  const sourceRuns = runs.data?.filter((run) => run.source_uid === item.source_uid) ?? [];
  const definitionSearch = new URLSearchParams(params);
  definitionSearch.set('tab', 'definition');
  const workspace = account?.workspaces.find((entry) => entry.id === item.tenant_id);
  return (
    <div className="workload-detail">
      <Back to={back}>{backLabel}</Back>
      <PageHeading
        title={item.name}
        action={
          <Flex gap="3" wrap="wrap">
            {workspace && <CopyWorkspaceLink workspace={workspace.id} subject="Job" />}
            {origin.actionable ? (
              <>
                {actionAvailable('job:Get') && actionAvailable('job:Apply') && (
                  <Button size="1" variant="outline" color="gray" asChild>
                    <Link
                      to={`/definitions/jobs?${new URLSearchParams({ namespace: item.namespace, name: item.name })}`}
                      state={forwardState(location)}
                    >
                      Edit definition
                    </Link>
                  </Button>
                )}
                {actionAvailable('job:Trigger') && (
                  <TriggerAction job={item} relatedRun={relatedRun} />
                )}
              </>
            ) : origin.to ? (
              <Button size="1" variant="outline" color="gray" asChild>
                <Link to={origin.to} state={forwardState(location)}>
                  Open {origin.label}
                </Link>
              </Button>
            ) : null}
          </Flex>
        }
      />
      <div className="workload-context">
        <Text size="1" color="gray">
          Namespace {item.namespace}
        </Text>
      </div>
      {!origin.actionable && (
        <div className="operation-notice">
          This execution definition comes from {origin.label}. Use its own page to configure and run
          it.
        </div>
      )}
      {item.suspend && origin.actionable && (
        <div className="operation-notice">
          This definition is suspended. Edit the job to resume it before triggering.
        </div>
      )}
      {origin.actionable && (
        <SourceControlPanel
          kind="jobs"
          id={String(item.id)}
          scheduleConfigured={Boolean(item.schedule)}
        />
      )}
      <Tabs.Root
        value={params.get('tab') === 'definition' ? 'definition' : 'runs'}
        onValueChange={(value) => {
          const next = new URLSearchParams(params);
          if (value === 'definition') next.set('tab', value);
          else next.delete('tab');
          setParams(next, { state: location.state });
        }}
        className="job-tabs"
      >
        <Tabs.List size="1">
          <Tabs.Trigger value="runs">Runs</Tabs.Trigger>
          <Tabs.Trigger value="definition">Definition</Tabs.Trigger>
        </Tabs.List>
        <Tabs.Content value="runs" className="tab-content">
          <Flex justify="end" mb="3">
            <Button
              variant="ghost"
              color="gray"
              size="1"
              disabled={!canQueryRuns || runs.isFetching}
              onClick={() => void runs.refetch()}
            >
              <RefreshCw size={13} />
              Refresh runs
            </Button>
          </Flex>
          {support.data?.correlation && support.data.timeWindow && (
            <HistoryWindow
              params={params}
              change={(next) => setParams(next, { state: location.state })}
              timestamp="Created time"
            />
          )}
          {support.error ? (
            <ErrorState error={support.error} retry={() => void support.refetch()} />
          ) : support.data && !support.data.correlation ? (
            <Empty title="Per-job history unavailable">
              Open the full run history to find this job’s executions.{' '}
              <Link className="record-link" to="/runs">
                Open Runs
              </Link>
            </Empty>
          ) : support.data && hasTimeWindow && !support.data.timeWindow ? (
            <Empty title="Time filtering unavailable">
              Clear the time range to view the full history for this Job.{' '}
              <Button
                size="1"
                color="gray"
                variant="outline"
                onClick={() =>
                  setParams(queryWindowParams(params, '', ''), { state: location.state })
                }
              >
                Clear range
              </Button>
            </Empty>
          ) : window.error ? (
            <Empty title="Check the created time range">{window.error}</Empty>
          ) : runs.isPending ? (
            <Loading />
          ) : runs.error ? (
            <ErrorState error={runs.error} retry={() => void runs.refetch()} />
          ) : hasTimeWindow && offset === 0 && sourceRuns.length === 0 ? (
            <Empty title="No matching runs">
              Adjust the time range or clear it to view more runs.
            </Empty>
          ) : origin.actionable && item.schedule && offset === 0 && sourceRuns.length === 0 ? (
            <Empty title="No runs to show">
              Check the current schedule in{' '}
              <Link
                className="record-link"
                to={{ search: definitionSearch.toString() }}
                state={location.state}
              >
                Definition
              </Link>{' '}
              and review execution controls above. Refresh runs to check again. If a scheduled time
              has passed, confirm the scheduler’s status and check for accepted work before starting
              a manual run.
            </Empty>
          ) : (
            <>
              <RunTable runs={sourceRuns} jobs={[item]} scoped />
              <Paging
                limit={limit}
                setLimit={(n) => setParams(pageLimitParams(params, n), { state: location.state })}
                offset={offset}
                count={runs.data.length}
                setOffset={(value) =>
                  setParams(pageParams(params, value), { state: location.state })
                }
              />
            </>
          )}
        </Tabs.Content>
        <Tabs.Content value="definition" className="tab-content">
          <Box className="definition">
            <dl className="definition-list">
              <dt>Namespace</dt>
              <dd>{item.namespace}</dd>
              <dt>Schedule</dt>
              <dd>
                {item.schedule ? item.schedule_summary || item.schedule : 'Manual only'}
                {item.schedule && origin.actionable && (
                  <>
                    {item.schedule_preview ? (
                      <div className="schedule-preview">
                        <Text as="p" size="2" weight="medium">
                          Upcoming calendar times
                        </Text>
                        <JobCalendarTimes preview={item.schedule_preview} />
                      </div>
                    ) : (
                      <Text as="p" size="1" color="gray">
                        Schedule time zone is {jobScheduleParts(item.schedule).timeZone}. Upcoming
                        calendar times are unavailable.
                      </Text>
                    )}
                    <Button
                      size="1"
                      variant="outline"
                      mt="2"
                      disabled={job.isFetching}
                      onClick={() => void job.refetch()}
                    >
                      Refresh schedule times
                    </Button>
                  </>
                )}
              </dd>
              <dt>Overlapping runs</dt>
              <dd>
                {concurrencyLabels.get(item.concurrency_policy) ??
                  (item.concurrency_policy || 'Not recorded')}
                <Text as="p" size="1" color="gray">
                  {item.concurrency_policy === 'Forbid'
                    ? 'Scheduled, manual and workflow-task runs cannot overlap. Accepted manual starts wait for earlier runs to finish.'
                    : item.concurrency_policy === 'Replace'
                      ? 'A scheduled start requests cancellation and waits for prior runs to finish. Manual and workflow-task starts leave running work in place.'
                      : null}
                </Text>
              </dd>
              <dt>Missed-start policy</dt>
              <dd>
                {missedStartLabels.get(item.misfire_policy) ??
                  (item.misfire_policy || 'Not recorded')}
              </dd>
              <dt>Attempt budget</dt>
              <dd>{item.retry_max_attempts} attempts</dd>
              <dt>Timeout</dt>
              <dd>{item.timeout_seconds ? `${item.timeout_seconds} seconds` : 'No deadline'}</dd>
              <dt>Container resources</dt>
              <dd>
                <ExecutionResourcesSummary resources={item.job_template.resources} />
              </dd>
              <dt>Container</dt>
              <dd className="mono">{item.job_template.image}</dd>
              <dt>Command</dt>
              <dd className="mono">
                {item.job_template.command?.length
                  ? JSON.stringify(item.job_template.command)
                  : 'Image default'}
              </dd>
              <dt>Arguments</dt>
              <dd className="mono">
                {item.job_template.args?.length
                  ? JSON.stringify(item.job_template.args)
                  : 'Image default'}
              </dd>
            </dl>
            <details>
              <summary>Definition identity</summary>
              <dl className="definition-list">
                <dt>Revision</dt>
                <dd>#{item.id}</dd>
                <dt>Generation</dt>
                <dd>{item.generation}</dd>
                <dt>Source UID</dt>
                <dd className="mono">{item.source_uid}</dd>
                <dt>Declared by</dt>
                <dd>{item.actor}</dd>
                <dt>Projected</dt>
                <dd>{when(item.created_at)}</dd>
              </dl>
            </details>
          </Box>
        </Tabs.Content>
      </Tabs.Root>
    </div>
  );
}
