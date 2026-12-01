import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Flex, Text } from '@radix-ui/themes';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { APIError, observationDelay } from './api/transport';
import { correlate } from './api/contracts';
import { ErrorState, PhaseBadge } from './components';
import type { Intent } from './m4-state';
import { useSession } from './session';
import { when } from './format';
import {
  administrationAuthenticationError,
  useAdministrationAuthenticationError,
} from './administration-state';
import { withCredential } from './credential-requests';
import type { WorkflowRequestStatus } from './api/m4';
import { findFunctionInvocation } from './function-invocation-lookup';

const terminal = (phase: string) =>
  ['succeeded', 'success', 'failed', 'canceled', 'rejected'].includes(phase.toLowerCase());

function workflowRequestMessage(status: WorkflowRequestStatus) {
  if (status.state === 'unavailable')
    return 'Workflow request status is unavailable. There is no matching execution record in history.';
  if (status.state === 'not_observed')
    return 'The WorkflowRun was not observed. This check cannot confirm the outcome of the accepted request.';
  if (status.state !== 'present') return;
  switch (status.blocking_reason) {
    case 'workflow_reference_not_ready':
      return 'Waiting for a referenced Job to become ready. Confirm that the referenced Jobs have an eligible active revision and an image pinned by digest. Keep observing this request.';
    case 'workflow_reference_ambiguous':
      return 'Waiting for the Operator to resolve a referenced Job. It reported more than one matching definition.';
    case 'concurrency':
      return 'Waiting for another execution to finish. Keep observing this request.';
    case 'admission_blocked':
      return 'The Operator reports that admission is blocked. There is no matching execution record yet.';
    default:
      return 'The WorkflowRun is present. Its execution record has not appeared in history yet.';
  }
}

