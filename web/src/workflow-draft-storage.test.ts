import { afterEach, expect, test, vi } from 'vitest';
import type { AccountSnapshot } from './api/accounts';
import type { Client } from './api/transport';
import { functionInput, getFunctionDraft, setFunctionDraft } from './function-management-state';
import {
  monitoringDraft,
  monitoringDraftScope,
  retainMonitoringSubmission,
} from './monitoring-creations';
import {
  bindWorkflowDrafts,
  hasAccountAuthoringDrafts,
  retainAccountWorkflowDrafts,
  unbindWorkflowDrafts,
  writeWorkflowDraft,
} from './workflow-draft-storage';

function account(user: string, expiresAt = '2026-12-01T00:00:00Z'): AccountSnapshot {
  return {
    initialized: true,
    authenticated: true,
    user: { id: user, username: user, installation_admin: false },
    expires_at: expiresAt,
    workspaces: ['reporting', 'warehouse'].map((id) => ({
      id,
      name: id,
      slug: id,
      role: 'operator',
    })),
  };
}

function useStorage() {
  const data = {} as Record<string, string>;
  Object.defineProperties(data, {
    getItem: { value: (key: string) => data[key] ?? null },
    setItem: { value: (key: string, value: string) => (data[key] = value) },
    removeItem: { value: (key: string) => delete data[key] },
  });
  vi.stubGlobal('sessionStorage', data);
}

afterEach(() => vi.unstubAllGlobals());

test('sign-out detects retained authoring across the current account workspaces and session', () => {
  useStorage();
  const first = {} as Client;
  const second = {} as Client;
  const author = account('author');
  bindWorkflowDrafts(first, author, 'reporting');
  bindWorkflowDrafts(second, author, 'warehouse');
  writeWorkflowDraft(first, 'job:tab', 'configuration');
  writeWorkflowDraft(first, 'selection:graph', 1);
  writeWorkflowDraft(first, 'jobs', {
    spec: '{"schedule":""}',
    loaded: { spec_json: '{"schedule":""}' },
  });
  expect(hasAccountAuthoringDrafts(author, first)).toBe(false);

  writeWorkflowDraft(second, 'job:builder', { draft: { name: 'warehouse-reconciliation' } });
  expect(hasAccountAuthoringDrafts(author, first)).toBe(true);
  expect(hasAccountAuthoringDrafts(account('second-user'), second)).toBe(false);
  expect(hasAccountAuthoringDrafts(account('author', '2026-12-02T00:00:00Z'), second)).toBe(false);

  retainAccountWorkflowDrafts();
  unbindWorkflowDrafts(first);
  unbindWorkflowDrafts(second);
  expect(hasAccountAuthoringDrafts(author, first)).toBe(false);
});

test('the current client can report an in-memory draft when browser storage is unavailable', () => {
  vi.stubGlobal('sessionStorage', {
    setItem: () => {
      throw new Error('storage unavailable');
    },
  });
  const client = {} as Client;
  const author = account('author');
  bindWorkflowDrafts(client, author, 'reporting');
  writeWorkflowDraft(client, 'job:builder', { draft: { name: 'nightly-report' } });
  expect(hasAccountAuthoringDrafts(author, client)).toBe(true);
  expect(hasAccountAuthoringDrafts(account('second-user'), client)).toBe(false);
  unbindWorkflowDrafts(client);
  expect(hasAccountAuthoringDrafts(author, client)).toBe(false);
});

test('an unfinished monitoring submission restores only in its account and workspace', () => {
  useStorage();
  const original = {} as Client;
  const reload = {} as Client;
  const otherWorkspace = {} as Client;
  const newSession = {} as Client;
  const author = account('author');
  const scope = monitoringDraftScope('checks', '');
  bindWorkflowDrafts(original, author, 'reporting');
  retainMonitoringSubmission(original, scope, 'monthly-health');
  bindWorkflowDrafts(reload, author, 'reporting');
  bindWorkflowDrafts(otherWorkspace, author, 'warehouse');
  bindWorkflowDrafts(newSession, account('author', '2026-12-02T00:00:00Z'), 'reporting');
  expect(monitoringDraft(reload, scope)).toMatchObject({
    values: { name: 'monthly-health', url: '' },
    uncertain: true,
    restoredSubmission: true,
  });
  expect(monitoringDraft(otherWorkspace, scope).uncertain).toBe(false);
  expect(monitoringDraft(newSession, scope).uncertain).toBe(false);
});

test('a loaded Function stays clean until it is edited, including after browser reload', () => {
  useStorage();
  const client = {} as Client;
  const reload = {} as Client;
  const author = account('author');
  const loaded = {
    input: { ...functionInput(), name: 'batch-reports', image: 'busybox:1.37.0' },
    expectedVersion: 2,
    requestID: 'ffca71ba-7db9-4238-a3d0-f939456c2954',
  };
  bindWorkflowDrafts(client, author, 'reporting');
  setFunctionDraft(client, '3', loaded, 'pristine');
  expect(hasAccountAuthoringDrafts(author, client)).toBe(false);
  bindWorkflowDrafts(reload, author, 'reporting');
  expect(getFunctionDraft(reload, '3').expectedVersion).toBe(2);
  expect(hasAccountAuthoringDrafts(author, reload)).toBe(false);

  const legacyFormat = { ...loaded, input: { ...loaded.input, description: 'Night shift' } };
  setFunctionDraft(reload, '3', legacyFormat);
  expect(hasAccountAuthoringDrafts(author, reload)).toBe(true);
  expect(hasAccountAuthoringDrafts(author)).toBe(true);

  setFunctionDraft(reload, '3', loaded, 'pristine');
  expect(hasAccountAuthoringDrafts(author, reload)).toBe(false);
  writeWorkflowDraft(reload, 'function:5', legacyFormat);
  expect(hasAccountAuthoringDrafts(author)).toBe(true);
});
