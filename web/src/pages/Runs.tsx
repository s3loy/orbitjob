import '../job-run-workspace.css';
import { HistoryWindow } from '../HistoryWindow';
import { queryWindow } from '../api/query-window';
import { runPhaseLabel, when } from '../format';
import { Back, Facts } from '../monitoring-ui';
import { ContainerEntries } from '../m4-ui';
import { ExecutionResourcesSummary } from '../ExecutionResourcesFields';
import { forwardState, useBack } from '../monitoring-state';
import { Button, Dialog, Flex, Select, Text, TextField } from '@radix-ui/themes';
import { RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { phases, terminal, type RunDetail as RunRecord } from '../api/contracts';
import { APIError, OBSERVATION_MS, observationDelay } from '../api/transport';
import {
  Empty,
  ErrorState,
  Loading,
  PageHeading,
  Paging,
  PhaseBadge,
  RunTable,
} from '../components';
import { useSession } from '../session';
import { pageLimit, pageLimitParams, pageOffset, pageParams } from '../list-state';
import { useOperations } from '../operation-state';
import { CopyWorkspaceLink, WorkspaceLinkGuard } from '../SharedWorkspaceLink';
import { workspaceID, workspaceName } from '../workspace';
import { AttemptTimeline } from '../AttemptTimeline';
import { ExecutionLogs } from '../ExecutionLogs';
import { withCredential } from '../credential-requests';
import { workloadOrigin } from '../workload-origin';
import {
  administrationAuthenticationError,
  rejectAdministrationCredential,
  useAdministrationAuthenticationError,
} from '../administration-state';

const waitingRunPhases = ['Pending', 'CreatingAttempt', 'RetryWaiting'] as const;
const runTriggers = ['Manual', 'Schedule', 'Workflow', 'Function', 'Check', 'Retry'] as const;

function focusEvidence(id: 'run-output' | 'attempt-diagnostics' | 'attempt-job-evidence') {
  const target = document.getElementById(id);
  if (target instanceof HTMLDetailsElement) target.open = true;
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ block: 'start' });
}

function OpenRunByID() {
  const session = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const [value, setValue] = useState('');
  const [invalid, setInvalid] = useState(false);
  const activeWorkspace = workspaceID(session.identity, session.targetTenant);
  const personalWorkspace = session.account?.workspaces.find(
    (entry) => entry.id === activeWorkspace,
  );
  return (
    <Dialog.Root
      onOpenChange={(open) => {
        if (open) {
          setValue('');
          setInvalid(false);
        }
      }}
    >
      <Dialog.Trigger>
        <Button size="1" variant="outline" color="gray">
          Open by Run ID
        </Button>
      </Dialog.Trigger>
      <Dialog.Content maxWidth="400px">
        <Dialog.Title>Open by Run ID</Dialog.Title>
        <Dialog.Description size="2" color="gray">
          Open an execution in{' '}
          {personalWorkspace?.name || workspaceName(session.identity, session.targetTenant)}. Enter
          an ID such as 21 or Run #21.
        </Dialog.Description>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const match = /^(?:Run\s+)?#?\s*([0-9]{1,19})$/i.exec(value.trim());
            const id = match ? BigInt(match[1]) : 0n;
            if (id < 1n || id > 9223372036854775807n) {
              setInvalid(true);
              return;
            }
            const search = personalWorkspace
              ? `?${new URLSearchParams({ workspace: personalWorkspace.id })}`
              : '';
            void navigate(`/runs/${id}${search}`, { state: forwardState(location) });
          }}
        >
          <Flex direction="column" gap="1" mt="4">
            <Text as="label" size="2" htmlFor="run-ledger-id">
              Run ID
            </Text>
            <TextField.Root
              id="run-ledger-id"
              value={value}
              maxLength={64}
              autoComplete="off"
              aria-invalid={invalid || undefined}
              aria-describedby={invalid ? 'run-ledger-id-error' : undefined}
              onChange={(event) => {
                setValue(event.target.value);
                setInvalid(false);
              }}
            />
          </Flex>
          {invalid && (
            <Text as="p" size="2" color="red" role="alert" id="run-ledger-id-error" mt="2">
              Enter a valid Run ID.
            </Text>
          )}
          <Flex justify="end" gap="3" mt="4">
            <Dialog.Close>
              <Button type="button" variant="soft" color="gray">
                Cancel
              </Button>
            </Dialog.Close>
            <Button type="submit">Open run</Button>
          </Flex>
        </form>
      </Dialog.Content>
    </Dialog.Root>
  );
}

