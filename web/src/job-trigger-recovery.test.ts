import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, test, vi } from 'vitest';
import { OperationsProvider } from './operations';
import { jobTriggerTarget, useOperations } from './operation-state';
import { SessionContext, type Session } from './session';
import type { Job } from './api/contracts';
import { APIError, type Client } from './api/transport';
import type { AccountClient, AccountSnapshot } from './api/accounts';
import { bindWorkflowDrafts, writeWorkflowDraft } from './workflow-draft-storage';

const job = {
  id: 7,
  tenant_id: 'finance',
  name: 'delivery',
  source_uid: 'source-7',
  suspend: false,
} as Job;
const account: AccountSnapshot = {
  authenticated: true,
  initialized: true,
  expires_at: '2027-01-01T00:00:00Z',
  csrf_token: 'session-one',
  user: { id: 'alice', username: 'alice', installation_admin: false },
  workspaces: ['finance', 'support'].map((id) => ({ id, name: id, slug: id, role: 'operator' })),
};
const receipt = {
  namespace: 'tasks',
  name: 'delivery-run',
  occurrence_key: 'occurrence',
  phase: '',
  trigger: 'Manual',
  created: true,
};

function tab() {
  const data = new Map<string, string>();
  const storage = {
    getItem: (name: string) => data.get(name) ?? null,
    setItem: (name: string, value: string) => {
      data.set(name, value);
    },
    removeItem: (name: string) => {
      data.delete(name);
    },
  };
  vi.stubGlobal('sessionStorage', storage);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  return { data, storage };
}

async function mount(
  trigger: Client['trigger'],
  user = account,
  tenant = job.tenant_id,
  listSessions: AccountClient['sessions'] = async () => ({
    items: [
      {
        id: 'public-session-id',
        expires_at: user.expires_at!,
        current: true,
        created_at: '',
        last_seen_at: '',
      },
    ],
  }),
  waitForRecovery = true,
  restore: AccountClient['restore'] = async () => user,
) {
  // The capture component renders no DOM. React still commits and cleans up the provider's effects.
  const doc = { addEventListener() {}, activeElement: null, body: null, defaultView: {} };
  doc.defaultView = { document: doc, HTMLIFrameElement: class {} };
  vi.stubGlobal('window', doc.defaultView);
  const root = createRoot({
    nodeType: 1,
    tagName: 'DIV',
    ownerDocument: doc,
    addEventListener() {},
    namespaceURI: 'http://www.w3.org/1999/xhtml',
  } as unknown as HTMLElement);
  const client = { trigger } as Client;
  bindWorkflowDrafts(client, user, tenant);
  const value = {
    mode: 'live',
    targetTenant: tenant,
    account: user,
    accounts: { sessions: listSessions, restore },
    client,
  } as unknown as Session;
  let operations!: ReturnType<typeof useOperations>;
  function Capture() {
    operations = useOperations();
    return null;
  }
  await act(async () =>
    root.render(
      createElement(
        SessionContext.Provider,
        { value },
        createElement(OperationsProvider, { children: createElement(Capture) }),
      ),
    ),
  );
  if (waitForRecovery)
    await vi.waitFor(
      async () => {
        await act(async () => {});
        expect(operations.triggerRestoring).toBe(false);
      },
      { interval: 1 },
    );
  return {
    get operations() {
      return operations;
    },
    submit: (target = job) =>
      act(async () => {
        await operations.submit(target);
      }),
    unmount: () => act(async () => root.unmount()),
  };
}

afterEach(() => vi.unstubAllGlobals());

test('a lost Job trigger reply keeps its first key before dispatch and after remount', async () => {
  const { data } = tab();
  const keys: string[] = [];
  let recordedAtDispatch = false;
  const first = await mount(async (_, key) => {
    keys.push(key);
    recordedAtDispatch = [...data.values()].some((value) => value.includes(key));
    throw new Error('response lost');
  });
  await first.submit();
  expect(recordedAtDispatch).toBe(true);
  await first.unmount();

  const retry = await mount(async (_, key) => {
    keys.push(key);
    return receipt;
  });
  expect(retry.operations.intents[jobTriggerTarget(job)]).toMatchObject({
    key: keys[0],
    pending: false,
  });
  expect(keys).toHaveLength(1);
  await retry.submit();
  expect(keys).toEqual([keys[0], keys[0]]);
  await retry.unmount();

  const restored = await mount(vi.fn());
  expect(restored.operations.receipts[keys[0]]?.receipt).toEqual(receipt);
  await restored.unmount();
});