export function M4ReceiptObservation({ intent }: { intent: Intent }) {
  const { client, generation, mode } = useSession();
  const rejected = useAdministrationAuthenticationError(client);
  const cache = useQueryClient();
  const refreshed = useRef<string | undefined>(undefined);
  const [since, setSince] = useState(Date.now);
  const workflow = intent.kind === 'workflow';
  const historyCorrelation = useQuery({
    queryKey: [
      workflow ? 'workflow-correlation-support' : 'function-correlation-support',
      generation,
    ],
    queryFn: () =>
      withCredential(client!, () =>
        workflow ? client!.supportsWorkflowCorrelation() : client!.supportsFunctionCorrelation(),
      ),
    enabled: Boolean(intent.receipt && !rejected),
    staleTime: Infinity,
  });
  const exactHistoryLookup = historyCorrelation.data === true;
  const query = useQuery({
    queryKey: ['m4-receipt-observation', generation, intent.key, since, exactHistoryLookup],
    enabled: Boolean(intent.receipt && !rejected && !historyCorrelation.isPending),
    queryFn: () =>
      withCredential(client!, async () => {
        if (!workflow) {
          const match = await findFunctionInvocation(
            client!,
            String(intent.target.id),
            intent.receipt!.occurrence_key,
            exactHistoryLookup,
          );
          return match
            ? {
                execution: {
                  path: `/functions/${intent.target.id}/runs/${encodeURIComponent(match.run_id)}`,
                  phase: match.status,
                  reason: '',
                },
              }
            : null;
        }
        for (let offset = 0; offset < 1000; offset += 20) {
          const result = exactHistoryLookup
            ? await client!.workflowRunRequest(
                String(intent.target.id),
                intent.receipt!.occurrence_key,
              )
            : undefined;
          const rows =
            result?.items ??
            (await client!.workflowRuns(String(intent.target.id), { offset, limit: 20 }));
          const matches = rows.filter(
            (row) =>
              row.occurrence_key === intent.receipt!.occurrence_key &&
              (!intent.target.source_uid || row.workflow_source_uid === intent.target.source_uid),
          );
          if (matches.length > 1)
            throw new Error(
              'Multiple records match this request. Automatic linking is unavailable.',
            );
          if (matches[0])
            return {
              execution: {
                path: `/workflows/${intent.target.id}/runs/${matches[0].id}`,
                phase: matches[0].phase,
                reason: matches[0].reason,
              },
            };
          if (result?.request_status && rows.length === 0)
            return { requestStatus: result.request_status };
          if (exactHistoryLookup || rows.length < 20) return null;
        }
        throw new Error(
          'This request is outside the first 1,000 history records. Open history to continue.',
        );
      }),
    refetchInterval: (state) =>
      state.state.data?.execution && terminal(state.state.data.execution.phase)
        ? false
        : observationDelay(state.state.error, since),
  });
  const mayReadFunctionRun = Boolean(
    mode === 'live' &&
    intent.kind === 'function' &&
    intent.receipt?.occurrence_key &&
    !query.data?.execution &&
    !rejected,
  );
  const correlation = useQuery({
    queryKey: ['correlation-support', generation],
    queryFn: () => withCredential(client!, () => client!.supportsCorrelation()),
    enabled: mayReadFunctionRun,
  });
  const functionRun = useQuery({
    queryKey: ['function-receipt-run', generation, intent.key, since],
    enabled: mayReadFunctionRun && correlation.data === true,
    queryFn: () =>
      withCredential(client!, async () => {
        const source = `function-${intent.target.id}`;
        const occurrence = intent.receipt!.occurrence_key;
        return (
          correlate(
            await client!.runs({ source_uid: source, occurrence_key: occurrence, limit: 2 }),
            source,
            occurrence,
          ) ?? null
        );
      }),
    refetchInterval: (state) =>
      state.state.data && terminal(state.state.data.phase)
        ? false
        : observationDelay(state.state.error, since),
  });
  useEffect(() => {
    if (
      !client ||
      rejected ||
      administrationAuthenticationError(client) ||
      query.error ||
      !query.data?.execution ||
      !terminal(query.data.execution.phase)
    )
      return;
    const completed = `${generation}:${intent.key}:${query.data.execution.path}`;
    if (refreshed.current === completed) return;
    refreshed.current = completed;
    void cache.invalidateQueries({
      queryKey: [
        'm4',
        generation,
        intent.kind === 'workflow' ? 'workflow-runs' : 'function-runs',
        String(intent.target.id),
      ],
      // A completed receipt does not authorize retries of a denied or failed history read.
      predicate: (history) => !history.state.error,
      refetchType: 'active',
    });
  }, [
    cache,
    client,
    generation,
    intent.key,
    intent.kind,
    intent.target.id,
    query.data,
    query.error,
    rejected,
  ]);
  if (!intent.receipt) return null;
  if (rejected) return <ErrorState error={rejected} />;
  const unreadable = query.error instanceof APIError && [403, 404].includes(query.error.status);
  const observed = unreadable ? undefined : query.data?.execution;
  const requestStatus = query.error ? undefined : query.data?.requestStatus;
  const requestMessage = requestStatus && workflowRequestMessage(requestStatus);
  const pendingMessage =
    !workflow && exactHistoryLookup
      ? 'No terminal invocation record has been observed for this request. Checks continue for up to two minutes.'
      : 'Waiting for the execution record. This request may be waiting for another run to finish. Checks continue for up to two minutes; a missing record does not confirm failure.';
  const active =
    mayReadFunctionRun && !correlation.error && !functionRun.error ? functionRun.data : undefined;
  return (
    <section aria-label="Observed execution" className="receipt-observation">
      {query.error && observed && (
        <Text as="p" size="2" mt="3">
          The latest observation failed. This previously read snapshot is not confirmed current.
        </Text>
      )}
      {observed ? (
        <Flex gap="3" mt="3" align="center" wrap="wrap">
          <Text size="1" color="gray">
            Last observed
          </Text>
          <PhaseBadge
            phase={
              observed.phase === 'success'
                ? 'Succeeded'
                : observed.phase.charAt(0).toUpperCase() + observed.phase.slice(1)
            }
          />
          <Text size="1" color="gray">
            {when(new Date(query.dataUpdatedAt).toISOString())}
          </Text>
          <Button asChild variant="outline" size="1">
            <Link to={observed.path}>Open this execution</Link>
          </Button>
          {observed.phase === 'Rejected' && (
            <Text as="p" size="2">
              {observed.reason === 'concurrency_forbid'
                ? 'Another execution was still open. This request ended without starting steps.'
                : 'This execution was rejected. Open the record for details.'}
            </Text>
          )}
          {observed.phase === 'ExecutionUnknown' && (
            <Text as="p" size="2">
              Execution may still be running. No retry or completed outcome is confirmed. Open this
              execution to request cancellation or continue observing.
            </Text>
          )}
          {observed.phase === 'Pending' && observed.reason === 'ConcurrencyBlocked' && (
            <Text as="p" size="2">
              Accepted and waiting for another execution to stop. Keep observing the same request.
            </Text>
          )}
        </Flex>
      ) : active ? (
        <Flex gap="3" mt="3" align="center" wrap="wrap">
          <Text size="1" color="gray">
            Last observed
          </Text>
          <PhaseBadge phase={active.phase} />
          <Button asChild variant="outline" size="1">
            <Link to={`/runs/${active.id}`} state={{ trail: [`/functions/${intent.target.id}`] }}>
              {terminal(active.phase) ? 'Open run details' : 'Open live run'}
            </Link>
          </Button>
        </Flex>
      ) : (
        <Text as="p" size="1" color="gray" mt="3">
          {query.error
            ? 'Execution history is unavailable. The request is still accepted, but its outcome is not confirmed.'
            : (requestMessage ?? pendingMessage)}
        </Text>
      )}
      {query.error && <ErrorState error={query.error} />}
      {(!observed || !terminal(observed.phase)) && (
        <Button
          size="1"
          mt="2"
          variant="ghost"
          disabled={query.isFetching}
          onClick={() => setSince(Date.now())}
        >
          Check execution history again
        </Button>
      )}
    </section>
  );
}
