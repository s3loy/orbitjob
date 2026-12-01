import { SourceControlPanel } from '../SourceControlPanel';
import { forwardState, returnState, useBack } from '../monitoring-state';
import { useState } from 'react';
import { Button, Flex, Heading, Select, Table, Tabs, Text, TextField } from '@radix-ui/themes';
import { Search } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { useSession } from '../session';
import { pageLimit, pageLimitParams, pageOffset, pageParams } from '../list-state';
import { PageHeading, Loading, ErrorState, Empty, Paging } from '../components';
import { Back, BudgetView, Facts, Raw, Refresh, ResourceActions, State } from '../monitoring-ui';
import { MonitoringCreate } from './MonitoringCreate';
import { MonitoringReceipts } from '../MonitoringReceipts';
import { MonitoringSourceLink } from '../MonitoringSourceLink';
import { CopyWorkspaceLink, SharedWorkspaceLink, WorkspaceLinkGuard } from '../SharedWorkspaceLink';
import { WorkspaceReference } from '../WorkspaceReference';
import { workspaceID } from '../workspace';
import { HistoryWindow } from '../HistoryWindow';
import { queryWindow } from '../api/query-window';
import { when } from '../format';
import type { Budget, Resource } from '../api/monitoring';
import { APIError } from '../api/transport';
import { useAdministrationAuthenticationError } from '../administration-state';
import { useCollectionCreateAccess } from '../collection-create-access';
import { withCredential } from '../credential-requests';
import { budgetReasonLabel, burnRateLabel, burnRateReportingLimit } from '../monitoring-budget';
import { copyText } from '../clipboard';
import '../monitoring.css';

function windowLabel(type: string, duration: string) {
  return type === 'calendar'
    ? 'Calendar month'
    : type === 'quarterly'
      ? 'Calendar quarter'
      : `${duration} rolling`;
}
function monitoringLabel(value: string) {
  if (value === 'http_health') return 'HTTP health';
  return (value[0]?.toUpperCase() ?? '') + value.slice(1).replaceAll('_', ' ');
}

function recordedID(params: URLSearchParams, name: string) {
  const value = params.get(name) ?? '';
  return /^[1-9]\d{0,18}$/.test(value) ? value : '';
}

const durationComparisons = new Map([
  ['==', 'equal to'],
  ['!=', 'different from'],
  ['<', 'under'],
  ['<=', 'at most'],
  ['>', 'over'],
  ['>=', 'at least'],
]);

function indicatorRule(criteria: Record<string, unknown>, type: string) {
  const keys = Object.keys(criteria);
  if (!keys.length) {
    if (type === 'availability') return 'Successful runs';
    if (type === 'custom') return 'All recorded outcomes';
    return;
  }
  if (keys.some((key) => key !== 'status' && key !== 'duration_ms')) return;
  const status = criteria.status;
  if ('status' in criteria && status !== 'success' && status !== 'failed') return;
  const outcome =
    status === 'success' ? 'Successful runs' : status === 'failed' ? 'Failed runs' : 'Runs';
  if (!('duration_ms' in criteria)) return outcome;
  const duration = criteria.duration_ms;
  const condition = typeof duration === 'number' ? { op: '==', value: duration } : duration;
  if (
    !condition ||
    typeof condition !== 'object' ||
    !('op' in condition) ||
    !('value' in condition)
  )
    return;
  const { op, value } = condition;
  if (typeof op !== 'string' || typeof value !== 'number' || !Number.isFinite(value) || value < 0)
    return;
  const comparison = durationComparisons.get(op);
  if (comparison) return `${outcome} with recorded duration ${comparison} ${value} ms`;
}