test('a definite rejection clears a first submission but cannot resolve an earlier lost reply', async () => {
  const { data } = tab();
  const refused = () => {
    throw new APIError('Denied', 403, 'FORBIDDEN');
  };
  const denied = await mount(refused);
  await denied.submit();
  expect(denied.operations.intents[jobTriggerTarget(job)].unknown).toBeFalsy();
  expect(data.size).toBe(0);
  await denied.unmount();

  const lost = await mount(() => {
    throw new Error('response lost');
  });
  await lost.submit();
  const key = lost.operations.intents[jobTriggerTarget(job)].key;
  await lost.unmount();
  const replay = await mount(refused);
  await replay.submit();
  expect(replay.operations.intents[jobTriggerTarget(job)]).toMatchObject({ key, unknown: true });
  await act(async () => {
    replay.operations.prepare(job, true);
  });
  expect(replay.operations.intents[jobTriggerTarget(job)].key).toBe(key);
  await replay.unmount();
  const restored = await mount(vi.fn());
  expect(restored.operations.intents[jobTriggerTarget(job)]).toMatchObject({ key, unknown: true });
  await restored.unmount();
});

test('a confirmed trigger requires an explicit new operation before sending a different key', async () => {
  tab();
  const trigger = vi.fn<Client['trigger']>(async () => receipt);
  const view = await mount(trigger);
  await view.submit();
  await view.submit();
  expect(trigger).toHaveBeenCalledTimes(1);
  await act(async () => {
    view.operations.prepare(job, true);
  });
  await view.submit();
  expect(trigger).toHaveBeenCalledTimes(2);
  expect(trigger.mock.calls[1][1]).not.toBe(trigger.mock.calls[0][1]);
  expect(Object.keys(view.operations.receipts)).toHaveLength(2);
  await view.unmount();
});

test('account, browser session, workspace and revision select independent trigger identities', async () => {
  const { data } = tab();
  const first = await mount(async () => {
    throw new Error('response lost');
  });
  await first.submit();
  const key = first.operations.intents[jobTriggerTarget(job)].key;
  await first.unmount();
  expect([...data.keys()].join()).not.toContain(account.csrf_token);
  for (const [owner, tenant] of [
    [{ ...account, user: { ...account.user!, id: 'another-user' } }, job.tenant_id],
    [{ ...account, csrf_token: 'different-session-with-the-same-expiry' }, job.tenant_id],
    [account, 'support'],
  ] as const) {
    const other = await mount(vi.fn(), owner, tenant);
    expect(Object.keys(other.operations.intents)).toHaveLength(0);
    await other.unmount();
  }
  const restored = await mount(vi.fn(async () => receipt));
  for (const other of [
    { ...job, id: 8 },
    { ...job, source_uid: 'another-source' },
  ]) {
    await restored.submit(other);
    expect(restored.operations.intents[jobTriggerTarget(other)].key).not.toBe(key);
  }
  expect(restored.operations.intents[jobTriggerTarget(job)]).toMatchObject({ key, unknown: true });
  await restored.unmount();
});

test.each([true, false])(
  'unreadable or unwritable storage stops dispatch with SubtleCrypto=%s',
  async (secure) => {
    if (!secure) vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) });
    const { storage, data } = tab();
    const trigger = vi.fn<Client['trigger']>(async () => receipt);
    const view = await mount(trigger);
    const write = vi.spyOn(storage, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    await view.submit();
    expect(trigger).not.toHaveBeenCalled();
    expect(view.operations.intents[jobTriggerTarget(job)].error?.message).toMatch(
      /No trigger was sent/,
    );
    write.mockRestore();
    await view.submit();
    await view.unmount();
    expect(trigger).toHaveBeenCalledTimes(1);

    const original = [...data.entries()][0];
    data.set(original[0], 'unreadable');
    const unreadable = await mount(trigger);
    await unreadable.submit();
    expect(trigger).toHaveBeenCalledTimes(1);
    expect(data.get(original[0])).toBe('unreadable');
    await unreadable.unmount();
  },
);

test('HTTP without SubtleCrypto restores an unknown trigger only for its current public session ID', async () => {
  const { data } = tab();
  const random = crypto.getRandomValues.bind(crypto);
  vi.stubGlobal('crypto', { getRandomValues: random });
  const first = await mount(async () => {
    throw new Error('response lost');
  });
  await first.submit();
  const key = first.operations.intents[jobTriggerTarget(job)].key;
  expect([...data.keys()].join()).not.toContain(account.csrf_token);
  await first.unmount();
  const other = await mount(
    vi.fn(),
    account,
    job.tenant_id,
    vi.fn(async () => ({
      items: [
        {
          id: 'other-session',
          current: true,
          expires_at: account.expires_at!,
          created_at: '',
          last_seen_at: '',
        },
      ],
    })),
  );
  expect(Object.keys(other.operations.intents)).toHaveLength(0);
  await other.unmount();
  const retry = vi.fn<Client['trigger']>(async () => receipt);
  const reloaded = await mount(retry);
  expect(reloaded.operations.intents[jobTriggerTarget(job)]).toMatchObject({ key, unknown: true });
  expect(retry).not.toHaveBeenCalled();
  await reloaded.submit();
  expect(retry).toHaveBeenCalledWith(job.id, key);
  await reloaded.unmount();
});