export function Runs() {
  const location = useLocation();
  const { client, generation } = useSession();
  const rejected = useAdministrationAuthenticationError(client);
  const [params, setParams] = useSearchParams();
  const phase = params.get('phase') ?? '';
  const trigger = params.get('trigger') ?? '';
  const validTrigger = !trigger || runTriggers.some((value) => value === trigger);
  const source = params.get('source_uid') ?? '';
  const occurrence = params.get('occurrence_key') ?? '';
  const limit = pageLimit(params);
  const offset = pageOffset(params);
  const window = queryWindow(params);
  const triggerSupport = useQuery({
    queryKey: ['run-trigger-filter-support', generation],
    queryFn: () => withCredential(client!, () => client!.supportsRunTriggerFilter()),
    enabled: Boolean(client && !rejected),
    staleTime: Infinity,
    retry: false,
  });
  const blockedTrigger = Boolean(trigger && (!validTrigger || triggerSupport.data !== true));
  const canRead = !window.error && !rejected && !blockedTrigger;
  const filter = {
    phase,
    trigger,
    source_uid: source,
    occurrence_key: occurrence,
    created_from: window.created_from,
    created_before: window.created_before,
  };
  const summary = useQuery({
    queryKey: ['run-summary', generation, filter],
    queryFn: () => withCredential(client!, () => client!.runSummary(filter)),
    enabled: canRead,
  });
  const runs = useQuery({
    queryKey: ['runs', generation, filter, offset, limit],
    queryFn: () => withCredential(client!, () => client!.runs({ ...filter, offset, limit })),
    enabled: canRead,
  });
  function runFilterParams(field: 'phase' | 'trigger', value: string) {
    const next = new URLSearchParams(params);
    next.delete('page');
    next.delete('offset');
    if (value === 'all') next.delete(field);
    else next.set(field, value);
    return next;
  }
  if (rejected)
    return (
      <>
        <PageHeading title="Runs" />
        <ErrorState error={rejected} />
      </>
    );
  return (
    <>
      <PageHeading
        title="Runs"
        action={
          <Flex gap="3" wrap="wrap">
            <OpenRunByID />
            <Button
              size="1"
              variant="outline"
              color="gray"
              disabled={runs.isFetching || summary.isFetching || !canRead}
              onClick={() => {
                if (canRead) {
                  void runs.refetch();
                  void summary.refetch();
                }
              }}
            >
              <RefreshCw size={13} />
              Refresh
            </Button>
          </Flex>
        }
      />
      <HistoryWindow
        params={params}
        change={setParams}
        timestamp="Created time"
        leading={
          <>
            <div className="run-phase-filter">
              <Text as="label" htmlFor="run-phase" size="1">
                Phase
              </Text>
              <Select.Root
                size="2"
                value={phase || 'all'}
                onValueChange={(value) =>
                  setParams(runFilterParams('phase', value), { state: location.state })
                }
              >
                <Select.Trigger
                  id="run-phase"
                  aria-label="Run phase"
                  variant="surface"
                  color="gray"
                />
                <Select.Content>
                  <Select.Item value="all">All phases</Select.Item>
                  {phases.map((item) => (
                    <Select.Item key={item} value={item}>
                      {runPhaseLabel(item)}
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select.Root>
            </div>
            {triggerSupport.data === true && (
              <div className="run-phase-filter">
                <Text as="label" htmlFor="run-trigger" size="1">
                  Started from
                </Text>
                <Select.Root
                  size="2"
                  value={validTrigger && trigger ? trigger : 'all'}
                  onValueChange={(value) =>
                    setParams(runFilterParams('trigger', value), { state: location.state })
                  }
                >
                  <Select.Trigger
                    id="run-trigger"
                    aria-label="Started from"
                    variant="surface"
                    color="gray"
                  />
                  <Select.Content>
                    <Select.Item value="all">All triggers</Select.Item>
                    {runTriggers.map((value) => (
                      <Select.Item key={value} value={value}>
                        {value}
                      </Select.Item>
                    ))}
                  </Select.Content>
                </Select.Root>
              </div>
            )}
          </>
        }
      />
      {(source || occurrence) && (
        <Flex gap="3" wrap="wrap" align="center" mb="3" style={{ overflowWrap: 'anywhere' }}>
          <details className="run-filter-identity">
            <summary>
              {source && occurrence
                ? 'Source and request filters applied'
                : source
                  ? 'Source filter applied'
                  : 'Request filter applied'}
            </summary>
            <dl className="definition-list">
              {source && (
                <>
                  <dt>Source UID</dt>
                  <dd className="mono">{source}</dd>
                </>
              )}
              {occurrence && (
                <>
                  <dt>Occurrence key</dt>
                  <dd className="mono">{occurrence}</dd>
                </>
              )}
            </dl>
          </details>
          <Button
            size="1"
            color="gray"
            variant="ghost"
            onClick={() => {
              const next = new URLSearchParams(params);
              ['source_uid', 'occurrence_key', 'page', 'offset'].forEach((key) => next.delete(key));
              setParams(next);
            }}
          >
            Clear execution filter
          </Button>
        </Flex>
      )}
      {canRead && (
        <section aria-label="Filtered run summary" className="run-summary">
          {summary.isPending ? (
            <Text size="1" color="gray">
              Loading filtered count…
            </Text>
          ) : summary.error ? (
            <ErrorState error={summary.error} retry={() => void summary.refetch()} />
          ) : (
            <>
              <Flex className="run-counts" align="baseline" wrap="wrap" role="status">
                <Text size="2" weight="medium">
                  {summary.data.total} matching runs
                </Text>
                {Object.entries(summary.data.phases)
                  .filter(
                    ([item, count]) =>
                      BigInt(count) > 0n &&
                      (phase || !waitingRunPhases.some((value) => value === item)),
                  )
                  .map(([item, count]) => (
                    <Text key={item} size="1" color="gray">
                      {runPhaseLabel(item)}: {count}
                    </Text>
                  ))}
              </Flex>
              {!phase && (
                <>
                  <Flex className="run-counts" align="baseline" wrap="wrap" mt="2">
                    <Text size="1" weight="medium">
                      Waiting states in the Run ledger
                    </Text>
                    {waitingRunPhases.map((item) => (
                      <Text key={item} size="1" asChild>
                        <Link
                          className="record-link"
                          to={{ search: runFilterParams('phase', item).toString() }}
                          state={location.state}
                        >
                          {runPhaseLabel(item)}: {summary.data.phases[item] ?? 0}
                        </Link>
                      </Text>
                    ))}
                  </Flex>
                  <Text as="p" size="1" color="gray" mt="1" mb="0">
                    Follow the receipt for an accepted request that has no Run yet.
                  </Text>
                </>
              )}
            </>
          )}
        </section>
      )}
      {window.error ? (
        <Text as="p" color="red" role="alert">
          {window.error}
        </Text>
      ) : blockedTrigger ? (
        validTrigger && triggerSupport.isPending ? (
          <Loading />
        ) : (
          <Empty title="Trigger filter unavailable">
            <Text as="p" size="2" color="gray">
              {validTrigger
                ? 'Run history and counts must both support filtering by trigger.'
                : 'Select a recorded trigger such as Schedule or Manual.'}
            </Text>
            {validTrigger && triggerSupport.error && (
              <ErrorState
                error={triggerSupport.error}
                retry={() => void triggerSupport.refetch()}
              />
            )}
            <Button
              size="1"
              variant="outline"
              mt="3"
              onClick={() =>
                setParams(runFilterParams('trigger', 'all'), { state: location.state })
              }
            >
              Clear trigger filter
            </Button>
          </Empty>
        )
      ) : runs.isPending ? (
        <Loading />
      ) : runs.error ? (
        <ErrorState error={runs.error} retry={() => void runs.refetch()} />
      ) : (
        <>
          {runs.data.length ? (
            <RunTable runs={runs.data} />
          ) : (
            <Empty
              title={
                offset
                  ? 'No runs on this page'
                  : phase ||
                      trigger ||
                      source ||
                      occurrence ||
                      window.created_from ||
                      window.created_before
                    ? 'No matching runs'
                    : 'No runs yet'
              }
            >
              {offset ? (
                'Go to the previous page to find earlier results.'
              ) : phase ||
                trigger ||
                source ||
                occurrence ||
                window.created_from ||
                window.created_before ? (
                'Change the filters or time range to find other runs.'
              ) : (
                <>
                  Start a job to see its progress and output here.{' '}
                  <Link className="record-link" to="/jobs" state={forwardState(location)}>
                    Browse jobs
                  </Link>
                </>
              )}
            </Empty>
          )}
          <Paging
            limit={limit}
            setLimit={(n) => setParams(pageLimitParams(params, n), { state: location.state })}
            offset={offset}
            count={runs.data.length}
            setOffset={(value) => setParams(pageParams(params, value), { state: location.state })}
          />
        </>
      )}
    </>
  );
}

export function RunView() {
  return (
    <WorkspaceLinkGuard subject="Run">
      <RunDetail />
    </WorkspaceLinkGuard>
  );
}

function RecordedJobDefinition({ run }: { run: RunRecord }) {
  const { client, generation } = useSession();
  const evidence = useQuery({
    queryKey: ['recorded-job-definition', generation, run.id, run.revision_id],
    queryFn: () => withCredential(client!, () => client!.run(run.id, { recordedJob: true })),
  });
  if (evidence.isError)
    return <ErrorState error={evidence.error} retry={() => void evidence.refetch()} />;
  if (evidence.isPending || evidence.isFetching) return <Loading />;

  const job = evidence.data.recorded_job;
  if (
    !job ||
    job.id !== run.revision_id ||
    job.tenant_id !== run.tenant_id ||
    job.source_uid !== run.source_uid
  ) {
    return (
      <Text as="p" size="2" color="gray" mt="3">
        This Run has no readable Job definition. Reading it requires job:Get on revision #
        {run.revision_id} and a retained definition.
      </Text>
    );
  }
  return (
    <Facts
      rows={[
        [
          'Job',
          <code>
            {job.namespace}/{job.name}
          </code>,
        ],
        ['Recorded revision', `#${job.id}`],
        ['Timeout', job.timeout_seconds > 0 ? `${job.timeout_seconds} s` : 'No timeout specified'],
        [
          'Container resources',
          <ExecutionResourcesSummary resources={job.job_template.resources} />,
        ],
        ['Image', <code>{job.job_template.image}</code>],
        [
          'Command',
          <ContainerEntries entries={job.job_template.command ?? []} empty="Image default" />,
        ],
        ['Arguments', <ContainerEntries entries={job.job_template.args ?? []} />],
        ['Schedule', job.schedule_summary],
        ['Maximum attempts', run.max_attempts],
      ]}
    />
  );
}

function RunDetail() {
  const { id = '' } = useParams();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const back = useBack('/runs');
  const backLink = (
    <Back to={back}>
      {back.startsWith('/workflows/') ? 'Back to Workflow run' : 'Back to Runs'}
    </Back>
  );
  const { client, generation, mode, identity, targetTenant, account } = useSession();
  const rejectedCredential = useAdministrationAuthenticationError(client);
  const operations = useOperations();
  const cancellation = operations.cancellations[id];
  const cancel = {
    isPending: cancellation?.pending,
    isSuccess: Boolean(cancellation?.acceptedAt),
    error: cancellation?.error,
  };
  const cache = useQueryClient();
  const [manualSince, setSince] = useState(() => Date.now());
  const since = Math.max(manualSince, cancellation?.acceptedAt ?? 0);
  const deadline = useRef(since + OBSERVATION_MS);
  const [expiredSince, setExpiredSince] = useState(0);
  const paused = expiredSince === since;
  const [cancelOpen, setCancelOpen] = useState(false);
  const keep = useRef<HTMLButtonElement>(null);
  const notice = useRef<HTMLDivElement>(null);
  const query = useQuery({
    queryKey: ['run', generation, id],
    queryFn: async () => {
      const rejected = administrationAuthenticationError(client);
      if (rejected) throw rejected;
      try {
        return Date.now() >= Math.max(deadline.current, since + OBSERVATION_MS)
          ? (cache.getQueryData<import('../api/contracts').RunDetail>(['run', generation, id]) ??
              null)
          : await client!.run(id);
      } catch (error) {
        if (error instanceof Error) rejectAdministrationCredential(client!, error);
        throw error;
      }
    },
    enabled: !paused && !rejectedCredential,
    networkMode: 'always',
    refetchOnReconnect: false,
    refetchInterval: (state) =>
      paused || (state.state.data && terminal(state.state.data.phase))
        ? false
        : observationDelay(state.state.error, since),
    refetchIntervalInBackground: false,
  });
  const readError = rejectedCredential ?? query.error;
  const inaccessible = readError instanceof APIError && [401, 403, 404].includes(readError.status);
  const sourceUID = query.data?.source_uid;
  const functionId = /^function-([1-9]\d*)$/.exec(sourceUID ?? '')?.[1];
  const isFunctionRun = Boolean(functionId || query.data?.trigger === 'Function');
  const isCheckRun = query.data?.trigger === 'Check';
  const hasJobDefinition = !isFunctionRun && !isCheckRun;
  const job = useQuery({
    queryKey: ['job', generation, query.data?.revision_id],
    enabled: Boolean(query.data) && !inaccessible && hasJobDefinition,
    queryFn: async () => {
      try {
        return await client!.job(query.data!.revision_id);
      } catch (error) {
        if (error instanceof Error) rejectAdministrationCredential(client!, error);
        throw error;
      }
    },
  });
  const knownJob = hasJobDefinition && job.data?.source_uid === sourceUID ? job.data : undefined;
  const currentJob = useQuery({
    queryKey: ['run-current-job', generation, sourceUID],
    enabled:
      !inaccessible &&
      hasJobDefinition &&
      job.fetchStatus === 'idle' &&
      Boolean(sourceUID) &&
      (!knownJob || workloadOrigin(knownJob).actionable),
    retry: false,
    queryFn: () =>
      withCredential(client!, async () => {
        const candidates = await client!.jobs(0, '', {
          source_uid: sourceUID,
        });
        return (
          candidates.find(
            (candidate) =>
              candidate.source_uid === sourceUID &&
              workloadOrigin(candidate).actionable &&
              (!knownJob || candidate.namespace === knownJob.namespace),
          ) ?? null
        );
      }),
  });
  const refetchRun = query.refetch;
  useEffect(() => {
    if (cancellation?.acceptedAt) void refetchRun();
  }, [cancellation?.acceptedAt, refetchRun]);
  useEffect(() => {
    const timer = setTimeout(
      () => setExpiredSince(since),
      Math.max(0, since + OBSERVATION_MS - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [since]);
  function refresh() {
    if (administrationAuthenticationError(client)) return;
    deadline.current = Date.now() + OBSERVATION_MS;
    setSince(Date.now());
    void query.refetch();
    if (currentJob.isEnabled) void currentJob.refetch();
  }
  const observedTerminalPhase =
    !readError && query.data && terminal(query.data.phase) ? query.data.phase : undefined;
  const cancellationReceipt = (
    <>
      {cancel.isPending && (
        <div className="operation-notice" role="status">
          Submitting cancellation request.
        </div>
      )}
      {cancel.error && <ErrorState error={cancel.error} />}
      {cancel.isSuccess && (
        <div className="operation-notice" role="status" tabIndex={-1} ref={notice}>
          {observedTerminalPhase === 'Canceled'
            ? 'Cancellation confirmed. The run has stopped.'
            : observedTerminalPhase
              ? `Final run status is ${runPhaseLabel(observedTerminalPhase)}.`
              : 'Cancel request accepted. A stop is awaiting confirmation.'}
        </div>
      )}
    </>
  );
  if (inaccessible)
    return (
      <>
        {backLink}
        <PageHeading
          title={readError.status === 404 ? 'Run no longer available' : 'Run unavailable'}
        />
        {cancellationReceipt}
        <ErrorState error={readError} retry={refresh} />
      </>
    );
  if (query.isPending)
    return (
      <>
        {cancellationReceipt}
        <Loading />
      </>
    );
  if (!query.data)
    return (
      <>
        {backLink}
        {cancellationReceipt}
        <ErrorState error={readError ?? new Error('Run unavailable')} retry={refresh} />
      </>
    );
  const run = query.data;
  const invocationLookup =
    functionId && terminal(run.phase) && run.occurrence_key
      ? `/functions/${functionId}?${new URLSearchParams({ occurrence_key: run.occurrence_key })}`
      : '';
  const activeWorkspace = workspaceID(identity, targetTenant);
  const workspace = account?.workspaces.find(
    (entry) => entry.id === activeWorkspace && entry.id === run.tenant_id,
  );
  const requestedAttempt = params.get('attempt') ?? '';
  const attempt =
    /^[1-9]\d*$/.test(requestedAttempt) && Number.isSafeInteger(Number(requestedAttempt))
      ? Number(requestedAttempt)
      : 0;
  function selectAttempt(number: number) {
    if (number === attempt) return;
    const next = new URLSearchParams(params);
    if (number > 0) next.set('attempt', String(number));
    else next.delete('attempt');
    setParams(next, { replace: true, state: location.state, preventScrollReset: true });
  }
  const hasArchive = Boolean(client?.archiveLogs) && !isFunctionRun;
  const workload = job.error ? undefined : knownJob;
  const current = !hasJobDefinition || currentJob.error ? undefined : currentJob.data;
  const hasAttemptLogs =
    !isFunctionRun && run.attempts.some((record) => !attempt || record.attempt_number === attempt);
  const viewedAttempt = attempt
    ? run.attempts.find((record) => record.attempt_number === attempt)
    : run.attempts.at(-1);
  const canInspectScheduling =
    hasAttemptLogs &&
    ['CreatingAttempt', 'Running'].includes(run.phase) &&
    Boolean(viewedAttempt && !terminal(viewedAttempt.phase));
  const blocked =
    terminal(run.phase) ||
    ['CancelRequested', 'CancelUnknown'].includes(run.phase) ||
    cancel.isPending ||
    cancel.isSuccess ||
    Boolean(readError);
  return (
    <>
      {backLink}
      <PageHeading
        title={`Run #${run.id}`}
        action={
          <Flex gap="3" wrap="wrap">
            {workspace && !readError && (
              <CopyWorkspaceLink workspace={workspace.id} subject="Run" />
            )}
            {run.check_result_id &&
              back.split('?')[0] !== `/check-results/${run.check_result_id}` &&
              !readError && (
                <Button asChild size="1" variant="outline" color="gray">
                  <Link to={`/check-results/${run.check_result_id}`} state={forwardState(location)}>
                    Open Check result #{run.check_result_id}
                  </Link>
                </Button>
              )}
            {invocationLookup && !readError && (
              <Button asChild size="1" variant="outline" color="gray">
                <Link to={invocationLookup} state={forwardState(location)}>
                  Find this invocation
                </Link>
              </Button>
            )}
            {hasJobDefinition && !readError && (
              <Dialog.Root>
                <Dialog.Trigger>
                  <Button size="1" variant="outline" color="gray">
                    Recorded Job definition
                  </Button>
                </Dialog.Trigger>
                <Dialog.Content maxWidth="620px">
                  <Dialog.Title>Recorded Job definition</Dialog.Title>
                  <Dialog.Description size="2" color="gray" mb="3">
                    The saved Job definition used by Run #{run.id}.
                  </Dialog.Description>
                  <RecordedJobDefinition run={run} />
                  <Flex justify="end" mt="4">
                    <Dialog.Close>
                      <Button variant="soft" color="gray" size="1">
                        Close
                      </Button>
                    </Dialog.Close>
                  </Flex>
                </Dialog.Content>
              </Dialog.Root>
            )}
            {current && (
              <Button asChild size="1" variant="outline" color="gray">
                <Link to={`/jobs/${current.id}?tab=definition`} state={forwardState(location)}>
                  Open current job
                </Link>
              </Button>
            )}
            <Button
              size="1"
              variant="outline"
              color="gray"
              disabled={query.isFetching}
              onClick={refresh}
            >
              <RefreshCw size={13} />
              Refresh
            </Button>
            <Dialog.Root open={cancelOpen} onOpenChange={setCancelOpen}>
              {!observedTerminalPhase && (
                <Dialog.Trigger>
                  <Button size="1" color="gray" variant="outline" disabled={blocked}>
                    {cancel.isSuccess ? 'Cancel requested' : 'Request cancel'}
                  </Button>
                </Dialog.Trigger>
              )}
              <Dialog.Content
                maxWidth="450px"
                onOpenAutoFocus={(event) => {
                  event.preventDefault();
                  keep.current?.focus();
                }}
                onCloseAutoFocus={(event) => {
                  if (cancel.isSuccess) {
                    event.preventDefault();
                    notice.current?.focus();
                  }
                }}
              >
                <Dialog.Title>Request cancellation?</Dialog.Title>
                <Dialog.Description size="2">
                  Submit a request to stop Run #{run.id}
                  {workload ? ` for ${workload.name}` : ''}. The execution may still be active until
                  a stop is observed.
                </Dialog.Description>
                {mode === 'demo' && (
                  <Text as="p" size="1" color="gray" mt="3">
                    This action only changes the sample data.
                  </Text>
                )}
                {cancel.error && <ErrorState error={cancel.error} />}
                <Flex gap="3" justify="end" mt="5" wrap="wrap">
                  <Dialog.Close>
                    <Button ref={keep} size="1" variant="soft" color="gray">
                      Keep observing
                    </Button>
                  </Dialog.Close>
                  <Button
                    size="1"
                    color="red"
                    loading={cancel.isPending}
                    disabled={blocked}
                    onClick={async () => {
                      if (await operations.cancel(id)) setCancelOpen(false);
                    }}
                  >
                    Confirm cancel request
                  </Button>
                </Flex>
              </Dialog.Content>
            </Dialog.Root>
          </Flex>
        }
      />
      <div className="run-meta">
        <PhaseBadge phase={run.phase} />
        {isCheckRun && <Text size="2">Check execution</Text>}
        {workload && (
          <Link className="record-link" to={`/jobs/${workload.id}`} state={forwardState(location)}>
            {workload.name} ({workload.namespace})
          </Link>
        )}
        <Text size="2">
          {run.attempt} of {run.max_attempts} attempts
        </Text>
        <Text size="1" color="gray">
          Run revision #{run.revision_id}
        </Text>
        {run.parent_workflow && !readError && (
          <Link
            className="record-link"
            to={`/workflows/${run.parent_workflow.revision_id}/runs/${run.parent_workflow.run_id}`}
            state={forwardState(location)}
          >
            Parent Workflow run #{run.parent_workflow.run_id}
          </Link>
        )}
      </div>
      {current && String(current.id) !== String(run.revision_id) && (
        <div className="operation-notice" role="status">
          The current Job is revision #{current.id}. The attempts and output below belong to
          revision #{run.revision_id}.
        </div>
      )}
      {hasJobDefinition && currentJob.error && run.phase === 'Failed' && (
        <Text as="p" size="1" color="gray" mt="2">
          {currentJob.error instanceof APIError && currentJob.error.status === 403
            ? 'Looking up the current Job requires separate access.'
            : 'Could not look up the current Job. Select Refresh to try again.'}
        </Text>
      )}
      {current === null && run.phase === 'Failed' && (
        <Text as="p" size="1" color="gray" mt="2">
          A current Job is unavailable for this run.
        </Text>
      )}
      {readError && (
        <>
          <div className="operation-notice" role="status">
            Last observed snapshot. The latest read failed; these details do not confirm the current
            execution state. Refresh successfully before requesting cancellation.
          </div>
          <ErrorState error={readError} retry={refresh} />
        </>
      )}
      {cancellationReceipt}
      {run.phase === 'Canceled' && run.trigger === 'Workflow' && (
        <div className="operation-notice" role="status">
          The cancellation source for this step run is unavailable in its record.
          {back.startsWith('/workflows/') && (
            <>
              {' '}
              <Link className="record-link" to={back}>
                Review the parent Workflow run
              </Link>{' '}
              for recorded task outcomes.
            </>
          )}
        </div>
      )}
      {run.phase === 'RetryWaiting' && !readError && !cancel.isPending && !cancel.isSuccess && (
        <div className="operation-notice" role="status">
          A failed attempt is recorded. OrbitJob is deciding whether to start another attempt or
          finish this run as failed. No retry start time is recorded. Refresh this run to check its
          latest status.
        </div>
      )}
      {run.phase === 'ExecutionUnknown' && (
        <div className="operation-notice" role="status">
          Execution outcome unknown. The workload may still be running. No retry or completed
          outcome is confirmed; request cancellation or keep observing this execution.
        </div>
      )}
      {run.phase === 'CancelUnknown' && (
        <div className="operation-notice" role="status">
          The stop could not be confirmed. This is not a confirmed cancellation.
        </div>
      )}
      <Flex className="run-observation" gap="3" wrap="wrap" justify="between">
        <Text size="1" color="gray">
          {run.scheduled_for ? (
            <>
              Scheduled for{' '}
              <time dateTime={run.scheduled_for}>{when(run.scheduled_for, 'UTC')}</time>
            </>
          ) : (
            `${run.trigger} trigger`
          )}
          {' · Created '}
          <time dateTime={run.created_at}>{when(run.created_at, 'UTC')}</time>
        </Text>
        {!terminal(run.phase) && (
          <Text size="1" color="gray" role="status">
            {query.error
              ? query.error instanceof APIError && query.error.status === 429
                ? 'Refresh after the rate limit clears.'
                : 'Observation stopped. Refresh to retry.'
              : paused
                ? 'Observation paused. Refresh to continue.'
                : 'Checking for updates'}
          </Text>
        )}
      </Flex>
      {canInspectScheduling && (
        <Button
          size="2"
          variant="outline"
          color="gray"
          onClick={() => focusEvidence('attempt-job-evidence')}
        >
          Check Pod scheduling
        </Button>
      )}
      {run.phase === 'ExecutionUnknown' && hasAttemptLogs && (
        <Button
          size="2"
          variant="outline"
          color="gray"
          onClick={() => focusEvidence('attempt-job-evidence')}
        >
          Container logs and Job evidence
        </Button>
      )}
      {run.phase === 'Failed' && (
        <section className="run-investigation" aria-label="Failure investigation">
          <h2>Investigate failure</h2>
          {!hasArchive && !isFunctionRun && (
            <p>Execution archive is unavailable in this connection.</p>
          )}
          {hasAttemptLogs && (
            <p>
              Open Container logs and Job evidence and select Read logs to check the failure reason
              while the recorded Kubernetes Job is retained.
            </p>
          )}
          <Flex gap="2" wrap="wrap">
            {hasArchive && (
              <Button
                size="2"
                variant="ghost"
                color="blue"
                onClick={() => focusEvidence('run-output')}
              >
                Execution output
              </Button>
            )}
            <Button
              size="2"
              variant="ghost"
              color="blue"
              onClick={() =>
                focusEvidence(hasAttemptLogs ? 'attempt-job-evidence' : 'attempt-diagnostics')
              }
            >
              {hasAttemptLogs ? 'Container logs and Job evidence' : 'Attempt details'}
            </Button>
          </Flex>
        </section>
      )}
      {run.phase === 'CancelUnknown' && (
        <Text as="p" size="2" color="gray" mb="4">
          Refresh to look for a confirmed stop, or inspect the{' '}
          {hasArchive ? 'retained output and attempt evidence' : 'attempt evidence'} below.
        </Text>
      )}
      {hasArchive && (
        <div id="run-output" tabIndex={-1}>
          <ExecutionLogs
            parent={{ kind: 'instance', run: String(run.id) }}
            attemptFilter={{
              value: attempt,
              change: selectAttempt,
              recorded: run.attempts.map((record) => record.attempt_number),
            }}
          />
        </div>
      )}
      {isFunctionRun && (
        <Text as="p" size="2" color="gray" mb="4">
          Read retained Function output from the recorded invocation after execution finishes.
          {functionId && !invocationLookup && (
            <>
              {' '}
              <Link className="record-link" to={`/functions/${functionId}`}>
                Open invocation history
              </Link>
            </>
          )}
        </Text>
      )}
      <AttemptTimeline
        run={run}
        attempt={attempt}
        onAttempt={selectAttempt}
        showContainerLogs={!isFunctionRun}
        onViewArchive={
          hasArchive
            ? (selected) => {
                selectAttempt(selected);
                focusEvidence('run-output');
              }
            : undefined
        }
      />
      <details className="run-identity">
        <summary>Run identity & trigger</summary>
        <dl className="definition-list">
          <dt>Source UID</dt>
          <dd className="mono">{run.source_uid}</dd>
          <dt>Occurrence key</dt>
          <dd className="mono">{run.occurrence_key}</dd>
          <dt>Triggered by</dt>
          <dd className="mono">{run.actor}</dd>
          <dt>Revision</dt>
          <dd>#{run.revision_id}</dd>
          <dt>Tenant</dt>
          <dd className="mono">{run.tenant_id}</dd>
          <dt>Last observed</dt>
          <dd>{when(run.updated_at)}</dd>
        </dl>
        <Text as="p" size="1" color="gray">
          Automatic updates run for up to two minutes. Refresh to check again after they pause.
        </Text>
      </details>
    </>
  );
}
