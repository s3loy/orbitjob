import { randomUUID } from './uuid';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Job } from './api/contracts';
import { useSession } from './session';
import { OperationsContext, jobTriggerTarget, type TriggerIntent } from './operation-state';
import {
  jobTriggerSessionID,
  readLegacyJobReceipts,
  readJobTriggers,
  saveJobTrigger,
} from './job-trigger-receipt-storage';
import { APIError } from './api/transport';
import { workspaceID } from './workspace';
import {
  administrationAuthenticationError,
  rejectAdministrationCredential,
} from './administration-state';
type Cancellation = { pending: boolean; acceptedAt?: number; error?: Error };

// Mounted for one connection generation. Navigation never replaces an intent;
// connection changes unmount the provider and abort its client.
export function OperationsProvider({ children }: { children: ReactNode }) {
  const { client, identity, targetTenant, mode, account, accounts } = useSession();
  const tenant = workspaceID(identity, targetTenant);
  const [receipts, setReceipts] = useState(() => readLegacyJobReceipts(client, tenant));
  const [intents, setIntents] = useState<Record<string, TriggerIntent>>(() =>
    Object.fromEntries(
      Object.values(receipts).map((intent) => [jobTriggerTarget(intent.job), intent]),
    ),
  );
  const [triggerRestoring, setTriggerRestoring] = useState(mode === 'live');
  const sessionID = useRef('');
  const csrf = account?.csrf_token ?? '';
  const expires = account?.expires_at ?? '';
  const current = useRef(intents);
  const [cancellations, setCancellations] = useState<Record<string, Cancellation>>({});
  const cancelCurrent = useRef(cancellations);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (mode !== 'live' || !client) return;
    let active = true;
    void jobTriggerSessionID(csrf, expires, accounts)
      .then((id) => {
        if (!active) return;
        const records = Object.values(readJobTriggers(client, id, tenant));
        current.current = {
          ...current.current,
          ...Object.fromEntries(records.map((intent) => [jobTriggerTarget(intent.job), intent])),
        };
        setIntents(current.current);
        setReceipts((previous) => ({
          ...previous,
          ...Object.fromEntries(
            records.filter((intent) => intent.receipt).map((intent) => [intent.key, intent]),
          ),
        }));
        sessionID.current = id;
      })
      .catch(() => {
        // Other Console operations and receipts already in memory remain available.
      })
      .finally(() => {
        if (active) setTriggerRestoring(false);
      });
    return () => {
      active = false;
      sessionID.current = '';
    };
  }, [client, mode, tenant, csrf, expires, accounts]);
  function put(intent: TriggerIntent) {
    if (!alive.current) return;
    current.current = { ...current.current, [jobTriggerTarget(intent.job)]: intent };
    setIntents(current.current);
    if (intent.receipt) {
      setReceipts((previous) => ({ ...previous, [intent.key]: intent }));
    }
  }
  function prepare(job: Job, fresh = false) {
    const prior = current.current[jobTriggerTarget(job)];
    if (prior && (!fresh || prior.pending || prior.unknown)) return prior;
    if (prior?.receipt && prior.error && client && mode === 'live') {
      try {
        saveJobTrigger(client, sessionID.current, tenant, prior);
        put({ ...prior, error: undefined });
      } catch {
        return prior;
      }
    }
    const intent: TriggerIntent = { key: randomUUID(), job, pending: false };
    put(intent);
    return intent;
  }
  async function submit(job: Job) {
    if (
      !client ||
      !alive.current ||
      triggerRestoring ||
      administrationAuthenticationError(client) ||
      job.suspend
    )
      return false;
    const intent = prepare(job);
    if (intent.pending || intent.receipt) return false;
    const binding = sessionID.current;
    if (mode === 'live') {
      try {
        saveJobTrigger(client, binding, tenant, { ...intent, unknown: true });
      } catch {
        put({
          ...intent,
          error: new Error(
            'No trigger was sent. Verify your browser session and enable session storage, then reload before retrying.',
          ),
        });
        return false;
      }
    }
    put({ ...intent, pending: true, error: undefined });
    let result: TriggerIntent;
    try {
      const receipt = await client.trigger(job.id, intent.key);
      result = {
        ...intent,
        pending: false,
        unknown: false,
        receipt,
        acceptedAt: Date.now(),
        error: undefined,
      };
    } catch (cause) {
      const error = cause instanceof Error ? cause : new Error('Trigger was not confirmed.');
      rejectAdministrationCredential(client, error);
      // A rejected replay cannot establish the outcome of an earlier submission.
      const rejected =
        error instanceof APIError &&
        error.status >= 400 &&
        error.status < 500 &&
        error.status !== 408 &&
        error.code !== 'INVALID_RESPONSE';
      result = { ...intent, pending: false, unknown: intent.unknown || !rejected, error };
    }
    if (!alive.current || sessionID.current !== binding) return false;
    if (mode === 'live' && !result.unknown) {
      try {
        saveJobTrigger(client, binding, tenant, result);
      } catch {
        // The original write-ahead record still identifies this request after a reload.
        if (result.receipt)
          result.error = new Error(
            'Trigger accepted. Its receipt could not be saved in this tab. Keep the request key for recovery before reloading.',
          );
      }
    }
    put(result);
    return Boolean(result.receipt);
  }
  function putCancellation(id: string, value: Cancellation) {
    if (!alive.current) return;
    cancelCurrent.current = { ...cancelCurrent.current, [id]: value };
    setCancellations(cancelCurrent.current);
  }
  async function cancel(id: string) {
    const prior = cancelCurrent.current[id];
    if (!client || administrationAuthenticationError(client) || prior?.pending || prior?.acceptedAt)
      return false;
    putCancellation(id, { pending: true });
    try {
      await client.cancel(id);
      putCancellation(id, { pending: false, acceptedAt: Date.now() });
      return alive.current;
    } catch (error) {
      if (error instanceof Error) rejectAdministrationCredential(client, error);
      if (alive.current && !(error instanceof DOMException && error.name === 'AbortError'))
        putCancellation(id, {
          pending: false,
          error: error instanceof Error ? error : new Error('Cancellation not confirmed.'),
        });
      return false;
    }
  }
  return (
    <OperationsContext
      value={{ intents, receipts, cancellations, prepare, submit, cancel, triggerRestoring }}
    >
      {children}
    </OperationsContext>
  );
}