test('an in-flight trigger survives unmount and its late response cannot update a different workspace', async () => {
  tab();
  let finish!: (receipt: Awaited<ReturnType<Client['trigger']>>) => void;
  const inFlight = new Promise<Awaited<ReturnType<Client['trigger']>>>((resolve) => {
    finish = resolve;
  });
  const first = await mount(() => inFlight);
  let submitted!: Promise<boolean>;
  await act(async () => {
    submitted = first.operations.submit(job);
  });
  const key = first.operations.intents[jobTriggerTarget(job)].key;
  await first.unmount();
  const other = await mount(vi.fn(), account, 'support');
  finish(receipt);
  expect(await submitted).toBe(false);
  expect(Object.keys(other.operations.receipts)).toHaveLength(0);
  await other.unmount();
  const recovered = await mount(vi.fn());
  expect(recovered.operations.intents[jobTriggerTarget(job)]).toMatchObject({
    key,
    unknown: true,
    pending: false,
  });
  await recovered.unmount();
});

test('a pending HTTP session lookup leaves accepted receipts available and its late result cannot cross logins', async () => {
  tab();
  const key = crypto.randomUUID();
  vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) });
  const legacyClient = {} as Client;
  bindWorkflowDrafts(legacyClient, account, job.tenant_id);
  writeWorkflowDraft(legacyClient, 'job-trigger-receipts', [
    { job, key, receipt, acceptedAt: Date.now() },
  ]);
  let finish!: (sessions: Awaited<ReturnType<AccountClient['sessions']>>) => void;
  const pending = new Promise<Awaited<ReturnType<AccountClient['sessions']>>>((resolve) => {
    finish = resolve;
  });
  const send = vi.fn<Client['trigger']>();
  const restoring = await mount(send, account, job.tenant_id, () => pending, false);
  expect(restoring.operations.triggerRestoring).toBe(true);
  expect(restoring.operations.receipts[key]?.receipt).toEqual(receipt);
  await restoring.submit({ ...job, id: 8 });
  expect(send).not.toHaveBeenCalled();
  await restoring.unmount();
  const other = await mount(send, { ...account, user: { ...account.user!, id: 'bob' } }, 'support');
  await act(async () =>
    finish({
      items: [{ id: 'old', current: true, expires_at: account.expires_at!, created_at: '' }],
    }),
  );
  expect(Object.keys(other.operations.intents)).toHaveLength(0);
  await other.unmount();
  const failed = await mount(send, account, job.tenant_id, async () => {
    throw new Error('unavailable');
  });
  expect(failed.operations.receipts[key]?.receipt).toEqual(receipt);
  await failed.submit({ ...job, id: 8 });
  expect(send).not.toHaveBeenCalled();
  await failed.unmount();
});

test('an accepted response with an unwritable receipt retains the original key after reload', async () => {
  const { storage } = tab();
  const send = vi.fn<Client['trigger']>(async () => {
    vi.spyOn(storage, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    return receipt;
  });
  const view = await mount(send);
  await view.submit();
  const key = send.mock.calls[0][1];
  expect(view.operations.receipts[key].error?.message).toMatch(/receipt could not be saved/);
  await act(async () => {
    view.operations.prepare(job, true);
  });
  await view.submit();
  expect(send).toHaveBeenCalledTimes(1);
  await view.unmount();
  const retry = await mount(vi.fn());
  expect(retry.operations.intents[jobTriggerTarget(job)]).toMatchObject({ key, unknown: true });
  await retry.unmount();
});

test('a cookie change during HTTP session lookup cannot claim another login with the same expiry', async () => {
  const { data } = tab();
  vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) });
  const send = vi.fn<Client['trigger']>();
  const view = await mount(send, account, job.tenant_id, undefined, true, async () => ({
    ...account,
    csrf_token: 'new-cookie-same-expiry',
  }));
  await view.submit();
  expect(send).not.toHaveBeenCalled();
  expect(data.size).toBe(0);
  await view.unmount();
});
