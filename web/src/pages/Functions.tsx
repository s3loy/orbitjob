import '../job-run-workspace.css';
import { SourceControlPanel } from '../SourceControlPanel';
import { useState } from 'react';
import { AttemptLogs } from '../AttemptLogs';
import { ExecutionLogs } from '../ExecutionLogs';
import {
  Button,
  Flex,
  Heading,
  Select,
  Table,
  Tabs,
  Text,
  TextArea,
  TextField,
} from '@radix-ui/themes';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { Link, Navigate, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { useSession } from '../session';
import { forwardState, useBack } from '../monitoring-state';
import { Back, Facts, Raw, Refresh, State } from '../monitoring-ui';
import { Empty, ErrorState, Loading, PageHeading, Paging } from '../components';
import { ContainerEntries, M4Notice, M4ReadError, M4Time } from '../m4-ui';
import { M4Action } from '../m4-actions';
import { useM4Operations } from '../m4-state';
import { pageLimit, pageLimitParams, pageOffset, pageParams } from '../list-state';
import type { FunctionDefinition, FunctionRun } from '../api/m4';
import { correlate } from '../api/contracts';
import { HistoryWindow } from '../HistoryWindow';
import { useAdministrationAuthenticationError } from '../administration-state';
import { withCredential } from '../credential-requests';
import { useObservationWindow } from '../observation-window';
import { observationDelay } from '../api/transport';
import { useCollectionCreateAccess } from '../collection-create-access';
import { useFunctionUpdateAccess } from '../function-update-access';
import { functionInput } from '../function-management-state';
import { copyText } from '../clipboard';
import { CopyWorkspaceLink, WorkspaceLinkGuard } from '../SharedWorkspaceLink';
import { workspaceID } from '../workspace';
import { findFunctionInvocation } from '../function-invocation-lookup';
import {
  collectionSearch,
  collectionSearchParams,
  queryWindow,
  historyOffset,
  historyPageParams,
  timestampNanos,
} from '../api/query-window';

function elapsedToRecordedFinish(run: FunctionRun) {
  if (!run.triggered_at || !run.finished_at) return undefined;
  const trigger = timestampNanos(run.triggered_at);
  const finish = timestampNanos(run.finished_at);
  if (trigger === undefined || finish === undefined || finish < trigger) return undefined;
  return `${((finish - trigger) / 1_000_000n).toLocaleString()} ms`;
}

export function Functions() {
  const { limitedUntil } = useM4Operations();
  const { client, generation } = useSession();
  const rejected = useAdministrationAuthenticationError(client);
  const creation = useCollectionCreateAccess('function');
  const createAvailable = !creation.checking && creation.allowed !== false;
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const limit = pageLimit(params);
  const offset = pageOffset(params);
  const { search, error: searchError } = collectionSearch(params);
  const query = useQuery({
    queryKey: ['m4', generation, 'functions', offset, limit, search],
    enabled: !searchError && !rejected,
    queryFn: () => {
      if (searchError) throw new Error(searchError);
      return withCredential(client!, () => client!.functions({ offset, search, limit }));
    },
  });
  const items = query.data ?? [];
  return (
    <>
      <PageHeading
        title="Functions"
        action={
          <Flex gap="2" wrap="wrap">
            <Refresh
              run={() => query.refetch()}
              busy={query.isFetching || Boolean(limitedUntil) || Boolean(searchError) || !!rejected}
            />
            {createAvailable &&
              (rejected ? (
                <Button size="2" disabled>
                  Create a function
                </Button>
              ) : (
                <Button asChild size="2">
                  <Link to="/functions/new" state={forwardState(location)}>
                    Create a function
                  </Link>
                </Button>
              ))}
          </Flex>
        }
      />
      <Flex className="list-tools workload-list-tools" align="center" gap="3" wrap="wrap">
        <TextField.Root
          type="search"
          aria-label="Search functions"
          placeholder="Search name or description…"
          maxLength={128}
          disabled={!!rejected}
          value={search}
          onChange={(e) =>
            setParams(collectionSearchParams(params, e.target.value), { replace: true })
          }
        >
          <TextField.Slot>
            <Search size={14} aria-hidden="true" />
          </TextField.Slot>
        </TextField.Root>
      </Flex>
      {rejected ? (
        <ErrorState error={rejected} />
      ) : searchError ? (
        <ErrorState error={new Error(searchError)} />
      ) : query.isPending ? (
        <Loading />
      ) : query.error ? (
        <M4ReadError kind="function" error={query.error} retry={() => void query.refetch()} />
      ) : (
        <>
          {!items.length ? (
            <Empty
              title={
                search
                  ? 'No matching functions'
                  : offset
                    ? 'No records on this page'
                    : 'No functions yet'
              }
            >
              {search ? (
                'Try a different name or description.'
              ) : offset ? (
                'Go to the previous page.'
              ) : createAvailable ? (
                <>
                  <Text as="p" size="2" color="gray" mb="3">
                    Save a container configuration to invoke it whenever needed.
                  </Text>
                  <Button asChild size="2">
                    <Link to="/functions/new" state={forwardState(location)}>
                      Create your first function
                    </Link>
                  </Button>
                </>
              ) : null}
            </Empty>
          ) : (
            <Table.Root className="ledger-table m4-collection function-collection" size="1">
              <Table.Header>
                <Table.Row>
                  {['Function', 'State', 'Container image', 'Group'].map((h, i) => (
                    <Table.ColumnHeaderCell key={h} className={i > 1 ? 'hide-mobile' : ''}>
                      {h}
                    </Table.ColumnHeaderCell>
                  ))}
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {items.map((f) => (
                  <Table.Row key={String(f.id)}>
                    <Table.RowHeaderCell>
                      <Link
                        className="record-link"
                        to={`/functions/${f.id}`}
                        state={forwardState(location)}
                      >
                        {f.name}
                      </Link>
                    </Table.RowHeaderCell>
                    <Table.Cell>
                      <State value={f.status} />
                    </Table.Cell>
                    <Table.Cell className="hide-mobile">
                      <code>{f.image}</code>
                    </Table.Cell>
                    <Table.Cell className="hide-mobile">
                      {f.resource_group_id ? <code>{f.resource_group_id}</code> : 'Ungrouped'}
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table.Root>
          )}
          <Paging
            limit={limit}
            setLimit={(n) => setParams(pageLimitParams(params, n), { state: location.state })}
            offset={offset}
            count={query.data.length}
            setOffset={(n) => setParams(pageParams(params, n), { state: location.state })}
          />
        </>
      )}
    </>
  );
}

function FunctionOccurrenceLookup({ id }: { id: string }) {
  const { client, generation } = useSession();
  const rejected = useAdministrationAuthenticationError(client);
  const location = useLocation();
  const [params] = useSearchParams();
  const values = params.getAll('occurrence_key');
  const occurrence = values[0] ?? '';
  const valid =
    values.length === 1 &&
    occurrence.length > 0 &&
    occurrence.trim() === occurrence &&
    Array.from(occurrence).length <= 64 &&
    !occurrence.includes('\0');
  const support = useQuery({
    queryKey: ['function-correlation-support', generation],
    queryFn: () => withCredential(client!, () => client!.supportsFunctionCorrelation()),
    enabled: valid && !rejected,
    staleTime: Infinity,
    retry: false,
  });
  const exact = support.data === true;
  const query = useQuery({
    queryKey: ['function-occurrence-lookup', generation, id, occurrence, exact],
    queryFn: () =>
      withCredential(client!, () => findFunctionInvocation(client!, id, occurrence, exact)),
    enabled: valid && !rejected && !support.isPending,
    retry: false,
  });
  if (query.isSuccess && !query.isFetching && query.data && !rejected)
    return (
      <Navigate
        replace
        to={`/functions/${id}/runs/${encodeURIComponent(query.data.run_id)}`}
        state={location.state}
      />
    );
  const history = new URLSearchParams(params);
  ['occurrence_key', 'offset', 'page'].forEach((key) => history.delete(key));
  return (
    <>
      <Flex align="center" justify="between" wrap="wrap" gap="3" mb="3">
        <Heading as="h2" size="3" weight="medium">
          Find this invocation
        </Heading>
        <Link className="text-link" to={{ search: history.toString() }} state={location.state}>
          Open invocation history
        </Link>
      </Flex>
      {rejected ? (
        <ErrorState error={rejected} />
      ) : !valid ? (
        <Empty title="Invocation key unavailable">
          Open invocation history to review recorded outcomes.
        </Empty>
      ) : query.isPending || query.isFetching ? (
        <Loading />
      ) : query.error ? (
        <M4ReadError kind="function" error={query.error} retry={() => void query.refetch()} />
      ) : (
        <Empty title="No matching invocation">
          A recorded outcome may become available after the Operator finishes processing the Run.
        </Empty>
      )}
    </>
  );
}

function FunctionHistory({ id }: { id: string }) {
  const { limitedUntil } = useM4Operations();
  const { client, generation } = useSession();
  const rejected = useAdministrationAuthenticationError(client);
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const candidate = Number(params.get('limit') ?? '20');
  const limit = [20, 50, 100].includes(candidate) ? candidate : 20;
  const offset = historyOffset(params, limit);
  const window = queryWindow(params);
  const query = useQuery({
    queryKey: [
      'm4',
      generation,
      'function-runs',
      id,
      limit,
      offset,
      window.created_from,
      window.created_before,
    ],
    enabled: !window.error && !rejected,
    queryFn: () => {
      if (window.error) throw new Error(window.error);
      return withCredential(client!, () =>
        client!.functionRuns(id, {
          limit,
          offset,
          created_from: window.created_from,
          created_before: window.created_before,
        }),
      );
    },
  });
  if (rejected) return <ErrorState error={rejected} />;
  return (
    <>
      <Flex className="list-tools" gap="3" align="center" wrap="wrap" justify="between">
        <Heading as="h2" size="3" weight="medium">
          Recorded invocations
        </Heading>
        <Flex gap="3" align="center" wrap="wrap">
          <Text as="label" size="1" color="gray" htmlFor="function-history-limit">
            Rows per page
          </Text>
          <Select.Root
            disabled={Boolean(limitedUntil)}
            size="1"
            value={String(limit)}
            onValueChange={(v) => {
              const next = new URLSearchParams(params);
              next.set('limit', v);
              next.delete('offset');
              next.delete('page');
              setParams(next, { state: location.state });
            }}
          >
            <Select.Trigger id="function-history-limit" aria-label="History limit" />
            <Select.Content>
              {[20, 50, 100].map((n) => (
                <Select.Item key={n} value={String(n)}>
                  {n}
                </Select.Item>
              ))}
            </Select.Content>
          </Select.Root>
          <Refresh
            label="Refresh invocations"
            run={() => query.refetch()}
            busy={query.isFetching || Boolean(limitedUntil) || Boolean(window.error)}
          />
        </Flex>
      </Flex>
      <HistoryWindow
        params={params}
        change={(next) => setParams(next, { state: location.state })}
        timestamp="Invocation time"
        disabled={Boolean(limitedUntil)}
      />
      {window.error ? (
        <ErrorState error={new Error(window.error)} />
      ) : query.isPending ? (
        <Loading />
      ) : query.error ? (
        <ErrorState error={query.error} retry={() => void query.refetch()} />
      ) : !query.data.length ? (
        <Empty title="No recorded invocations">
          Invoke this function to start a run. Completed invocations appear here; adjust the time
          range to find older results.
        </Empty>
      ) : (
        <Table.Root className="ledger-table m4-records function-invocation-records" size="1">
          <Table.Header>
            <Table.Row>
              {[
                'Invocation',
                'Outcome',
                'Latest attempt duration',
                'Trigger to recorded finish',
                'Triggered (UTC)',
              ].map((h) => (
                <Table.ColumnHeaderCell key={h}>{h}</Table.ColumnHeaderCell>
              ))}
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {query.data.map((r: FunctionRun) => (
              <Table.Row key={String(r.id)}>
                <Table.RowHeaderCell data-label="Invocation">
                  <Link
                    className="record-link"
                    title={r.run_id}
                    to={`/functions/${id}/runs/${encodeURIComponent(r.run_id)}`}
                    state={forwardState(location)}
                  >
                    <code>
                      {r.run_id.slice(0, 8)}…{r.run_id.slice(-6)}
                    </code>
                  </Link>
                </Table.RowHeaderCell>
                <Table.Cell data-label="Outcome">
                  <State value={r.status} />
                </Table.Cell>
                <Table.Cell data-label="Latest attempt duration">
                  {r.duration_ms == null ? 'Not recorded' : `${r.duration_ms.toLocaleString()} ms`}
                </Table.Cell>
                <Table.Cell data-label="Trigger to recorded finish">
                  {elapsedToRecordedFinish(r) ?? 'Not recorded'}
                </Table.Cell>
                <Table.Cell data-label="Triggered (UTC)">
                  <M4Time value={r.triggered_at} />
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table.Root>
      )}
      {!window.error && query.data && (
        <Flex className="paging" justify="between" align="center" gap="3" wrap="wrap">
          <Text size="1" color="gray">
            {query.data.length
              ? `${offset + 1}–${offset + query.data.length} matching outcomes`
              : 'No outcomes on this page'}
          </Text>
          <Flex gap="3">
            <Button
              variant="soft"
              size="1"
              disabled={!offset || query.isFetching || Boolean(limitedUntil)}
              onClick={() =>
                setParams(historyPageParams(params, Math.max(0, offset - limit)), {
                  state: location.state,
                })
              }
            >
              Previous
            </Button>
            <Button
              variant="soft"
              size="1"
              disabled={query.data.length < limit || query.isFetching || Boolean(limitedUntil)}
              onClick={() =>
                setParams(historyPageParams(params, offset + limit), { state: location.state })
              }
            >
              Next
            </Button>
          </Flex>
        </Flex>
      )}
      {Boolean(query.data?.length) && (
        <Text as="p" size="1" color="gray" mt="4">
          Only finished invocations appear here.
        </Text>
      )}
    </>
  );
}

function FunctionConfig({ item }: { item: FunctionDefinition }) {
  const [copyResult, setCopyResult] = useState<{
    id: FunctionDefinition['id'];
    version: FunctionDefinition['version'];
    copied: boolean;
  }>();
  const notice =
    copyResult?.id === item.id && copyResult.version === item.version ? copyResult : undefined;
  const configuration = JSON.stringify(functionInput(item), null, 2);
  return (
    <div className="definition m4-configuration">
      <Flex align="center" justify="between" wrap="wrap" gap="2">
        <Heading as="h2" size="3" weight="medium">
          Execution configuration
        </Heading>
        <Button
          type="button"
          size="1"
          variant="outline"
          onClick={async () => {
            const copied = await copyText(configuration);
            setCopyResult({ id: item.id, version: item.version, copied });
          }}
        >
          Copy configuration JSON
        </Button>
      </Flex>
      {notice && (
        <Text as="p" size="2" color="gray" role="status">
          {notice.copied
            ? `Configuration from version ${item.version} copied.`
            : `Select and copy the version ${item.version} configuration below.`}
        </Text>
      )}
      {notice && !notice.copied && (
        <TextArea
          aria-label="Reusable Function configuration JSON"
          readOnly
          rows={8}
          value={configuration}
        />
      )}
      <Facts
        rows={[
          ...(item.description ? [['Description', item.description] as [string, string]] : []),
          ['Image', <code>{item.image}</code>],
          ['Command', <ContainerEntries entries={item.command} empty="Image default" />],
          ['Arguments', <ContainerEntries entries={item.args} />],
          ['Timeout', `${item.timeout_seconds} seconds`],
          ['Retry limit', item.retry_limit],
          ['Group', item.resource_group_id || 'Ungrouped'],
        ]}
      />
      <details className="m4-detail-disclosure">
        <summary>Version and history retention</summary>
        <Facts
          rows={[
            ['Definition version', item.version],
            ['Successful invocations to retain', item.history_success],
            ['Failed invocations to retain', item.history_failed],
          ]}
        />
      </details>
      <Raw value={item} label="Definition fields" />
    </div>
  );
}

export function FunctionView() {
  const { limitedUntil } = useM4Operations();
  const { id = '' } = useParams();
  const { client, generation } = useSession();
  const rejected = useAdministrationAuthenticationError(client);
  const observation = useObservationWindow();
  const location = useLocation();
  const back = useBack('/functions');
  const backLabel = back.startsWith('/runs/') ? 'Back to Run' : 'Back to Functions';
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'configuration' ? 'configuration' : 'invocations';
  const query = useQuery({
    queryKey: ['m4', generation, 'function', id],
    enabled: !rejected,
    queryFn: () => withCredential(client!, () => client!.functionDefinition(id)),
    refetchInterval: (state) =>
      rejected ||
      observation.paused ||
      state.state.data?.ready ||
      state.state.data?.status === 'paused'
        ? false
        : observationDelay(state.state.error, observation.since),
    refetchIntervalInBackground: false,
    refetchOnReconnect: false,
  });
  const item = query.error ? undefined : query.data;
  const updateAccess = useFunctionUpdateAccess(item, !rejected);
  function refresh() {
    observation.restart();
    void updateAccess.refresh?.();
    return query.refetch();
  }
  if (rejected)
    return (
      <>
        <Back to={back}>{backLabel}</Back>
        <ErrorState error={rejected} />
      </>
    );
  if (query.isPending) return <Loading />;
  const versionDiffers = Boolean(
    item && item.active_revision_version != null && item.active_revision_version !== item.version,
  );
  return (
    <div className="workload-detail">
      <Back to={back}>{backLabel}</Back>
      <PageHeading
        title={item?.name ?? `Function #${id}`}
        action={
          <Flex gap="2" wrap="wrap">
            <Refresh
              label="Refresh definition"
              run={refresh}
              busy={query.isFetching || Boolean(limitedUntil)}
            />
            {item && (
              <>
                {!updateAccess.checking && !updateAccess.denied && (
                  <Button asChild size="2" variant="outline">
                    <Link to={`/functions/${id}/edit`} state={forwardState(location)}>
                      Edit function
                    </Link>
                  </Button>
                )}
                <M4Action
                  kind="function"
                  item={item}
                  disabled={Boolean(limitedUntil) || item.ready === false}
                />
              </>
            )}
          </Flex>
        }
      />
      {query.error && (
        <M4ReadError kind="function" error={query.error} retry={() => void refresh()} />
      )}
      {item && (
        <div className="workload-context">
          <State value={item.status} />
          {item.resource_group_id && (
            <Text size="1" color="gray">
              Group {item.resource_group_id}
            </Text>
          )}
        </div>
      )}
      {item?.status === 'paused' && (
        <M4Notice title="Function paused">New invocations are disabled.</M4Notice>
      )}
      {item && <SourceControlPanel kind="functions" id={String(item.id)} />}
      {item?.status === 'active' && (
        <section
          className={`m4-readiness ${item.ready && !versionDiffers ? 'is-ready' : 'needs-attention'}`}
          aria-label="Function execution readiness"
        >
          <Text as="p" size="2" weight="medium">
            {versionDiffers
              ? 'Execution version differs'
              : item.ready
                ? 'Ready to invoke'
                : observation.paused
                  ? 'Readiness check paused'
                  : 'Preparing this version'}
          </Text>
          {versionDiffers && (
            <Text as="p" size="1" color="gray" mt="2">
              The active execution version differs from this definition. Refresh to check progress.
            </Text>
          )}
          {!item.ready && (
            <Text as="p" size="1" color="gray" mt="2">
              {observation.paused
                ? 'Automatic checks stopped after two minutes. Refresh definition to check again.'
                : 'Invoke becomes available when this version is ready.'}
            </Text>
          )}
          <details className="m4-detail-disclosure" open={!item.ready || versionDiffers}>
            <summary>Version and observation</summary>
            <Facts
              rows={[
                ['Definition version', item.version],
                ['Active execution version', item.active_revision_version ?? 'Not observed'],
                [
                  'Last checked (UTC)',
                  <M4Time value={new Date(query.dataUpdatedAt).toISOString()} />,
                ],
              ]}
            />
          </details>
        </section>
      )}
      <Tabs.Root
        className="job-tabs"
        value={tab}
        onValueChange={(value) => {
          const next = new URLSearchParams(params);
          next.set('tab', value);
          setParams(next, { state: location.state });
        }}
      >
        <Tabs.List size="1">
          <Tabs.Trigger value="invocations">Invocations</Tabs.Trigger>
          <Tabs.Trigger value="configuration">Configuration</Tabs.Trigger>
        </Tabs.List>
        <Tabs.Content value="invocations" className="tab-content">
          {params.has('occurrence_key') ? (
            <FunctionOccurrenceLookup id={id} />
          ) : (
            <FunctionHistory id={id} />
          )}
        </Tabs.Content>
        <Tabs.Content value="configuration" className="tab-content">
          {item ? (
            <FunctionConfig item={item} />
          ) : (
            <Empty title="Configuration unavailable">
              You can still check the Invocations tab for results available to your account.
            </Empty>
          )}
        </Tabs.Content>
      </Tabs.Root>
    </div>
  );
}

export function FunctionRunView() {
  return (
    <WorkspaceLinkGuard subject="invocation">
      <FunctionRunDetail />
    </WorkspaceLinkGuard>
  );
}

function FunctionRunDetail() {
  const { limitedUntil } = useM4Operations();
  const { id = '', runId = '' } = useParams();
  const { client, generation, identity, account, targetTenant } = useSession();
  const rejected = useAdministrationAuthenticationError(client);
  const location = useLocation();
  const back = useBack(`/functions/${id}`);
  const backLabel = back.startsWith('/runs/') ? 'Back to Run' : 'Back to Invocations';
  const query = useQuery({
    queryKey: ['m4', generation, 'function-run', id, runId],
    enabled: !rejected,
    queryFn: () => withCredential(client!, () => client!.functionRun(id, runId)),
  });
  if (rejected)
    return (
      <>
        <Back to={back}>{backLabel}</Back>
        <ErrorState error={rejected} />
      </>
    );
  if (query.isPending) return <Loading />;
  if (query.error)
    return (
      <>
        <Back to={back}>{backLabel}</Back>
        <M4ReadError kind="function" error={query.error} retry={() => void query.refetch()} />
      </>
    );
  const item = query.data;
  const activeWorkspace = identity && workspaceID(identity, targetTenant);
  const workspace = account?.workspaces.find((entry) => entry.id === activeWorkspace);
  return (
    <>
      <Back to={back}>{backLabel}</Back>
      <PageHeading
        title={`Invocation ${item.run_id.slice(0, 8)}…${item.run_id.slice(-6)}`}
        action={
          <Flex gap="2" wrap="wrap">
            {workspace && <CopyWorkspaceLink workspace={workspace.id} subject="invocation" />}
            <Refresh run={() => query.refetch()} busy={query.isFetching || Boolean(limitedUntil)} />
          </Flex>
        }
      />
      <div className="run-meta">
        <State value={item.status} />
      </div>
      <div className="definition m4-configuration">
        <Heading as="h2" size="3" weight="medium">
          Execution outcome
        </Heading>
        <Facts
          rows={[
            [
              'Function',
              <Link
                className="record-link"
                to={`/functions/${item.function_id}?tab=configuration`}
                state={forwardState(location)}
              >
                Open current function
              </Link>,
            ],
            ['Execution revision', item.revision_id == null ? undefined : `#${item.revision_id}`],
            ['Definition version', item.definition_version],
            ['Triggered (UTC)', <M4Time value={item.triggered_at} />],
            ['Latest attempt started (UTC)', <M4Time value={item.started_at} />],
            ['Recorded finish (UTC)', <M4Time value={item.finished_at} />],
            [
              'Latest attempt duration',
              item.duration_ms == null ? 'Not recorded' : `${item.duration_ms.toLocaleString()} ms`,
            ],
            ['Trigger to recorded finish', elapsedToRecordedFinish(item)],
            [
              'Execution Run',
              item.occurrence_key ? (
                <FunctionExecutionRun
                  functionId={String(item.function_id)}
                  occurrence={item.occurrence_key}
                />
              ) : (
                'No execution match recorded'
              ),
            ],
          ]}
        />
        <details className="m4-detail-disclosure" aria-label="Recorded container configuration">
          <summary>Recorded container configuration</summary>
          {item.recorded_inputs ? (
            <Facts
              rows={[
                ['Image', <code>{item.recorded_inputs.image}</code>],
                [
                  'Command',
                  <ContainerEntries entries={item.recorded_inputs.command} empty="Image default" />,
                ],
                ['Arguments', <ContainerEntries entries={item.recorded_inputs.args} />],
              ]}
            />
          ) : (
            <Text as="p" size="2" color="gray">
              Recorded container inputs are unavailable for this invocation.
            </Text>
          )}
        </details>
        {item.status === 'failed' && Boolean(item.attempts?.length || item.last_attempt) && (
          <section className="run-investigation" aria-label="Failure investigation">
            <h2>Investigate failure</h2>
            <p>
              Select Read logs to see the task output and the final failure reason while the
              Kubernetes Job is retained.
            </p>
            <Button
              size="2"
              variant="ghost"
              onClick={() => {
                const evidence = document.getElementById('attempt-job-evidence');
                if (evidence instanceof HTMLDetailsElement) {
                  evidence.open = true;
                  evidence.focus();
                }
              }}
            >
              Container logs and Job evidence
            </Button>
          </section>
        )}
        <Raw value={item} label="Invocation identity and recorded fields" />
        <ExecutionLogs
          parent={{ kind: 'function', id: String(item.function_id), run: item.run_id }}
        />
        <AttemptLogs
          key={item.run_id}
          parent={{ kind: 'function', id, run: runId }}
          attempts={item.attempts}
          lastAttempt={item.last_attempt}
        />
      </div>
    </>
  );
}

function FunctionExecutionRun({
  functionId,
  occurrence,
}: {
  functionId: string;
  occurrence: string;
}) {
  const location = useLocation();
  const { client, generation } = useSession();
  const source = `function-${functionId}`;
  const workspace = new URLSearchParams(location.search).get('workspace');
  const lookup = useQuery({
    queryKey: ['function-invocation-execution', generation, source, occurrence],
    enabled: false,
    retry: false,
    queryFn: () =>
      withCredential(client!, async () => {
        if (!(await client!.supportsCorrelation())) {
          throw new Error('This installation does not support exact execution lookup.');
        }
        const runs = await client!.runs({
          source_uid: source,
          occurrence_key: occurrence,
          limit: 2,
        });
        return correlate(runs, source, occurrence) ?? null;
      }),
  });
  if (lookup.isFetching)
    return (
      <Text size="1" role="status">
        Looking up execution Run…
      </Text>
    );
  return (
    <Flex direction="column" align="start" gap="2">
      {lookup.error ? (
        <ErrorState
          error={lookup.error}
          retry={() => void lookup.refetch()}
          forbiddenHelp="Looking up the execution Run requires permission to list Runs in this workspace."
        />
      ) : lookup.data ? (
        <Link
          className="record-link"
          to={{
            pathname: `/runs/${lookup.data.id}`,
            search: workspace ? new URLSearchParams({ workspace }).toString() : '',
          }}
          state={forwardState(location)}
        >
          Open execution Run #{lookup.data.id}
        </Link>
      ) : (
        <>
          {lookup.data === null && <Text size="1">No matching execution Run was found.</Text>}
          <Button variant="outline" size="1" onClick={() => void lookup.refetch()}>
            Find execution Run
          </Button>
        </>
      )}
    </Flex>
  );
}