export function MonitoringList({ resource }: { resource: Resource | 'slo-alerts' }) {
  const session = useSession();
  const { client, generation } = session;
  const rejected = useAdministrationAuthenticationError(client);
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const offset = pageOffset(params);
  const limit = pageLimit(params);
  const search = params.get('search') ?? '';
  const groups = resource === 'checks' ? params.getAll('resource_group_id') : [];
  const group = groups[0];
  const badGroup =
    groups.length > 1 || (group !== undefined && !/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/.test(group));
  const groupUnavailable = group !== undefined && session.mode === 'demo';
  const workspaceIDs = group ? params.getAll('workspace') : [];
  const sharedWorkspace =
    workspaceIDs.length === 1
      ? session.account?.workspaces.find((entry) => entry.id === workspaceIDs[0])
      : undefined;
  const needsWorkspace =
    workspaceIDs.length > 0 &&
    (!sharedWorkspace ||
      sharedWorkspace.id !== workspaceID(session.identity, session.targetTenant));
  const checkCreation = useCollectionCreateAccess('check', resource === 'checks' && !group);
  const checkCreateAvailable = !checkCreation.checking && checkCreation.allowed !== false;
  const supportedStatuses =
    resource === 'checks'
      ? ['active', 'paused']
      : resource === 'slo-alerts'
        ? ['active', 'resolved']
        : [];
  const status = supportedStatuses.includes(params.get('status') ?? '')
    ? params.get('status')!
    : '';
  const filter = {
    limit,
    offset,
    status,
    ...(resource !== 'slo-alerts' ? { search } : {}),
    ...(group ? { resource_group_id: group } : {}),
  };
  const query = useQuery({
    queryKey: ['monitoring', generation, resource, filter],
    enabled: !rejected && !badGroup && !groupUnavailable && !needsWorkspace,
    queryFn: () =>
      withCredential(client!, async () => {
        if (resource === 'checks')
          return (await client!.checks(filter)).map((i) => ({
            id: i.id,
            name: i.name,
            type: '',
            state: i.status,
            detail: i.status === 'active' && i.next_run_at ? when(i.next_run_at) : 'Not scheduled',
            extra: monitoringLabel(i.schedule_type),
            reference: null,
          }));
        if (resource === 'slis')
          return (await client!.slis(filter)).map((i) => ({
            id: i.id,
            name: i.name,
            type: monitoringLabel(i.sli_type),
            state: '',
            detail: monitoringLabel(i.source_type),
            extra: monitoringLabel(i.aggregation),
            reference: null,
          }));
        if (resource === 'slos')
          return (await client!.slos(filter)).map((i) => ({
            id: i.id,
            name: i.name,
            type: `${Number((i.target * 100).toFixed(6))}%`,
            state: i.status,
            detail: windowLabel(i.window_type, i.window_duration),
            extra: '',
            reference: { to: `/slis/${i.sli_id}`, name: `SLI #${i.sli_id}` },
          }));
        return (await client!.alerts(filter)).map((i) => ({
          id: i.id,
          name: `Alert #${i.id}`,
          type: monitoringLabel(i.alert_type),
          state: i.status,
          detail: when(i.triggered_at),
          extra: burnRateLabel(i.burn_rate),
          reference: { to: `/slos/${i.slo_id}`, name: `SLO #${i.slo_id}` },
        }));
      }),
  });
  const items =
    resource === 'slo-alerts'
      ? (query.data?.filter((item) =>
          `${item.name} ${item.id}`.toLowerCase().includes(search.toLowerCase()),
        ) ?? [])
      : (query.data ?? []);
  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (resource !== 'slo-alerts' || key !== 'search') {
      next.delete('page');
      next.delete('offset');
    }
    setParams(next, { replace: true, state: location.state });
  }
  if (badGroup || groupUnavailable)
    return (
      <>
        <PageHeading title="Checks" />
        <ErrorState
          error={
            new Error(
              groupUnavailable
                ? 'Open a resource group link in its installation.'
                : 'The Checks link has an invalid resource group ID.',
            )
          }
        />
      </>
    );
  if (needsWorkspace) return <SharedWorkspaceLink subject="Checks" target={sharedWorkspace} />;
  return (
    <>
      <PageHeading
        title={
          resource === 'checks'
            ? 'Checks'
            : resource === 'slis'
              ? 'Indicators'
              : resource === 'slo-alerts'
                ? 'Alerts'
                : 'Service objectives'
        }
        action={
          <Flex gap="2">
            <Refresh run={() => query.refetch()} busy={query.isFetching || !!rejected} />
            {resource !== 'slo-alerts' &&
              !group &&
              (resource !== 'checks' || checkCreateAvailable) && (
                <MonitoringCreate
                  resource={resource}
                  authorizationError={
                    rejected ??
                    (query.error instanceof APIError && query.error.status === 401
                      ? query.error
                      : undefined)
                  }
                />
              )}
          </Flex>
        }
      />
      {resource !== 'slo-alerts' && <MonitoringReceipts resource={resource} />}
      {group && (
        <Flex gap="2" align="center" wrap="wrap">
          <Text size="2">Resource group</Text>
          <WorkspaceReference value={group} label="Resource group ID" />
        </Flex>
      )}
      {resource !== 'checks' && (
        <nav className="module-tabs monitoring-tabs" aria-label="SLO sections">
          {[
            ['slos', 'Objectives'],
            ['slis', 'SLIs'],
            ['slo-alerts', 'Alerts'],
          ].map(([path, name]) => (
            <Link key={path} to={`/${path}`} aria-current={resource === path ? 'page' : undefined}>
              {name}
            </Link>
          ))}
        </nav>
      )}
      <Flex className="list-tools" align="center" gap="3" wrap="wrap">
        <TextField.Root
          type="search"
          aria-label={resource === 'slo-alerts' ? 'Filter alerts on this page' : 'Search records'}
          size="2"
          placeholder={resource === 'slo-alerts' ? 'Filter this alert page' : 'Search by name'}
          value={search}
          disabled={!!rejected}
          onChange={(e) => update('search', e.target.value)}
        >
          <TextField.Slot>
            <Search size={14} aria-hidden="true" />
          </TextField.Slot>
        </TextField.Root>
        {supportedStatuses.length > 0 && (
          <Select.Root
            size="2"
            disabled={!!rejected}
            value={status || '__all__'}
            onValueChange={(v) => update('status', v === '__all__' ? '' : v)}
          >
            <Select.Trigger aria-label="Status" />
            <Select.Content>
              <Select.Item value="__all__">All statuses</Select.Item>
              {supportedStatuses.map((s) => (
                <Select.Item key={s} value={s}>
                  {s[0].toUpperCase() + s.slice(1)}
                </Select.Item>
              ))}
            </Select.Content>
          </Select.Root>
        )}
        {resource === 'slo-alerts' && search && query.data && !query.error && !rejected && (
          <Text size="1" color="gray" className="loaded-count">
            {items.length} of {query.data.length} match on this page
          </Text>
        )}
      </Flex>
      {rejected ? (
        <ErrorState error={rejected} />
      ) : query.isPending ? (
        <Loading />
      ) : query.error ? (
        <ErrorState error={query.error} retry={() => void query.refetch()} />
      ) : !items.length ? (
        <Empty
          title={
            search
              ? resource === 'slo-alerts'
                ? 'No matches on this alert page'
                : 'No matching records'
              : 'No records on this page'
          }
        >
          {search
            ? resource === 'slo-alerts'
              ? 'Clear the search or visit another page.'
              : 'Clear or change the search.'
            : status
              ? 'Choose All statuses to clear the filter.'
              : offset
                ? 'Return to an earlier page.'
                : resource === 'slo-alerts'
                  ? 'Alerts appear when an objective exceeds its burn threshold.'
                  : group
                    ? 'There are no checks in this resource group.'
                    : 'Use New to create the first record.'}
        </Empty>
      ) : (
        <Table.Root className="ledger-table monitoring-table monitoring-records" size="1">
          <Table.Header>
            <Table.Row>
              <Table.ColumnHeaderCell className="monitor-name">
                {resource === 'checks'
                  ? 'Check'
                  : resource === 'slos'
                    ? 'Objective'
                    : resource === 'slis'
                      ? 'Indicator'
                      : 'Alert'}
              </Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell
                className={resource === 'slos' ? 'monitoring-number' : undefined}
              >
                {resource === 'checks' ? 'Scheduling' : resource === 'slos' ? 'Target' : 'Type'}
              </Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell>
                {resource === 'checks'
                  ? 'Schedule type'
                  : resource === 'slis'
                    ? 'Aggregation'
                    : 'State'}
              </Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell className="hide-mobile">
                {resource === 'checks'
                  ? 'Next scheduled'
                  : resource === 'slos'
                    ? 'Window'
                    : resource === 'slis'
                      ? 'Source'
                      : 'Triggered'}
              </Table.ColumnHeaderCell>
              {resource === 'slo-alerts' && (
                <Table.ColumnHeaderCell className="monitoring-number">
                  Burn at trigger
                </Table.ColumnHeaderCell>
              )}
              {(resource === 'slo-alerts' || resource === 'slos') && (
                <Table.ColumnHeaderCell className="hide-mobile">
                  {resource === 'slo-alerts' ? 'Objective' : 'Indicator'}
                </Table.ColumnHeaderCell>
              )}
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {items.map((i) => (
              <Table.Row key={String(i.id)}>
                <Table.RowHeaderCell>
                  <Link
                    className="record-link"
                    to={`/${resource}/${i.id}`}
                    state={forwardState(location)}
                  >
                    {i.name}
                  </Link>
                  <span className="monitoring-row-meta">{i.detail}</span>
                </Table.RowHeaderCell>
                <Table.Cell className={resource === 'slos' ? 'monitoring-number' : undefined}>
                  {resource === 'checks' ? <State value={i.state} /> : i.type}
                </Table.Cell>
                <Table.Cell>
                  {resource === 'checks' ? i.extra : i.state ? <State value={i.state} /> : i.extra}
                </Table.Cell>
                <Table.Cell className="hide-mobile">{i.detail}</Table.Cell>
                {resource === 'slo-alerts' && (
                  <Table.Cell className="monitoring-number">{i.extra}</Table.Cell>
                )}
                {i.reference && (
                  <Table.Cell className="hide-mobile">
                    <Link
                      className="record-link"
                      to={i.reference.to}
                      state={forwardState(location)}
                    >
                      {i.reference.name}
                    </Link>
                  </Table.Cell>
                )}
              </Table.Row>
            ))}
          </Table.Body>
        </Table.Root>
      )}
      {query.data && !query.error && !rejected && (
        <Paging
          limit={limit}
          setLimit={(n) => setParams(pageLimitParams(params, n), { state: location.state })}
          offset={offset}
          count={query.data.length}
          setOffset={(n) => setParams(pageParams(params, n))}
        />
      )}
    </>
  );
}
export function CheckView() {
  const { id = '' } = useParams();
  const { client, generation } = useSession();
  const rejected = useAdministrationAuthenticationError(client);
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const back = useBack('/checks');
  const offset = pageOffset(params);
  const limit = pageLimit(params);
  const tab = params.get('tab') === 'configuration' ? 'configuration' : 'results';
  const status = ['pending', 'running', 'success', 'failed'].includes(params.get('status') ?? '')
    ? params.get('status')!
    : '';
  const alertID = recordedID(params, 'alert_id');
  const objectiveID = recordedID(params, 'alert_slo_id');
  const indicatorID = recordedID(params, 'alert_sli_id');
  const hasRange = params.has('created_from') || params.has('created_before');
  const rangeSupport = useQuery({
    queryKey: ['monitoring', generation, 'check-result-window'],
    queryFn: () => withCredential(client!, () => client!.supportsCheckResultWindow()),
    enabled: !rejected && tab === 'results',
    retry: false,
  });
  const range = rangeSupport.data === true && !rangeSupport.isError ? queryWindow(params) : {};
  const query = useQuery({
    queryKey: ['monitoring', generation, 'check', id],
    queryFn: () => withCredential(client!, () => client!.check(id)),
    enabled: !rejected,
  });
  const alertContext = useQuery({
    queryKey: [
      'monitoring',
      generation,
      'check-alert-context',
      id,
      alertID,
      objectiveID,
      indicatorID,
    ],
    enabled:
      !rejected &&
      !query.error &&
      String(query.data?.id) === id &&
      Boolean(alertID && objectiveID && indicatorID) &&
      tab === 'results',
    retry: false,
    staleTime: 0,
    queryFn: () =>
      withCredential(client!, async () => {
        const alert = await client!.alert(alertID);
        if (String(alert.id) !== alertID || String(alert.slo_id) !== objectiveID) return null;
        const objective = await client!.slo(objectiveID);
        if (String(objective.id) !== objectiveID || String(objective.sli_id) !== indicatorID)
          return null;
        const indicator = await client!.sli(indicatorID);
        return String(indicator.id) === indicatorID &&
          indicator.source_config.source_uid === `check-${id}`
          ? alert
          : null;
      }),
  });
  const linkedAlert = alertContext.error || alertContext.isFetching ? undefined : alertContext.data;
  const resultFilter = {
    check_id: id,
    limit,
    offset,
    status,
    created_from: range.created_from,
    created_before: range.created_before,
  };
  const results = useQuery({
    queryKey: ['monitoring', generation, 'check-results', resultFilter],
    queryFn: () => withCredential(client!, () => client!.checkResults(resultFilter)),
    enabled:
      !rejected &&
      Boolean(query.data) &&
      tab === 'results' &&
      !range.error &&
      (!hasRange || !rangeSupport.isPending),
  });
  if (rejected)
    return (
      <>
        <MonitoringReceipts resource="checks" id={id} />
        <Back to={back}>Back to Checks</Back>
        <ErrorState error={rejected} />
      </>
    );
  if (query.isPending) return <Loading />;
  if (query.error)
    return (
      <>
        <MonitoringReceipts resource="checks" id={id} />
        <Back to={back}>Back to Checks</Back>
        <ErrorState error={query.error} retry={() => void query.refetch()} />
      </>
    );
  const item = query.data;
  const nextScheduled =
    item.status === 'active' && item.next_run_at !== '0001-01-01T00:00:00Z'
      ? item.next_run_at
      : undefined;
  const resultsFiltered = Boolean(status || range.created_from || range.created_before);
  function changeResultStatus(value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set('status', value);
    else next.delete('status');
    next.delete('page');
    next.delete('offset');
    setParams(next, { state: location.state });
  }
  const resultStatus = (
    <Select.Root
      size="1"
      value={status || '__all__'}
      onValueChange={(value) => changeResultStatus(value === '__all__' ? '' : value)}
    >
      <Select.Trigger aria-label="Result status" />
      <Select.Content>
        <Select.Item value="__all__">All results</Select.Item>
        {['pending', 'running', 'success', 'failed'].map((s) => (
          <Select.Item value={s} key={s}>
            {s[0].toUpperCase() + s.slice(1)}
          </Select.Item>
        ))}
      </Select.Content>
    </Select.Root>
  );
  return (
    <>
      <MonitoringReceipts resource="checks" id={id} />
      <Back to={back}>Back to Checks</Back>
      <PageHeading
        title={item.name}
        action={
          <Flex align="center" gap="3" wrap="wrap">
            <State value={item.status} />
            <Link
              className="text-link monitoring-next-action"
              to={`/slis?create=1&source_uid=check-${item.id}`}
              state={forwardState(location)}
            >
              Create indicator
            </Link>
            <Refresh
              run={() => {
                void query.refetch();
                if (results.isEnabled) void results.refetch();
                if (alertContext.isEnabled) void alertContext.refetch();
              }}
            />
            <ResourceActions
              resource="checks"
              placement="primary"
              item={item}
              refresh={() => query.refetch()}
              back={back}
            />
          </Flex>
        }
      />
      <SourceControlPanel kind="checks" id={String(item.id)} />
      <Tabs.Root
        className="job-tabs monitoring-detail-tabs"
        value={tab}
        onValueChange={(v) => {
          const p = new URLSearchParams(params);
          p.set('tab', v);
          setParams(p, { state: location.state });
        }}
      >
        <Tabs.List size="1">
          <Tabs.Trigger value="results">Results</Tabs.Trigger>
          <Tabs.Trigger value="configuration">Configuration</Tabs.Trigger>
        </Tabs.List>
        <Tabs.Content className="tab-content" value="results">
          <Text as="p" size="2" color="gray" mb="3" role="status" aria-label="Check schedule">
            {nextScheduled ? (
              <>
                <Text weight="medium">Next scheduled</Text>{' '}
                <time dateTime={nextScheduled}>{when(nextScheduled, 'UTC')}</time>. Refresh to check
                for recorded results.
              </>
            ) : item.status === 'paused' ? (
              'Schedule paused.'
            ) : (
              'Next scheduled time not recorded.'
            )}
          </Text>
          {linkedAlert && (
            <section className="operation-notice" aria-label="Alert investigation">
              Alert #{linkedAlert.id} triggered at{' '}
              <time dateTime={linkedAlert.triggered_at}>{linkedAlert.triggered_at}</time>.
              {rangeSupport.data === true && !rangeSupport.isError
                ? ' Choose a recorded-time range to review nearby results from the objective’s current Check.'
                : ' Review nearby results from the objective’s current Check.'}{' '}
              The alert records an aggregate burn rate.
            </section>
          )}
          {rangeSupport.data === true && !rangeSupport.isError ? (
            <HistoryWindow
              params={params}
              change={(p) => setParams(p, { state: location.state })}
              timestamp="Recorded time"
              leading={resultStatus}
            />
          ) : (
            <>
              <Flex align="center" mb="3">
                {resultStatus}
              </Flex>
              {hasRange && !rangeSupport.isPending && (
                <div className="operation-notice" role="status">
                  Recorded-time filtering is unavailable on this installation. The results below use
                  the selected status and no time limits.
                </div>
              )}
            </>
          )}
          {range.error ? (
            <Empty title="Check the recorded time range">{range.error}</Empty>
          ) : results.isPending ? (
            <Loading />
          ) : results.error ? (
            <ErrorState error={results.error} retry={() => void results.refetch()} />
          ) : (
            <>
              {!results.data.length ? (
                <Empty title={resultsFiltered ? 'No matching results' : 'No recorded results'}>
                  {resultsFiltered
                    ? 'Change the selected filters to review other results.'
                    : item.status === 'active'
                      ? 'Wait for a scheduled execution, then refresh.'
                      : item.status === 'paused'
                        ? 'The schedule is paused.'
                        : 'Refresh to check for newly recorded results.'}
                  {status && (
                    <>
                      {' '}
                      <Button
                        size="1"
                        variant="ghost"
                        color="blue"
                        ml="2"
                        onClick={() => changeResultStatus('')}
                      >
                        Clear status filter
                      </Button>
                    </>
                  )}
                </Empty>
              ) : (
                <Table.Root className="ledger-table monitoring-records" size="1">
                  <Table.Header>
                    <Table.Row>
                      <Table.ColumnHeaderCell>Result</Table.ColumnHeaderCell>
                      <Table.ColumnHeaderCell>State</Table.ColumnHeaderCell>
                      <Table.ColumnHeaderCell className="monitoring-number">
                        Duration
                      </Table.ColumnHeaderCell>
                      <Table.ColumnHeaderCell className="hide-mobile">
                        Recorded (UTC)
                      </Table.ColumnHeaderCell>
                    </Table.Row>
                  </Table.Header>
                  <Table.Body>
                    {results.data.map((r) => (
                      <Table.Row key={String(r.id)}>
                        <Table.RowHeaderCell>
                          <Link
                            className="record-link"
                            to={`/check-results/${r.id}`}
                            state={forwardState(location)}
                          >
                            #{r.id}
                          </Link>
                          <span className="monitoring-row-meta">{when(r.created_at, 'UTC')}</span>
                        </Table.RowHeaderCell>
                        <Table.Cell>
                          <State value={r.status} />
                        </Table.Cell>
                        <Table.Cell className="monitoring-number">
                          {r.duration_ms == null ? 'Not recorded' : `${r.duration_ms} ms`}
                        </Table.Cell>
                        <Table.Cell className="hide-mobile">{when(r.created_at, 'UTC')}</Table.Cell>
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table.Root>
              )}
              <Paging
                limit={limit}
                setLimit={(n) => setParams(pageLimitParams(params, n), { state: location.state })}
                offset={offset}
                count={results.data.length}
                setOffset={(n) => setParams(pageParams(params, n), { state: location.state })}
              />
            </>
          )}
        </Tabs.Content>
        <Tabs.Content className="tab-content" value="configuration">
          <section className="monitoring-details" aria-label="Check configuration">
            <Facts
              rows={[
                ...(item.description
                  ? ([['Description', item.description]] as [string, string][])
                  : []),
                ['Check type', monitoringLabel(item.check_type)],
                ['URL', String(item.check_config.url ?? 'Not recorded')],
                ['Method', String(item.check_config.method ?? 'GET')],
                ['Expected status', String(item.check_config.expected_status ?? 200)],
                [
                  'Schedule',
                  item.schedule_type === 'cron'
                    ? item.cron_expr
                    : `Every ${item.interval_sec} seconds`,
                ],
                ['Timezone', item.timezone],
                [
                  'Next scheduled',
                  item.status === 'active' && item.next_run_at
                    ? when(item.next_run_at)
                    : 'Not scheduled',
                ],
                ['Timeout', `${item.timeout_sec} seconds`],
                ['Retry limit', item.retry_limit],
              ]}
            />
            <details className="advanced-details">
              <summary>Check details</summary>
              <Facts
                rows={[
                  ['Version', item.version],
                  ['Source ID', <code>check-{item.id}</code>],
                  ['Created', when(item.created_at)],
                ]}
              />
              <Raw value={item} label="Raw definition" />
            </details>
          </section>
        </Tabs.Content>
      </Tabs.Root>
      <details className="monitoring-manage">
        <summary>Manage Check</summary>
        <ResourceActions
          resource="checks"
          placement="manage"
          item={item}
          refresh={() => query.refetch()}
          back={back}
        />
      </details>
    </>
  );
}
export function CheckResultView() {
  return (
    <WorkspaceLinkGuard subject="Check result">
      <CheckResultDetail />
    </WorkspaceLinkGuard>
  );
}

function CheckResultDetail() {
  const location = useLocation();
  const { id = '' } = useParams();
  const { client, generation, account, identity, targetTenant } = useSession();
  const [copiedRun, setCopiedRun] = useState<{ id: string; copied: boolean }>();
  const rejected = useAdministrationAuthenticationError(client);
  const query = useQuery({
    queryKey: ['monitoring', generation, 'result', id],
    queryFn: () => withCredential(client!, () => client!.checkResult(id)),
    enabled: !rejected,
  });
  const back = useBack(query.data ? `/checks/${query.data.check_id}` : '/checks');
  const backLabel = back.startsWith('/runs/') ? 'Back to Run' : 'Back to Check results';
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
        <ErrorState error={query.error} retry={() => void query.refetch()} />
      </>
    );
  const item = query.data;
  const schedule = item.scheduled_at === '0001-01-01T00:00:00Z' ? '' : item.scheduled_at;
  const activeWorkspace = workspaceID(identity, targetTenant);
  const workspace = account?.workspaces.find(
    (entry) => entry.id === activeWorkspace && entry.id === item.tenant_id,
  );
  const executionPath = item.execution_run_id ? `/runs/${item.execution_run_id}` : '';
  return (
    <>
      <Back to={back}>{backLabel}</Back>
      <PageHeading
        title={`Result #${item.id}`}
        action={
          <Flex align="center" gap="3" wrap="wrap">
            <State value={item.status} />
            {workspace && <CopyWorkspaceLink workspace={workspace.id} subject="Check result" />}
            <Refresh run={() => query.refetch()} busy={query.isFetching} />
          </Flex>
        }
      />
      <div className="monitoring-details">
        <Facts
          rows={[
            [
              'Check',
              <Link
                className="record-link"
                to={
                  back.split('?')[0] === `/checks/${item.check_id}`
                    ? back
                    : `/checks/${item.check_id}`
                }
                state={
                  back.split('?')[0] === `/checks/${item.check_id}`
                    ? returnState(location.state, back)
                    : forwardState(location)
                }
              >
                Check #{item.check_id}
              </Link>,
            ],
            [
              'Execution run ID',
              item.run_id ? (
                <>
                  <Flex align="center" gap="3" wrap="wrap">
                    <code>{item.run_id}</code>
                    <Button
                      type="button"
                      size="1"
                      color="gray"
                      variant="ghost"
                      aria-label="Copy execution run ID"
                      onClick={() =>
                        void copyText(item.run_id).then((copied) =>
                          setCopiedRun({ id: item.run_id, copied }),
                        )
                      }
                    >
                      Copy ID
                    </Button>
                  </Flex>
                  {copiedRun?.id === item.run_id && (
                    <Text as="p" size="1" role="status">
                      {copiedRun.copied
                        ? 'Execution run ID copied.'
                        : 'Select the execution run ID above and copy it.'}
                    </Text>
                  )}
                </>
              ) : null,
            ],
            ['Scheduled', when(schedule, 'UTC')],
            ['Started', when(item.started_at, 'UTC')],
            ['Finished', when(item.finished_at, 'UTC')],
            ['Recorded', when(item.created_at, 'UTC')],
            ['Duration', item.duration_ms == null ? 'Not recorded' : `${item.duration_ms} ms`],
            ['Severity', item.severity || 'Not recorded'],
          ]}
        />
        {item.recorded_probe && (
          <section className="attempt-evidence" aria-label="Recorded HTTP probe">
            <Heading as="h2" size="3">
              Recorded HTTP probe
            </Heading>
            <Facts
              rows={[
                ['Check version', String(item.recorded_probe.check_version)],
                ['Probe revision', `#${item.recorded_probe.revision_id}`],
                ['Method', item.recorded_probe.method],
                ['Expected HTTP status', String(item.recorded_probe.expected_status)],
                ['Timeout', `${item.recorded_probe.timeout_seconds} s`],
              ]}
            />
          </section>
        )}
        <section className="attempt-evidence">
          <Text size="2" weight="medium">
            Response and evaluation
          </Text>
          {Object.keys(item.output).length ? (
            <Raw value={item.output} label="Response payload" />
          ) : (
            <Text as="p" size="2" color="gray" mt="2">
              No response was recorded.
            </Text>
          )}
          {Object.keys(item.evaluation_result).length ? (
            <Raw value={item.evaluation_result} label="Evaluation details" />
          ) : (
            <Text as="p" size="2" color="gray" mt="2">
              No evaluation details recorded.
            </Text>
          )}
          {executionPath && back.split('?')[0] !== executionPath && (
            <Flex mt="3" direction="column" align="start" gap="1">
              <Link className="record-link" to={executionPath} state={forwardState(location)}>
                Open execution Run #{item.execution_run_id}
              </Link>
              {item.status === 'failed' && (
                <Text size="2" color="gray">
                  Review Execution output and the recorded attempts for the failure evidence.
                </Text>
              )}
            </Flex>
          )}
          {item.status === 'failed' && !Object.keys(item.output).length && (
            <Text as="p" size="2" mt="3">
              {!item.recorded_probe && 'Recorded probe settings are unavailable. '}
              For a future probe, verify the expected status and reachability from the workload
              network.{' '}
              <Link
                className="record-link"
                to={`/checks/${item.check_id}?tab=configuration`}
                state={forwardState(location)}
              >
                Review current check settings
              </Link>
            </Text>
          )}
        </section>
        <Raw value={item} label="Result details" />
      </div>
    </>
  );
}
export function SLOView() {
  const { id = '' } = useParams();
  const { client, generation } = useSession();
  const rejected = useAdministrationAuthenticationError(client);
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const back = useBack('/slos');
  const offset = pageOffset(params);
  const limit = pageLimit(params);
  const tab = ['history', 'alerts'].includes(params.get('tab') ?? '')
    ? params.get('tab')!
    : 'budget';
  const budgetID = recordedID(params, 'budget_id');
  const selectedBudget = tab === 'history' && params.has('budget_id');
  const invalidBudget = selectedBudget && !budgetID;
  const query = useQuery({
    queryKey: ['monitoring', generation, 'slo', id],
    queryFn: () => withCredential(client!, () => client!.slo(id)),
    enabled: !rejected,
  });
  const budget = useQuery({
    queryKey: ['monitoring', generation, 'budget', id],
    queryFn: () => withCredential(client!, () => client!.budget(id)),
    enabled: !rejected && Boolean(query.data) && tab === 'budget',
  });
  const history = useQuery({
    queryKey: ['monitoring', generation, 'budgets', id, limit, offset, budgetID],
    queryFn: () =>
      withCredential(client!, () =>
        client!.budgets(id, budgetID ? { budget_id: budgetID, limit: 1 } : { limit, offset }),
      ),
    enabled: !rejected && Boolean(query.data) && tab === 'history' && !invalidBudget,
  });
  const historyRows = budgetID
    ? history.data?.filter((row) => String(row.id) === budgetID)
    : history.data;
  const alerts = useQuery({
    queryKey: ['monitoring', generation, 'alerts', id, limit, offset],
    queryFn: () => withCredential(client!, () => client!.alerts({ slo_id: id, limit, offset })),
    enabled: !rejected && Boolean(query.data) && tab === 'alerts',
  });
  if (rejected)
    return (
      <>
        <MonitoringReceipts resource="slos" id={id} />
        <Back to={back}>Back to Objectives</Back>
        <ErrorState error={rejected} />
      </>
    );
  if (query.isPending) return <Loading />;
  if (query.error)
    return (
      <>
        <MonitoringReceipts resource="slos" id={id} />
        <Back to={back}>Back to Objectives</Back>
        <ErrorState error={query.error} retry={() => void query.refetch()} />
      </>
    );
  const item = query.data;
  const alertID = recordedID(params, 'alert_id');
  const indicatorSearch = alertID
    ? new URLSearchParams({ alert_id: alertID, alert_slo_id: String(item.id) }).toString()
    : '';
  function budgetHistorySearch(id?: Budget['id']) {
    const next = new URLSearchParams(params);
    next.delete('page');
    next.delete('offset');
    if (id) next.set('budget_id', String(id));
    else next.delete('budget_id');
    return `?${next}`;
  }
  return (
    <>
      <MonitoringReceipts resource="slos" id={id} />
      <Back to={back}>Back to Objectives</Back>
      <PageHeading
        title={item.name}
        action={
          <Flex align="center" gap="3" wrap="wrap">
            <State value={item.status} />
            <Link
              className="record-link monitoring-next-action"
              to={{ pathname: `/slis/${item.sli_id}`, search: indicatorSearch }}
              state={forwardState(location)}
            >
              SLI #{item.sli_id}
            </Link>
            <Refresh
              run={() => {
                void query.refetch();
                if (tab === 'budget') void budget.refetch();
                if (tab === 'history' && !invalidBudget) void history.refetch();
                if (tab === 'alerts') void alerts.refetch();
              }}
            />
            <ResourceActions
              resource="slos"
              placement="primary"
              item={item}
              refresh={() => query.refetch()}
              back={back}
            />
          </Flex>
        }
      />
      <Tabs.Root
        className="job-tabs monitoring-detail-tabs"
        value={tab}
        onValueChange={(v) => {
          const p = new URLSearchParams(params);
          p.delete('page');
          p.delete('offset');
          p.delete('budget_id');
          p.set('tab', v);
          setParams(p, { state: location.state });
        }}
      >
        <Tabs.List size="1">
          {['budget', 'history', 'alerts'].map((v) => (
            <Tabs.Trigger key={v} value={v}>
              {v[0].toUpperCase() + v.slice(1)}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        <Tabs.Content value="budget" className="tab-content monitoring-budget-content">
          {budget.isPending ? (
            <Loading />
          ) : budget.error ? (
            <ErrorState error={budget.error} retry={() => void budget.refetch()} />
          ) : (
            <BudgetView budget={budget.data} />
          )}
          <section className="budget-context monitoring-details" aria-label="Objective settings">
            <Heading as="h2" size="3" weight="medium">
              Objective settings
            </Heading>
            <Facts
              rows={[
                ...(item.description
                  ? ([['Description', item.description]] as [string, string][])
                  : []),
                ['Target', `${Number((item.target * 100).toFixed(6))}%`],
                ['Evaluation window', windowLabel(item.window_type, item.window_duration)],
                ['Fast burn threshold', `${item.alert_fast_burn_rate}×`],
                ['Slow burn threshold', `${item.alert_slow_burn_rate}×`],
              ]}
            />
            <Raw value={item} label="Objective details" />
          </section>
        </Tabs.Content>
        <Tabs.Content value="history" className="tab-content">
          {selectedBudget && (
            <Link
              className="record-link"
              to={{ search: budgetHistorySearch() }}
              state={location.state}
            >
              Back to budget history
            </Link>
          )}
          {invalidBudget ? (
            <Empty title="Invalid budget window">Open budget history to select a record.</Empty>
          ) : history.isPending ? (
            <Loading />
          ) : history.error ? (
            <ErrorState
              error={history.error}
              retry={() => void history.refetch()}
              forbiddenHelp="Budget history requires slo:ListBudgets on this objective in the selected workspace."
            />
          ) : (
            <>
              {selectedBudget && historyRows?.length === 1 && (
                <Heading as="h2" size="3" weight="medium" mt="3" mb="3">
                  Budget window #{budgetID}
                </Heading>
              )}
              {!historyRows?.length && selectedBudget ? (
                <Empty title="Budget window unavailable">
                  Open budget history to check which windows are available.
                </Empty>
              ) : !historyRows?.length ? (
                <Empty title="No budget history">
                  Recorded windows will appear after evaluation.
                </Empty>
              ) : (
                <Table.Root className="ledger-table budget-history monitoring-records" size="1">
                  <Table.Header>
                    <Table.Row>
                      <Table.ColumnHeaderCell>Window</Table.ColumnHeaderCell>
                      {['Allowed', 'Consumed', 'Remaining'].map((label) => (
                        <Table.ColumnHeaderCell className="monitoring-number" key={label}>
                          {label}
                        </Table.ColumnHeaderCell>
                      ))}
                      <Table.ColumnHeaderCell>State</Table.ColumnHeaderCell>
                    </Table.Row>
                  </Table.Header>
                  <Table.Body>
                    {historyRows.map((b, index) => (
                      <Table.Row key={b.id ?? `${b.window_start}:${index}`}>
                        <Table.RowHeaderCell data-label="Window">
                          <Text size="1">
                            {b.id && !selectedBudget ? (
                              <Link
                                className="record-link"
                                to={{ search: budgetHistorySearch(b.id) }}
                                state={location.state}
                              >
                                <time dateTime={b.window_start}>{when(b.window_start, 'UTC')}</time>
                              </Link>
                            ) : (
                              <time dateTime={b.window_start}>{when(b.window_start, 'UTC')}</time>
                            )}
                            <br />
                            to <time dateTime={b.window_end}>{when(b.window_end, 'UTC')}</time>
                          </Text>
                        </Table.RowHeaderCell>
                        <Table.Cell data-label="Allowed" className="monitoring-number">
                          {b.budget_total}
                        </Table.Cell>
                        <Table.Cell data-label="Consumed" className="monitoring-number">
                          {b.budget_consumed}
                        </Table.Cell>
                        <Table.Cell
                          data-label="Remaining"
                          className={`monitoring-number${b.budget_remaining < 0 ? ' failure' : ''}`}
                        >
                          {b.budget_remaining}
                        </Table.Cell>
                        <Table.Cell data-label="State">
                          <State value={b.status} />
                          {b.status === 'unevaluated' && budgetReasonLabel(b.evaluation_reason) && (
                            <Text as="p" size="1" color="gray">
                              {budgetReasonLabel(b.evaluation_reason)}
                            </Text>
                          )}
                        </Table.Cell>
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table.Root>
              )}
              {!selectedBudget && (
                <Paging
                  limit={limit}
                  setLimit={(n) => setParams(pageLimitParams(params, n), { state: location.state })}
                  offset={offset}
                  count={historyRows?.length ?? 0}
                  setOffset={(n) => setParams(pageParams(params, n), { state: location.state })}
                />
              )}
            </>
          )}
        </Tabs.Content>
        <Tabs.Content value="alerts" className="tab-content">
          {alerts.isPending ? (
            <Loading />
          ) : alerts.error ? (
            <ErrorState error={alerts.error} retry={() => void alerts.refetch()} />
          ) : (
            <>
              {!alerts.data.length ? (
                <Empty title="No recorded alerts">
                  Alerts are created and resolved by evaluation.
                </Empty>
              ) : (
                <Table.Root className="ledger-table monitoring-records" size="1">
                  <Table.Header>
                    <Table.Row>
                      <Table.ColumnHeaderCell>Alert</Table.ColumnHeaderCell>
                      <Table.ColumnHeaderCell>State</Table.ColumnHeaderCell>
                      <Table.ColumnHeaderCell className="monitoring-number">
                        Burn at trigger
                      </Table.ColumnHeaderCell>
                      <Table.ColumnHeaderCell>Triggered</Table.ColumnHeaderCell>
                    </Table.Row>
                  </Table.Header>
                  <Table.Body>
                    {alerts.data.map((a) => (
                      <Table.Row key={String(a.id)}>
                        <Table.RowHeaderCell>
                          <Link
                            className="record-link"
                            to={`/slo-alerts/${a.id}`}
                            state={forwardState(location)}
                          >
                            {monitoringLabel(a.alert_type)}
                          </Link>
                        </Table.RowHeaderCell>
                        <Table.Cell>
                          <State value={a.status} />
                        </Table.Cell>
                        <Table.Cell className="monitoring-number">
                          {burnRateLabel(a.burn_rate)}
                        </Table.Cell>
                        <Table.Cell>{when(a.triggered_at)}</Table.Cell>
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table.Root>
              )}
              <Paging
                limit={limit}
                setLimit={(n) => setParams(pageLimitParams(params, n), { state: location.state })}
                offset={offset}
                count={alerts.data.length}
                setOffset={(n) => setParams(pageParams(params, n), { state: location.state })}
              />
            </>
          )}
        </Tabs.Content>
      </Tabs.Root>
      <details className="monitoring-manage">
        <summary>Manage SLO</summary>
        <ResourceActions
          resource="slos"
          placement="manage"
          item={item}
          refresh={() => query.refetch()}
          back={back}
        />
      </details>
    </>
  );
}
export function SLIView() {
  const { id = '' } = useParams();
  const { client, generation, mode } = useSession();
  const rejected = useAdministrationAuthenticationError(client);
  const back = useBack('/slis');
  const location = useLocation();
  const query = useQuery({
    queryKey: ['monitoring', generation, 'sli', id],
    queryFn: () => withCredential(client!, () => client!.sli(id)),
    enabled: !rejected,
  });
  const createObjective = useCollectionCreateAccess('slo', Boolean(query.data));
  if (rejected)
    return (
      <>
        <MonitoringReceipts resource="slis" id={id} />
        <Back to={back}>Back to SLIs</Back>
        <ErrorState error={rejected} />
      </>
    );
  if (query.isPending) return <Loading />;
  if (query.error)
    return (
      <>
        <MonitoringReceipts resource="slis" id={id} />
        <Back to={back}>Back</Back>
        <ErrorState error={query.error} retry={() => void query.refetch()} />
      </>
    );
  const item = query.data;
  const source = item.source_config.source_uid;
  const rule = indicatorRule(item.good_event_criteria, item.sli_type);
  const params = new URLSearchParams(location.search);
  const alertID = recordedID(params, 'alert_id');
  const objectiveID = recordedID(params, 'alert_slo_id');
  const checkSearch =
    alertID && objectiveID
      ? new URLSearchParams({
          alert_id: alertID,
          alert_slo_id: objectiveID,
          alert_sli_id: String(item.id),
        }).toString()
      : '';
  return (
    <>
      <MonitoringReceipts resource="slis" id={id} />
      <Back to={back}>Back</Back>
      <PageHeading
        title={item.name}
        action={
          <Flex align="center" gap="3" wrap="wrap">
            {!createObjective.checking && createObjective.allowed !== false && (
              <Link
                className="text-link monitoring-next-action"
                to={`/slos?create=1&sli_id=${item.id}`}
                state={forwardState(location)}
              >
                Create objective
              </Link>
            )}
            <Refresh run={() => query.refetch()} busy={query.isFetching} />
            {(mode === 'demo' || item.can_delete === true) && (
              <ResourceActions
                resource="slis"
                item={item}
                refresh={() => query.refetch()}
                back={back}
              />
            )}
          </Flex>
        }
      />
      <section className="monitoring-details" aria-label="Indicator settings">
        <Facts
          rows={[
            ...(item.description
              ? ([['Description', item.description]] as [string, string][])
              : []),
            ['Type', monitoringLabel(item.sli_type)],
            ['Aggregation', monitoringLabel(item.aggregation)],
            [
              'Monitoring source',
              <MonitoringSourceLink value={source} checkSearch={checkSearch} />,
            ],
            ...(rule ? ([['Good execution rule', rule]] as [string, string][]) : []),
            ...(item.active_from
              ? ([
                  [
                    'Measurement starts',
                    <time dateTime={item.active_from}>{when(item.active_from, 'UTC')}</time>,
                  ],
                ] as [string, React.ReactNode][])
              : []),
          ]}
        />
        <Raw value={item.good_event_criteria} label="Good-event criteria" />
        <details className="advanced-details">
          <summary>Indicator details</summary>
          <Facts
            rows={[
              ['Version', item.version],
              ['Source ID', <code>{typeof source === 'string' ? source : 'Not recorded'}</code>],
            ]}
          />
          <Raw value={item.source_config} label="Source configuration" />
        </details>
      </section>
    </>
  );
}
export function AlertView() {
  return (
    <WorkspaceLinkGuard subject="Alert">
      <AlertDetail />
    </WorkspaceLinkGuard>
  );
}

function AlertDetail() {
  const { id = '' } = useParams();
  const { client, generation, account, identity, targetTenant } = useSession();
  const activeWorkspace = workspaceID(identity, targetTenant);
  const workspace = account?.workspaces.find((entry) => entry.id === activeWorkspace);
  const rejected = useAdministrationAuthenticationError(client);
  const back = useBack('/slo-alerts');
  const location = useLocation();
  const query = useQuery({
    queryKey: ['monitoring', generation, 'alert', id],
    queryFn: () => withCredential(client!, () => client!.alert(id)),
    enabled: !rejected,
  });
  if (rejected)
    return (
      <>
        <Back to={back}>Back to Alerts</Back>
        <ErrorState error={rejected} />
      </>
    );
  if (query.isPending) return <Loading />;
  if (query.error)
    return (
      <>
        <Back to={back}>Back</Back>
        <ErrorState error={query.error} retry={() => void query.refetch()} />
      </>
    );
  const item = query.data;
  const budgetSearch = new URLSearchParams({
    tab: 'history',
    budget_id: String(item.budget_id),
    alert_id: String(item.id),
  }).toString();
  return (
    <>
      <Back to={back}>Back to Alerts</Back>
      <PageHeading
        title={`Alert #${item.id}`}
        action={
          <Flex align="center" gap="3">
            <State value={item.status} />
            {workspace && <CopyWorkspaceLink workspace={workspace.id} subject="Alert" />}
            <Refresh run={() => query.refetch()} busy={query.isFetching} />
          </Flex>
        }
      />
      <section className="monitoring-details" aria-label="Alert details">
        <Facts
          rows={[
            ['Type', monitoringLabel(item.alert_type)],
            [
              'Objective',
              <Link
                className="record-link"
                to={{ pathname: `/slos/${item.slo_id}`, search: `alert_id=${item.id}` }}
                state={forwardState(location)}
              >
                SLO #{item.slo_id}
              </Link>,
            ],
            [
              'Recorded budget',
              <Link
                className="record-link"
                to={{ pathname: `/slos/${item.slo_id}`, search: budgetSearch }}
                state={forwardState(location)}
              >
                Budget window #{item.budget_id}
              </Link>,
            ],
            ['Burn at trigger', burnRateLabel(item.burn_rate)],
            ['Triggered', when(item.triggered_at)],
            ['Resolved', item.resolved_at ? when(item.resolved_at) : 'Not resolved'],
          ]}
        />
        {item.burn_rate === burnRateReportingLimit && (
          <Text as="p" size="2" color="gray">
            Burn at or above the reporting limit uses the same recorded value as failures against
            zero allowed events.
          </Text>
        )}
        <Raw value={item} label="Alert details" />
      </section>
    </>
  );
}
