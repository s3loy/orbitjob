import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertDialog, Button, Flex, Heading, Text, TextField } from '@radix-ui/themes';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import type { LogParent } from './api/definitions';
import type { ArchivePage, ArchiveRecord } from './api/archive';
import { useSession } from './session';
import { ErrorState } from './components';
import { APIError } from './api/transport';
import { when } from './format';
import {
  rejectAdministrationCredential,
  useAdministrationAuthenticationError,
} from './administration-state';
import { copyText } from './clipboard';
import { prepareArchiveExport } from './archive-export';
import { withCredential } from './credential-requests';
import { CopyWorkspaceLink } from './SharedWorkspaceLink';
import { forwardState } from './monitoring-state';
import { workspaceID } from './workspace';
import './execution-logs.css';

const stageNames: Record<string, string> = {
  accepted: 'Request accepted',
  configuration: 'Container and command',
  preparing: 'Scheduling and preparation',
  platform: 'Platform events',
  running: 'Command output',
  completed: 'Exit result',
};
const stages = Object.keys(stageNames);

function displayStage(record: ArchiveRecord) {
  return record.stage === 'running' && record.kind === 'event' ? 'platform' : record.stage;
}

const collectionLabels: Record<ArchivePage['state'], string> = {
  collecting: 'Collecting output',
  sealed: 'Collection finished',
  partial: 'Output incomplete',
  capacity: 'Storage limit reached',
  expired: 'Logs expired',
  deleted: 'Logs deleted',
  unavailable: 'Logs unavailable',
};
const MAX_LOADED = 4000;
const emptyRecords: ArchiveRecord[] = [];
function inert(text: string) {
  const escape = String.fromCharCode(27),
    bell = String.fromCharCode(7);
  return text
    .replace(new RegExp(`${escape}\\[[0-?]*[ -/]*[@-~]`, 'g'), '')
    .replace(new RegExp(`${escape}\\][^${bell}]*(?:${bell}|$)`, 'g'), '');
}

function outputLines(record: ArchiveRecord) {
  const lines = inert(record.text).split('\n');
  if (lines.at(-1) === '') lines.pop();
  return lines;
}

type LineReference = { sequence: number; line: number };

function lineReference(value: string): LineReference | undefined {
  const match = /^([1-9]\d{0,15})\.([1-9]\d{0,15})$/.exec(value);
  if (!match) return;
  const sequence = Number(match[1]);
  const line = Number(match[2]);
  if (Number.isSafeInteger(sequence) && Number.isSafeInteger(line)) return { sequence, line };
}

