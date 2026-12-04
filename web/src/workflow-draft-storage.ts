import type { AccountSnapshot } from './api/accounts';
import type { Client } from './api/transport';
import { parse, stringify } from 'lossless-json';
import { z } from 'zod';

const prefix = 'orbitjob.workflow-draft.v1.';
const bindings = new WeakMap<Client, string>();
const inMemoryDrafts = new WeakMap<Client, Set<string>>();
const draftParts = new Set([
  'builder',
  'yaml',
  'job:builder',
  'job:yaml',
  'jobs',
  'workflows',
  'workflow-task-job',
]);
const definitionDraftParts = new Set(['jobs', 'workflows', 'workflow-task-job']);
const definitionDraftMetadata = z.object({
  spec: z.string(),
  loaded: z.object({ spec_json: z.string() }).optional(),
  receipt: z.unknown().optional(),
  unknown: z.boolean().optional(),
  commandInput: z.unknown().optional(),
});
const functionDraftMetadata = z.object({
  saved: z.unknown().optional(),
  pristine: z.boolean().optional(),
});
const taskNameEdits = z.array(
  z.object({ index: z.number().int(), name: z.string(), value: z.string() }),
);
type TaskNameEdits = z.infer<typeof taskNameEdits>;
const pendingTaskNames = new WeakMap<Client, Map<string, TaskNameEdits>>();
export function workflowEditorDraftPart(pathname: string, search: string) {
  const params = new URLSearchParams(search);
  return JSON.stringify([pathname, params.get('namespace') || '', params.get('name') || '']);
}

export function clearWorkflowEditorView(client: Client, pathname: string, search: string) {
  const part = workflowEditorDraftPart(pathname, search);
  writeWorkflowDraft(client, 'graph:' + part, undefined);
  writeWorkflowDraft(client, 'selection:' + part, undefined);
  writeWorkflowTaskNames(client, part, []);
}

export function readWorkflowTaskNames(
  client: Client,
  part: string,
  tasks: readonly { name?: unknown }[],
) {
  const pending = pendingTaskNames.get(client)?.get(part);
  const edits =
    pending ?? taskNameEdits.safeParse(readWorkflowDraft(client, 'names:' + part)).data ?? [];
  return edits.filter(({ index, name }) => tasks[index]?.name === name);
}

export function writeWorkflowTaskNames(client: Client, part: string, edits: TaskNameEdits) {
  let drafts = pendingTaskNames.get(client);
  if (!drafts) pendingTaskNames.set(client, (drafts = new Map()));
  drafts.set(part, edits);
  writeWorkflowDraft(client, 'names:' + part, edits.length ? edits : undefined);
}

function accountPrefix(account: AccountSnapshot | undefined) {
  if (!account?.authenticated || !account.user || !account.expires_at) return '';
  return prefix + [account.user.id, account.expires_at].map(encodeURIComponent).join('/') + '/';
}

export function bindWorkflowDrafts(client: Client, account: AccountSnapshot, workspace: string) {
  const owner = accountPrefix(account);
  if (owner && account.workspaces.some((entry) => entry.id === workspace))
    bindings.set(client, owner + encodeURIComponent(workspace) + '/');
}

export function unbindWorkflowDrafts(client: Client) {
  bindings.delete(client);
  inMemoryDrafts.delete(client);
  pendingTaskNames.delete(client);
}

function accountScopes(account?: AccountSnapshot) {
  const owner = accountPrefix(account);
  return owner && account
    ? account.workspaces.map((entry) => owner + encodeURIComponent(entry.id) + '/')
    : [];
}

export function retainAccountWorkflowDrafts(account?: AccountSnapshot) {
  const scopes = accountScopes(account);
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith(prefix) && !scopes.some((scope) => key.startsWith(scope)))
        sessionStorage.removeItem(key);
    }
  } catch {
    // Drafts remain available in memory if storage is disabled.
  }
}

function isDraftPart(part: string) {
  return draftParts.has(part) || part.startsWith('function:') || part.startsWith('names:');
}

function hasAuthoringContent(part: string, value: unknown) {
  if (value == null) return false;
  if (definitionDraftParts.has(part)) {
    const draft = definitionDraftMetadata.safeParse(value).data;
    return Boolean(
      draft &&
      (draft.unknown ||
        (!draft.receipt &&
          (draft.commandInput || draft.spec !== (draft.loaded?.spec_json ?? '{}')))),
    );
  }
  if (part.startsWith('function:')) {
    const draft = functionDraftMetadata.safeParse(value).data;
    return Boolean(draft && !draft.saved && !draft.pristine);
  }
  return true;
}

export function hasAccountAuthoringDrafts(account?: AccountSnapshot, client?: Client | null) {
  const scopes = accountScopes(account);
  if (!scopes.length) return false;
  if (client && scopes.includes(bindings.get(client) ?? '') && inMemoryDrafts.get(client)?.size)
    return true;
  try {
    for (const key of Object.keys(sessionStorage)) {
      const scope = scopes.find((candidate) => key.startsWith(candidate));
      if (!scope) continue;
      const part = key.slice(scope.length);
      if (!isDraftPart(part)) continue;
      const stored = sessionStorage.getItem(key);
      if (stored === null) continue;
      try {
        if (hasAuthoringContent(part, parse(stored))) return true;
      } catch {
        // Invalid retained data cannot be recovered by the editor.
      }
    }
  } catch {
    // The active client can still retain in-memory authoring drafts.
  }
  return false;
}

export function isAuthoringPath(path: string) {
  return /^\/(?:manifests\/(?:job|workflow)|definitions\/(?:jobs|workflows)|functions\/(?:new|[1-9]\d*\/edit))(?:\?|$)/.test(
    path,
  );
}

export function workflowDraftStorageKey(client: Client, part: string) {
  const scope = bindings.get(client);
  return scope && scope + part;
}

export function readWorkflowDraft(client: Client, part: string): unknown {
  const key = workflowDraftStorageKey(client, part);
  if (!key) return;
  try {
    const data = sessionStorage.getItem(key);
    return data === null
      ? undefined
      : parse(data, undefined, {
          parseNumber(raw) {
            const number = Number(raw);
            return /^-?\d+$/.test(raw) && !Number.isSafeInteger(number) ? BigInt(raw) : number;
          },
        });
  } catch {
    return undefined;
  }
}

export function writeWorkflowDraft(client: Client, part: string, value: unknown) {
  const key = workflowDraftStorageKey(client, part);
  if (!key) return;
  if (isDraftPart(part)) {
    const drafts = inMemoryDrafts.get(client) ?? new Set<string>();
    if (hasAuthoringContent(part, value)) drafts.add(part);
    else drafts.delete(part);
    inMemoryDrafts.set(client, drafts);
  }
  try {
    if (value === undefined) sessionStorage.removeItem(key);
    else {
      const data = stringify(value);
      if (data !== undefined) sessionStorage.setItem(key, data);
    }
  } catch {
    // The in-memory draft is still available for this page.
  }
}
