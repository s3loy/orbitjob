import { createContext, useContext } from 'react';
import type { Job, Receipt } from './api/contracts';
export type TriggerIntent = {
  key: string;
  job: Pick<Job, 'id' | 'name' | 'source_uid' | 'tenant_id'>;
  pending: boolean;
  unknown?: boolean;
  receipt?: Receipt;
  error?: Error;
  acceptedAt?: number;
};
export function jobTriggerTarget(job: TriggerIntent['job']) {
  return JSON.stringify([job.tenant_id, job.source_uid, String(job.id)]);
}
type Cancellation = { pending: boolean; acceptedAt?: number; error?: Error };
type Operations = {
  triggerRestoring: boolean;
  intents: Record<string, TriggerIntent>;
  receipts: Record<string, TriggerIntent>;
  cancellations: Record<string, Cancellation>;
  cancel(id: string): Promise<boolean>;
  prepare(job: Job, fresh?: boolean): TriggerIntent;
  submit(job: Job): Promise<boolean>;
};
export const OperationsContext = createContext<Operations | null>(null);

export function useOperations() {
  const value = useContext(OperationsContext);
  if (!value) throw new Error('Operation provider missing');
  return value;
}