function OutputWindow({ records, follow }: { records: ArchiveRecord[]; follow: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(0);
  const location = useLocation();
  const [params] = useSearchParams();
  const rows = useMemo(
    () =>
      records.flatMap((record) =>
        outputLines(record).map((text, index) => ({ record, text, index })),
      ),
    [records],
  );
  const height = 23;
  const start = Math.max(0, Math.floor(top / height) - 15);
  const end = Math.min(rows.length, start + 65);
  useEffect(() => {
    if (follow && ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [records, follow]);
  return (
    <div
      ref={ref}
      className="execution-output"
      aria-label="Execution log output"
      tabIndex={0}
      onScroll={(event) => setTop(event.currentTarget.scrollTop)}
    >
      <div style={{ height: rows.length * height, position: 'relative' }}>
        <div style={{ position: 'absolute', top: start * height, minWidth: '100%' }}>
          {rows.slice(start, end).map(({ record, text, index }) => (
            <div
              className={`execution-line ${record.kind === 'stderr' ? 'stderr' : ''}`}
              key={`${record.sequence}-${index}`}
              id={`log-${record.sequence}-${index}`}
            >
              <Link
                to={{ search: `?${lineSearch(params, record.sequence, index + 1)}` }}
                state={location.state}
                preventScrollReset
                aria-label={`Log line ${record.sequence}.${index + 1}`}
              >
                {record.sequence}
                {index > 0 ? `.${index + 1}` : ''}
              </Link>
              <time
                dateTime={record.time}
                title={`${record.time_source === 'observed' ? 'Observed: ' : ''}${record.time}`}
              >
                {when(record.time, 'UTC')}
              </time>
              <span className="execution-line-kind">
                {record.kind === 'event' ? 'event' : record.kind}
              </span>
              <code>{text || ' '}</code>
            </div>
          ))}
        </div>
      </div>
      {!rows.length && (
        <p className="execution-empty">No output observed for this selection yet.</p>
      )}
    </div>
  );
}

function lineSearch(params: URLSearchParams, sequence: number, line: number) {
  const next = new URLSearchParams(params);
  next.set('log_line', `${sequence}.${line}`);
  return next.toString();
}

function ArchiveAccessHelp({ parent }: { parent: LogParent }) {
  const { account, mode, targetTenant } = useSession();
  const location = useLocation();
  if (parent.kind === 'function')
    return (
      <>
        Reading retained output requires <code>function:ReadLogs</code> on Function #{parent.id}.
      </>
    );

  const action = 'instance:ReadLogs';
  const [path, ...trail] = forwardState(location).trail;
  const reviewState =
    mode === 'live' &&
    account?.user &&
    account.expires_at &&
    account.workspaces.some((workspace) => workspace.id === targetTenant)
      ? {
          resumeRecord: {
            path,
            trail,
            workspace: targetTenant,
            user: account.user.id,
            expiresAt: account.expires_at,
          },
          permissionProbe: {
            action,
            resource: `orbitjob:${targetTenant}:*:instance/${parent.run}`,
          },
        }
      : undefined;
  return (
    <>
      Reading retained output requires <code>{action}</code> on Run #{parent.run}, using an
      ungrouped credential.
      {reviewState && (
        <>
          {' '}
          <Link className="record-link" to="/connection" state={reviewState}>
            Check log permission
          </Link>
        </>
      )}
    </>
  );
}

function ReferencedLogLine({
  parent,
  identity,
  attempt,
  reference,
}: {
  parent: LogParent;
  identity: string;
  attempt: number;
  reference: LineReference;
}) {
  const { client, generation, account, identity: credential, targetTenant } = useSession();
  const active = workspaceID(credential, targetTenant);
  const workspace = account?.workspaces.find((entry) => entry.id === active);
  const [params] = useSearchParams();
  const location = useLocation();
  const section = useRef<HTMLElement>(null);
  const { sequence, line } = reference;
  const evidence = useQuery({
    queryKey: ['archive-line', generation, identity, attempt, sequence],
    queryFn: () =>
      withCredential(client!, () =>
        client!.archiveLogs!(parent, {
          after: sequence - 1,
          limit: 1,
          attempt: attempt || undefined,
        }),
      ),
  });
  useEffect(() => {
    section.current?.focus({ preventScroll: true });
    section.current?.scrollIntoView({ block: 'nearest' });
  }, []);
  const record = evidence.data?.records.find(
    (entry) => entry.sequence === sequence && (!attempt || entry.attempt === attempt),
  );
  const text = record ? outputLines(record)[line - 1] : undefined;
  const clear = new URLSearchParams(params);
  clear.delete('log_line');
  return (
    <section
      className="execution-log-reference"
      ref={section}
      tabIndex={-1}
      aria-labelledby="execution-log-reference-title"
    >
      <Flex justify="between" align="center" gap="3" wrap="wrap" mb="2">
        <Heading id="execution-log-reference-title" as="h3" size="3">
          Referenced log line {sequence}.{line}
        </Heading>
        <Flex align="center" gap="2" wrap="wrap">
          {workspace && params.has('log_line') && (
            <CopyWorkspaceLink
              workspace={workspace.id}
              subject={parent.kind === 'instance' ? 'Run' : 'invocation'}
              description="log line link"
            />
          )}
          <Link
            className="record-link"
            to={{ search: clear.toString() }}
            state={location.state}
            preventScrollReset
          >
            Clear line reference
          </Link>
        </Flex>
      </Flex>
      {evidence.isError ? (
        <ErrorState
          error={evidence.error}
          retry={() => void evidence.refetch()}
          forbiddenHelp={<ArchiveAccessHelp parent={parent} />}
        />
      ) : evidence.isFetching || evidence.isPending ? (
        <Text as="p" size="1" role="status">
          Reading the referenced line…
        </Text>
      ) : record && text !== undefined ? (
        <>
          <Text as="p" size="1" color="gray">
            {record.attempt > 0 && `Attempt ${record.attempt} · `}
            {stageNames[displayStage(record)] ?? record.stage} · {record.kind} ·{' '}
            {when(record.time, 'UTC')}
          </Text>
          <pre>{text || ' '}</pre>
        </>
      ) : (
        <Text as="p" size="2" color="gray">
          The referenced line is unavailable in this archive selection.
        </Text>
      )}
    </section>
  );
}

type AttemptFilter = {
  value: number;
  change(attempt: number): void;
  recorded: number[];
};

type LogViewProps = { parent: LogParent; attemptFilter?: AttemptFilter };
type ArchiveView = {
  selection?: string;
  records: ArchiveRecord[];
  hidden: boolean;
  page?: ArchivePage;
  error?: Error;
  readNotice?: string;
};

export function ExecutionLogs({ parent, attemptFilter }: LogViewProps) {
  const { generation } = useSession();
  const identity =
    parent.kind === 'instance' ? `instance/${parent.run}` : `function/${parent.id}/${parent.run}`;
  return (
    <LogView key={`${generation}:${identity}`} parent={parent} attemptFilter={attemptFilter} />
  );
}

function LogView({ parent, attemptFilter }: LogViewProps) {
  const { client, generation } = useSession();
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { hash } = location;
  const rejected = useAdministrationAuthenticationError(client);
  const [cache, setCache] = useState<ArchiveView>();
  const [follow, setFollow] = useState(true);
  const [localAttempt, setLocalAttempt] = useState(0);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [exporting, setExporting] = useState<'all' | 'filtered' | null>(null);
  const [notice, setNotice] = useState('');
  const [knownAttempts, setKnownAttempts] = useState<number[]>([]);
  const [deleting, setDeleting] = useState(false);
  const accessRevision = useRef(0);
  const position = useRef<{ selection: string; cursor: number } | undefined>(undefined);
  const identity =
    parent.kind === 'instance' ? `instance/${parent.run}` : `function/${parent.id}/${parent.run}`;
  const attempt = attemptFilter?.value ?? localAttempt;
  const selectAttempt = attemptFilter?.change ?? setLocalAttempt;
  const requestedStage = params.get('log_stage') ?? '';
  const stage = stages.includes(requestedStage) ? requestedStage : 'all';
  function selectStage(value: string) {
    const next = new URLSearchParams(params);
    if (value === 'all') next.delete('log_stage');
    else next.set('log_stage', value);
    void navigate(
      { search: next.toString(), hash },
      { replace: true, state: location.state, preventScrollReset: true },
    );
  }
  const oldLine = /^#log-([1-9]\d{0,15})-(\d{1,15})$/.exec(hash);
  const reference = lineReference(
    params.get('log_line') ?? (oldLine ? `${oldLine[1]}.${Number(oldLine[2]) + 1}` : ''),
  );
  const selection = `${identity}:${attempt}:${query}:${refresh}`;
  const current = !cache?.selection || cache.selection === selection ? cache : undefined;
  const { records = emptyRecords, page, hidden, error, readNotice } = current ?? {};
  const selected = useMemo(
    () => (stage === 'all' ? records : records.filter((record) => displayStage(record) === stage)),
    [records, stage],
  );
  const stageCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const record of records) {
      const name = displayStage(record);
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return counts;
  }, [records]);
  function hideArchive(error: Error) {
    accessRevision.current++;
    position.current = undefined;
    setCache({ records: [], hidden: false, error });
    setKnownAttempts([]);
    setNotice('');
  }
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search), 350);
    return () => clearTimeout(timer);
  }, [search]);
  useEffect(() => {
    if (!client?.archiveLogs || rejected) return;
    let active = true;
    let failureSince = 0;
    let timer: ReturnType<typeof setTimeout>;
    async function read() {
      const revision = accessRevision.current;
      try {
        const checkpoint = position.current;
        const firstPage = checkpoint?.selection !== selection;
        const value = await client!.archiveLogs!(parent, {
          after: firstPage ? 0 : checkpoint.cursor,
          limit: 500,
          ...(attempt ? { attempt } : {}),
          ...(query ? { search: query } : {}),
        });
        if (!active || revision !== accessRevision.current) return;
        failureSince = 0;
        // A new selection owns the cursor only once its first page is accepted.
        position.current = { selection, cursor: value.next };
        if (value.records.length) {
          setKnownAttempts((old) =>
            [
              ...new Set([...old, ...value.records.map((r) => r.attempt).filter((n) => n > 0)]),
            ].sort((a, b) => a - b),
          );
        }
        const replace = firstPage || ['expired', 'deleted', 'unavailable'].includes(value.state);
        setCache((old) => {
          const previous = !replace && old?.selection === selection ? old : undefined;
          // An empty continuation can still change archive metadata or permissions.
          if (previous && !value.records.length) {
            return { selection, page: value, records: previous.records, hidden: previous.hidden };
          }
          const base = previous?.records ?? [];
          const seen = new Set(base.map((r) => r.sequence));
          const next = [...base, ...value.records.filter((r) => !seen.has(r.sequence))];
          let units = next.reduce((sum, row) => sum + row.text.length, 0),
            start = 0;
          while (next.length - start > MAX_LOADED || units > 4 * 1024 * 1024) {
            units -= next[start].text.length;
            start++;
          }
          return {
            selection,
            page: value,
            records: next.slice(start),
            hidden: Boolean(previous?.hidden) || start > 0,
          };
        });
        if (value.has_more || follow) timer = setTimeout(read, value.has_more ? 50 : 1500);
      } catch (cause) {
        if (!active || revision !== accessRevision.current) return;
        const failure = cause instanceof Error ? cause : new Error('Execution logs unavailable');
        rejectAdministrationCredential(client!, failure);
        if (failure instanceof APIError && [401, 403].includes(failure.status)) {
          hideArchive(failure);
          return;
        }
        // A reconnect must reload evidence cleared after a failed read. Keeping
        // the old cursor with an empty cache would permanently hide history.
        position.current = undefined;
        let readNotice: string | undefined;
        if (
          follow &&
          failure instanceof APIError &&
          [0, 404, 429, 500, 502, 503, 504].includes(failure.status)
        ) {
          if (!failureSince) failureSince = Date.now();
          if (Date.now() - failureSince < 120000) {
            readNotice = 'Waiting for the execution archive. Reconnecting automatically…';
            timer = setTimeout(read, Math.max(2000, failure.retryAfter));
          }
        }
        setCache({ selection, records: [], hidden: false, error: failure, readNotice });
      }
    }
    void read();
    return () => {
      active = false;
      clearTimeout(timer);
    };
    // The selection includes the parent identity, Attempt, search, and manual refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, generation, selection, follow, rejected]);

  async function download(scope: 'all' | 'filtered') {
    if (!client?.archiveLogs) return;
    const revision = accessRevision.current;
    const filtered = scope === 'filtered';
    setExporting(scope);
    setNotice('Preparing retained log download…');
    try {
      const { chunks, notice } = await prepareArchiveExport(
        identity,
        async (after) => {
          const result = await client.archiveLogs!(parent, {
            after,
            limit: 1000,
            attempt: filtered && attempt ? attempt : undefined,
            search: filtered && query ? query : undefined,
          });
          return filtered && stage !== 'all'
            ? {
                ...result,
                records: result.records.filter((record) => displayStage(record) === stage),
              }
            : result;
        },
        filtered
          ? {
              attempt: attempt || undefined,
              stage: stageNames[stage],
              searchApplied: Boolean(query),
            }
          : undefined,
      );
      if (revision !== accessRevision.current) return;
      const url = URL.createObjectURL(new Blob(chunks, { type: 'text/plain;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `orbitjob-${parent.run}-${filtered ? 'filtered-' : ''}logs.txt`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(notice);
    } catch (cause) {
      if (revision !== accessRevision.current) return;
      if (cause instanceof APIError && [401, 403].includes(cause.status)) {
        hideArchive(cause);
      } else {
        setNotice(cause instanceof Error ? cause.message : 'Download failed.');
      }
    } finally {
      setExporting(null);
    }
  }

  if (!client?.archiveLogs || rejected) return null;
  const accessDenied = error instanceof APIError && [401, 403].includes(error.status);
  const attempts = accessDenied
    ? []
    : [...new Set([...(attemptFilter?.recorded ?? []), ...knownAttempts])].sort((a, b) => a - b);
  const hasFilters = attempt > 0 || search !== '' || stage !== 'all';
  return (
    <section className="execution-log-view" aria-label="Execution logs">
      <Flex justify="between" align="center" gap="3" wrap="wrap" mb="3">
        <Heading as="h2" size="4">
          Execution logs
        </Heading>
        <Flex gap="2" wrap="wrap">
          <Button size="1" variant="outline" onClick={() => setFollow((value) => !value)}>
            {follow ? 'Pause following' : 'Follow output'}
          </Button>
          <Button size="1" variant="outline" onClick={() => setRefresh((value) => value + 1)}>
            Refresh output
          </Button>
          <Button
            size="1"
            variant="outline"
            disabled={!selected.length || search !== query}
            onClick={() => {
              void copyText(selected.map((row) => row.text).join('')).then((copied) =>
                setNotice(
                  copied
                    ? hasFilters
                      ? 'Filtered log text copied.'
                      : 'Loaded log text copied.'
                    : 'Clipboard access was refused. Select output text or download the logs.',
                ),
              );
            }}
          >
            {hasFilters ? 'Copy filtered output' : 'Copy loaded output'}
          </Button>
          <Button
            size="1"
            variant="outline"
            disabled={Boolean(exporting) || !page}
            onClick={() => void download('all')}
          >
            {exporting === 'all' ? 'Preparing download…' : 'Download logs'}
          </Button>
          {hasFilters && (
            <Button
              size="1"
              variant="outline"
              disabled={Boolean(exporting) || !page || search !== query}
              onClick={() => void download('filtered')}
            >
              {exporting === 'filtered' ? 'Preparing filtered download…' : 'Download filtered logs'}
            </Button>
          )}
          {client.deleteArchiveLogs &&
            page?.can_delete === true &&
            page?.protected_until &&
            !['deleted', 'expired'].includes(page.state) && (
              <details className="execution-log-actions">
                <summary>Log actions</summary>
                <div className="execution-log-action-panel">
                  <AlertDialog.Root>
                    <AlertDialog.Trigger>
                      <Button size="1" variant="outline" color="red" disabled={deleting}>
                        Delete retained logs
                      </Button>
                    </AlertDialog.Trigger>
                    <AlertDialog.Content maxWidth="450px">
                      <AlertDialog.Title>Delete this execution’s logs?</AlertDialog.Title>
                      <AlertDialog.Description>
                        This requests permanent deletion of retained output and events, including
                        logs inside the 15-day protection period. The execution summary stays
                        available. The request is audited and requires DeleteLogs permission.
                      </AlertDialog.Description>
                      <Flex gap="3" justify="end" mt="4">
                        <AlertDialog.Cancel>
                          <Button variant="soft" color="gray">
                            Keep logs
                          </Button>
                        </AlertDialog.Cancel>
                        <AlertDialog.Action>
                          <Button
                            color="red"
                            onClick={() => {
                              setDeleting(true);
                              void client.deleteArchiveLogs!(parent)
                                .then(
                                  () => {
                                    setNotice(
                                      'Log deletion requested. The archive will update after cleanup.',
                                    );
                                    setRefresh((n) => n + 1);
                                  },
                                  (cause: unknown) =>
                                    setNotice(
                                      cause instanceof Error
                                        ? cause.message
                                        : 'Log deletion failed.',
                                    ),
                                )
                                .finally(() => setDeleting(false));
                            }}
                          >
                            Delete logs
                          </Button>
                        </AlertDialog.Action>
                      </Flex>
                    </AlertDialog.Content>
                  </AlertDialog.Root>
                </div>
              </details>
            )}
        </Flex>
      </Flex>
      <Text as="p" size="1" color="gray" mb="3">
        {attempt
          ? `Container output and platform events for Attempt ${attempt}.`
          : 'Container output and platform events across all attempts.'}
      </Text>
      {reference && !accessDenied && (
        <ReferencedLogLine
          key={`${reference.sequence}.${reference.line}:${attempt}`}
          parent={parent}
          identity={identity}
          attempt={attempt}
          reference={reference}
        />
      )}
      <Flex gap="3" align="center" wrap="wrap" mb="3">
        <TextField.Root
          aria-label="Search execution logs"
          placeholder="Search retained logs…"
          value={search}
          onChange={(event) => setSearch(Array.from(event.target.value).slice(0, 256).join(''))}
        />
        <label className="execution-attempt-label">
          Attempt{' '}
          <select
            aria-label="Execution log attempt"
            value={attempt}
            disabled={accessDenied}
            onChange={(event) => selectAttempt(Number(event.target.value))}
          >
            <option value={0}>All attempts</option>
            {attempts.map((n) => (
              <option key={n} value={n}>
                Attempt {n}
              </option>
            ))}
            {attempt > 0 && !attempts.includes(attempt) && (
              <option value={attempt}>Attempt {attempt}</option>
            )}
          </select>
        </label>
        {page && (
          <Text
            size="1"
            color={page.state === 'partial' || page.state === 'capacity' ? 'amber' : 'gray'}
            role="status"
          >
            {collectionLabels[page.state]}
          </Text>
        )}
      </Flex>
      {page && !['collecting', 'sealed'].includes(page.state) && (
        <p className={`execution-collection-state ${page.state === 'partial' ? 'has-gap' : ''}`}>
          {page.reason}
        </p>
      )}
      {page?.gaps.map((gap, index) => (
        <p className="execution-gap" key={index} role="status">
          Output gap {gap.from > 0 ? `${gap.from}–${gap.through}` : '(range unknown)'}: {gap.reason}
        </p>
      ))}
      {error && (
        <ErrorState
          error={error}
          retry={() => setRefresh((value) => value + 1)}
          forbiddenHelp={<ArchiveAccessHelp parent={parent} />}
        />
      )}
      {hidden && (
        <p className="execution-gap">
          Earlier retained output is outside this view’s {MAX_LOADED}-record or 4 MiB limit. Search
          or download the logs to inspect it.
        </p>
      )}
      <div className="execution-log-layout">
        <nav aria-label="Execution log stages">
          <button
            className={stage === 'all' ? 'selected' : ''}
            aria-pressed={stage === 'all'}
            onClick={() => selectStage('all')}
          >
            All stages
          </button>
          {stages.map((name) => (
            <button
              className={stage === name ? 'selected' : ''}
              aria-pressed={stage === name}
              key={name}
              onClick={() => selectStage(name)}
            >
              <span>{stageNames[name]}</span>
              <small>{stageCounts.get(name) ?? 0}</small>
            </button>
          ))}
        </nav>
        {current ? (
          <OutputWindow key={selection} records={selected} follow={follow} />
        ) : (
          <p className="execution-empty" role="status">
            Loading retained output…
          </p>
        )}
      </div>
      {page && (
        <details className="execution-collection-details">
          <summary>Collection details</summary>
          <dl className="definition-list">
            <dt>Collection state</dt>
            <dd>{page.state}</dd>
            <dt>Details</dt>
            <dd>{page.reason || 'No additional details'}</dd>
            <dt>Retained output</dt>
            <dd>
              {(page.retained_bytes / 1024).toFixed(1)} KiB of{' '}
              {(page.limit_bytes / 1024 / 1024).toFixed(0)} MiB
            </dd>
            {page.protected_until && (
              <>
                <dt>Protected until</dt>
                <dd>{when(page.protected_until)}</dd>
              </>
            )}
          </dl>
          <Text as="p" size="1" color="gray">
            Missing output does not confirm whether the command ran or finished.
          </Text>
        </details>
      )}
      {readNotice && <p role="status">{readNotice}</p>}
      {notice && <p role="status">{notice}</p>}
    </section>
  );
}
