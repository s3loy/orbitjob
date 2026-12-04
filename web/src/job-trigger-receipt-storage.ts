import { z } from 'zod';
import { jobSchema, receiptSchema } from './api/contracts';
import type { AccountClient } from './api/accounts';
import type { Client } from './api/transport';
import { jobTriggerTarget, type TriggerIntent } from './operation-state';
import { readWorkflowDraft, workflowDraftStorageKey } from './workflow-draft-storage';

const part = 'job-trigger-receipts';
const target = z.object({
  key: z.string().uuid(),
  job: jobSchema.pick({ id: true, name: true, source_uid: true, tenant_id: true }),
});
const acceptedReceipt = target.extend({
  receipt: receiptSchema.refine((receipt) => receipt.occurrence_key.length > 0),
  acceptedAt: z.number().int().positive(),
});
const storedTrigger = z.union([acceptedReceipt, target.extend({ unknown: z.literal(true) })]);
const ledger = z.array(storedTrigger);

// CSRF tokens identify individual logins, even for the same account and expiry.
// Persist only a one-way fingerprint. HTTP contexts without SubtleCrypto can
// use the public ID of the session marked current by the account API.
export async function jobTriggerSessionID(
  csrf: string,
  expiresAt: string,
  accounts?: Pick<AccountClient, 'sessions' | 'restore'>,
) {
  if (csrf && expiresAt) {
    const subtle = globalThis.crypto?.subtle;
    if (subtle) {
      const digest = await subtle.digest('SHA-256', new TextEncoder().encode(csrf));
      return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
    }
    if (accounts) {
      const { items } = await accounts.sessions();
      const current = items.filter((row) => row.current === true);
      if (current.length === 1 && current[0].id && current[0].expires_at === expiresAt) {
        // The cookie may have changed in another tab since the workspace was bound.
        const snapshot = await accounts.restore();
        if (
          snapshot.authenticated &&
          snapshot.csrf_token === csrf &&
          snapshot.expires_at === expiresAt
        )
          return 'session-' + encodeURIComponent(current[0].id);
      }
    }
  }
  throw new Error('Job trigger recovery requires a verified browser session.');
}

function storageKey(client: Client, session: string) {
  const key = session && workflowDraftStorageKey(client, part + '/' + session);
  if (!key) throw new Error('Job trigger recovery requires an active workspace session.');
  return key;
}

function readEntries(key: string, tenant: string) {
  const value = sessionStorage.getItem(key);
  const rows = value === null ? [] : ledger.parse(JSON.parse(value));
  if (rows.some((row) => row.job.tenant_id !== tenant))
    throw new Error('Stored Job trigger belongs to another workspace.');
  return rows;
}

export function readLegacyJobReceipts(
  client: Client | null,
  tenant: string,
): Record<string, TriggerIntent> {
  const result: Record<string, TriggerIntent> = {};
  // Older Consoles retained accepted receipts only.
  const legacy = client && readWorkflowDraft(client, part);
  if (Array.isArray(legacy)) {
    for (const item of legacy) {
      const row = acceptedReceipt.safeParse(item).data;
      if (row?.job.tenant_id === tenant) result[row.key] = { ...row, pending: false };
    }
  }
  return result;
}

export function readJobTriggers(
  client: Client,
  session: string,
  tenant: string,
): Record<string, TriggerIntent> {
  const result: Record<string, TriggerIntent> = {};
  for (const row of readEntries(storageKey(client, session), tenant))
    result[row.key] = { ...row, pending: false };
  return result;
}

export function saveJobTrigger(
  client: Client,
  session: string,
  tenant: string,
  intent: TriggerIntent,
) {
  const key = storageKey(client, session);
  const rows = readEntries(key, tenant);
  if (intent.job.tenant_id !== tenant) throw new Error('Job workspace changed.');
  const next = rows.filter((row) => row.key !== intent.key);
  if (
    intent.unknown &&
    next.some(
      (row) => 'unknown' in row && jobTriggerTarget(row.job) === jobTriggerTarget(intent.job),
    )
  )
    throw new Error('Another unresolved request exists for this Job revision.');
  if (intent.receipt || intent.unknown) next.push(storedTrigger.parse(intent));
  if (!next.length) {
    sessionStorage.removeItem(key);
    return;
  }
  const value = JSON.stringify(next);
  sessionStorage.setItem(key, value);
  if (sessionStorage.getItem(key) !== value)
    throw new Error('Job trigger recovery could not be saved.');
}
