import { z } from 'zod';
import { jobSchema, receiptSchema } from './api/contracts';
import type { Client } from './api/transport';
import type { TriggerIntent } from './operation-state';
import { readWorkflowDraft, writeWorkflowDraft } from './workflow-draft-storage';

const part = 'job-trigger-receipts';
const acceptedReceipt = z.object({
  key: z.string().uuid(),
  job: jobSchema.pick({ id: true, name: true, source_uid: true, tenant_id: true }),
  receipt: receiptSchema.refine((receipt) => receipt.occurrence_key.length > 0),
  acceptedAt: z.number().int().positive(),
});

export function readJobTriggerReceipts(client: Client | null, tenant: string) {
  const restored: Record<string, TriggerIntent> = {};
  const stored = client && readWorkflowDraft(client, part);
  if (!Array.isArray(stored)) return restored;
  for (const entry of stored) {
    const parsed = acceptedReceipt.safeParse(entry);
    if (parsed.success && parsed.data.job.tenant_id === tenant)
      restored[parsed.data.key] = { ...parsed.data, pending: false };
  }
  return restored;
}

export function writeJobTriggerReceipts(client: Client, receipts: Record<string, TriggerIntent>) {
  const accepted = Object.values(receipts).flatMap((receipt) => {
    const parsed = acceptedReceipt.safeParse(receipt);
    return parsed.success ? [parsed.data] : [];
  });
  writeWorkflowDraft(client, part, accepted);
}
