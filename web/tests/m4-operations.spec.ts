import { signIn } from './support';
import { test, expect, type Page } from './support';
const stamp = '2026-10-19T01:00:00Z';
const fn = {
  ready: true,
  active_revision_version: 1,
  id: 27,
  tenant_id: 'tenant',
  resource_group_id: '',
  name: 'indexer',
  description: 'Search catalog',
  status: 'active',
  image: 'busybox:1.37',
  command: ['sh'],
  args: [],
  timeout_seconds: 120,
  retry_limit: 1,
  history_success: 20,
  history_failed: 20,
  labels: {},
  version: 3,
  created_at: stamp,
  updated_at: stamp,
};
const wf = {
  id: 412,
  name: 'billing-close',
  namespace: 'orbitjob',
  source_uid: 'wf-source',
  generation: 1,
  schedule: '',
  suspend: false,
  fail_policy: 'Continue',
  timeout_seconds: 120,
  task_count: 1,
  created_at: stamp,
  tasks: [{ name: 'index', job_ref: 'indexer', depends_on: [] }],
};
const run = {
  id: 94,
  workflow_source_uid: 'wf-source',
  revision_id: 412,
  occurrence_key: 'wf-occurrence',
  trigger: 'Manual',
  actor: 'key',
  phase: 'Running',
  created_at: stamp,
  updated_at: stamp,
  steps: [],
};
async function setup(page: Page, kind = 'function') {
  await page.route('**/api/v1/**', (route) => {
    if (new URL(route.request().url()).pathname.startsWith('/api/v1/auth/'))
      return route.fallback();
    if (new URL(route.request().url()).pathname === '/api/v1/identity') return route.fallback();
    const path = new URL(route.request().url()).pathname;
    const data =
      path === '/api/v1/functions'
        ? { items: [fn] }
        : path === '/api/v1/functions/27'
          ? fn
          : path === '/api/v1/workflows'
            ? { items: [wf] }
            : path === '/api/v1/workflows/412'
              ? wf
              : path === '/api/v1/workflows/412/runs'
                ? { items: [run] }
                : path === '/api/v1/workflows/412/runs/94'
                  ? run
                  : path === '/api/v1/workflows/412/execution-controls'
                    ? {
                        source_mode: 'workflow',
                        source_uid: wf.source_uid,
                        version: 1,
                        schedule_paused: false,
                        execution_paused: false,
                        tombstoned: false,
                        can_manage: false,
                      }
                    : { items: [] };
    return route.fulfill({ json: data });
  });
  await page.goto('/console/connection');
  await signIn(page, 'otj_m4_test_fake_key');
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: kind === 'function' ? 'Functions' : 'Workflows', exact: true })
    .click();
  await page
    .getByRole('link', { name: kind === 'function' ? 'indexer' : 'billing-close', exact: true })
    .click();
}

for (const supported of [true, false]) {
  test(`Workflow receipt ${supported ? 'does one exact lookup' : 'still finds the run with earlier API paging'}`, async ({
    page,
  }) => {
    await setup(page, 'workflow');
    await page.route('**/openapi.json', (route) =>
      route.fulfill({
        json: {
          paths: {
            '/api/v1/workflows/{id}/runs': {
              get: {
                parameters: supported ? [{ name: 'occurrence_key', in: 'query' }] : [],
              },
            },
          },
        },
      }),
    );
    const history: { key: string | null; offset: number; limit: number }[] = [];
    const match = { ...run, phase: 'Succeeded' };
    await page.route(/\/api\/v1\/workflows\/412\/runs(?:\?.*)?$/, (route) => {
      if (route.request().method() === 'POST')
        return route.fulfill({
          json: {
            namespace: wf.namespace,
            name: 'accepted-workflow',
            occurrence_key: run.occurrence_key,
            trigger: 'Manual',
            phase: 'Pending',
            created: true,
          },
        });
      const params = new URL(route.request().url()).searchParams;
      const key = params.get('occurrence_key');
      const offset = Number(params.get('offset'));
      const limit = Number(params.get('limit'));
      history.push({ key, offset, limit });
      return route.fulfill({
        json: {
          items:
            key === run.occurrence_key || offset === 20
              ? [match]
              : Array.from({ length: 20 }, (_, n) => ({
                  ...match,
                  id: n + 1,
                  occurrence_key: `another-${n}`,
                })),
        },
      });
    });
    await page.getByRole('button', { name: `Trigger ${wf.name}`, exact: true }).click();
    await page.getByRole('button', { name: 'Confirm trigger', exact: true }).click();
    const execution = page.getByRole('link', { name: 'Open this execution', exact: true });
    await expect(execution).toHaveAttribute('href', '/console/workflows/412/runs/94');
    expect(history).toEqual(
      supported
        ? [{ key: run.occurrence_key, offset: 0, limit: 2 }]
        : [
            { key: null, offset: 0, limit: 20 },
            { key: null, offset: 20, limit: 20 },
          ],
    );
  });
}

test('an accepted Workflow receipt reports a blocked reference before a ledger Run exists', async ({
  page,
}, testInfo) => {
  await setup(page, 'workflow');
  await page.route('**/openapi.json', (route) =>
    route.fulfill({
      json: {
        paths: {
          '/api/v1/workflows/{id}/runs': {
            get: { parameters: [{ name: 'occurrence_key', in: 'query' }] },
          },
        },
      },
    }),
  );
  const occurrence = 'a'.repeat(64);
  let requests = 0;
  let status: 'blocked' | 'not_observed' | 'unavailable' | 'recorded' = 'blocked';
  await page.route(/\/api\/v1\/workflows\/412\/runs(?:\?.*)?$/, (route) => {
    if (route.request().method() === 'POST') {
      requests++;
      return route.fulfill({
        json: {
          namespace: wf.namespace,
          name: 'billing-close-' + occurrence,
          occurrence_key: occurrence,
          trigger: 'Manual',
          phase: '',
          created: true,
        },
      });
    }
    if (new URL(route.request().url()).searchParams.get('occurrence_key') !== occurrence)
      return route.fulfill({ json: { items: [] } });
    return route.fulfill({
      json:
        status === 'recorded'
          ? { items: [{ ...run, occurrence_key: occurrence, phase: 'Succeeded' }] }
          : {
              items: [],
              request_status:
                status === 'blocked'
                  ? { state: 'present', blocking_reason: 'workflow_reference_not_ready' }
                  : { state: status },
            },
    });
  });
  await page.getByRole('button', { name: `Trigger ${wf.name}`, exact: true }).click();
  const observedResponse = page.waitForResponse(
    (response) =>
      response.request().method() === 'GET' &&
      new URL(response.url()).searchParams.get('occurrence_key') === occurrence,
  );
  await page.getByRole('button', { name: 'Confirm trigger', exact: true }).click();
  await observedResponse;
  const receipt = page.getByRole('region', { name: 'Observed execution', exact: true });
  await expect(receipt).toBeVisible();
  await expect(
    receipt.getByRole('button', { name: 'Check execution history again' }),
  ).toBeEnabled();
  await expect(receipt).toContainText('Waiting for a referenced Job to become ready');
  await expect(receipt.getByRole('link', { name: 'Open this execution' })).toHaveCount(0);
  await expect(receipt.getByRole('button', { name: 'Cancel' })).toHaveCount(0);
  status = 'not_observed';
  await receipt.getByRole('button', { name: 'Check execution history again' }).click();
  await expect(receipt).toContainText('The WorkflowRun was not observed');
  await expect(receipt.getByRole('link', { name: 'Open this execution' })).toHaveCount(0);
  await page.screenshot({
    path: testInfo.outputPath('request-not-observed.png'),
    animations: 'disabled',
  });

  status = 'unavailable';
  await receipt.getByRole('button', { name: 'Check execution history again' }).click();
  await expect(receipt).toContainText('Workflow request status is unavailable');
  await expect(receipt.getByRole('link', { name: 'Open this execution' })).toHaveCount(0);

  status = 'blocked';
  await receipt.getByRole('button', { name: 'Check execution history again' }).click();
  await expect(receipt).toContainText('Waiting for a referenced Job to become ready');
  await page
    .locator('details')
    .filter({ has: receipt })
    .last()
    .screenshot({
      path: testInfo.outputPath('blocked-receipt.png'),
      animations: 'disabled',
    });

  status = 'recorded';
  await receipt.getByRole('button', { name: 'Check execution history again' }).click();
  await expect(receipt.getByRole('link', { name: 'Open this execution' })).toHaveAttribute(
    'href',
    '/console/workflows/412/runs/94',
  );
  await page.screenshot({
    path: testInfo.outputPath('recorded-execution.png'),
    animations: 'disabled',
  });
  expect(requests).toBe(1);
});

test('a Function receipt opens terminal output beyond its first thousand history rows', async ({
  page,
}, testInfo) => {
  await setup(page, 'function');
  await page.route('**/openapi.json', (route) =>
    route.fulfill({
      json: {
        paths: {
          '/api/v1/functions/{id}/runs': {
            get: { parameters: [{ name: 'occurrence_key', in: 'query' }] },
          },
        },
      },
    }),
  );
  const occurrence = 'b'.repeat(64);
  const invocation = {
    id: 1001,
    run_id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    function_id: fn.id,
    occurrence_key: occurrence,
    status: 'canceled',
    triggered_at: stamp,
    created_at: stamp,
    version: 1,
  };
  const history: { key: string | null; offset: number }[] = [];
  await page.route('**/api/v1/functions/27/runs?*', (route) => {
    const params = new URL(route.request().url()).searchParams;
    const key = params.get('occurrence_key');
    const offset = Number(params.get('offset'));
    history.push({ key, offset });
    return route.fulfill({
      json: {
        items:
          key === occurrence || offset === 1000
            ? [invocation]
            : Array.from({ length: 20 }, (_, index) => ({
                ...invocation,
                id: offset + index + 1,
                run_id: `77777777-7777-7777-7777-${String(offset + index).padStart(12, '0')}`,
                occurrence_key: `another-${offset + index}`,
              })),
      },
    });
  });
  await page.route('**/api/v1/functions/27/invoke?*', (route) =>
    route.fulfill({
      status: 201,
      json: {
        namespace: 'orbitjob',
        name: 'accepted-indexer',
        occurrence_key: occurrence,
        trigger: 'Function',
        phase: 'Pending',
        created: true,
      },
    }),
  );
  await page.route(
    (url) => url.pathname === `/api/v1/functions/27/runs/${invocation.run_id}`,
    (route) => route.fulfill({ json: invocation }),
  );
  await page.route(`**/api/v1/functions/27/runs/${invocation.run_id}/logs/archive?*`, (route) =>
    route.fulfill({
      json: {
        state: 'sealed',
        reason: '',
        outcome: 'Canceled',
        records: [
          {
            id: 'shutdown-1',
            sequence: 1,
            time: stamp,
            observed_at: stamp,
            kind: 'stdout',
            stage: 'running',
            attempt: 1,
            pod_uid: 'indexer-pod',
            container: 'workload',
            restart: 0,
            text: 'Indexer stopped after cancellation request.',
          },
        ],
        gaps: [],
        next: 1,
        has_more: false,
        output_bytes: 43,
        retained_bytes: 43,
        limit_bytes: 1024,
      },
    }),
  );
  await page.getByRole('button', { name: 'Invoke indexer', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm invoke', exact: true }).click();
  const receipt = page.getByRole('region', { name: 'Observed execution', exact: true });
  const execution = receipt.getByRole('link', { name: 'Open this execution', exact: true });
  await expect(execution.or(receipt.getByRole('alert'))).toBeVisible();
  await expect(page.locator('[role="dialog"]')).toHaveCount(0);
  await page
    .locator('details')
    .filter({ has: receipt })
    .last()
    .screenshot({
      path: testInfo.outputPath('invocation-receipt.png'),
    });
  await expect(execution).toHaveAttribute(
    'href',
    `/console/functions/27/runs/${invocation.run_id}`,
  );
  expect(history.filter((query) => query.key)).toEqual([{ key: occurrence, offset: 0 }]);
  expect(history.filter((query) => !query.key).every((query) => query.offset === 0)).toBe(true);
  await execution.click();
  const archive = page.getByRole('region', { name: 'Execution logs' });
  const retainedLine = archive.getByText('Indexer stopped after cancellation request.');
  await expect(retainedLine).toBeVisible();
  await retainedLine.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('invocation-archive.png') });
});

for (const kind of ['function', 'workflow'] as const) {
  test(`${kind} unknown result preserves request identity and gates new intent across navigation`, async ({
    page,
  }) => {
    await setup(page, kind);
    const keys: string[] = [];
    let attempt = 0;
    const endpoint =
      kind === 'function'
        ? '**/api/v1/functions/27/invoke?wait_seconds=0*'
        : /\/api\/v1\/workflows\/412\/runs(?:\?.*)?$/;
    await page.route(endpoint, async (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      keys.push(route.request().headers()['x-orbitjob-idempotency-key']);
      if (++attempt === 1) return route.abort('connectionreset');
      return route.fulfill({
        json: {
          namespace: 'orbitjob',
          name: 'actual-run-ref',
          occurrence_key: 'server-occurrence-key',
          trigger: kind === 'function' ? 'Function' : 'Manual',
          phase: 'Pending',
          created: false,
        },
      });
    });
    const verb = kind === 'function' ? 'Invoke' : 'Trigger';
    await page
      .getByRole('button', {
        name: `${verb} ${kind === 'function' ? 'indexer' : 'billing-close'}`,
        exact: true,
      })
      .click();
    await page.getByRole('button', { name: `Confirm ${verb.toLowerCase()}`, exact: true }).click();
    await expect(page.getByText('The previous result is unknown.', { exact: false })).toBeVisible();
    await page.getByRole('button', { name: 'Keep reviewing', exact: true }).click();
    const receipt = page.getByRole('region', { name: new RegExp('receipt for') });
    await expect(receipt).toContainText('outcome unknown');
    await expect(receipt).not.toContainText('actual-run-ref');
    await expect(
      page.getByRole('button', {
        name: `${verb} ${kind === 'function' ? 'indexer' : 'billing-close'}`,
        exact: true,
      }),
    ).toBeDisabled();
    await page
      .getByRole('navigation', { name: 'Main navigation' })
      .getByRole('link', { name: 'Checks', exact: true })
      .click();
    await expect(page).toHaveURL(/\/console\/checks$/);
    const activity = page.locator('details.operation-activity');
    await expect(activity).not.toHaveAttribute('open');
    await activity.locator('summary').first().click();
    await expect(receipt).toBeVisible();
    await receipt.getByRole('button', { name: 'Retry same request' }).click();
    await expect(receipt.locator('summary').first()).toContainText('accepted');
    await receipt.getByText('Request identity and original response', { exact: true }).click();
    await expect(receipt.getByText('server-occurrence-key', { exact: true })).toBeVisible();
    await expect(receipt).toContainText('server-occurrence-key');
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
    expect(keys[0]).not.toBe('server-occurrence-key');
    await expect(receipt.getByRole('button', { name: 'Dismiss' })).toBeEnabled();
    await receipt.getByRole('button', { name: 'Dismiss' }).click();
    await expect(receipt).toHaveCount(0);
  });
}
test('a waiting Function invocation keeps the wait and request identity on replay', async ({
  page,
}) => {
  await setup(page);
  const requests: { key: string; wait: string | null; version: string | null }[] = [];
  await page.route(/\/api\/v1\/functions\/27\/invoke\?/, (route) => {
    const params = new URL(route.request().url()).searchParams;
    requests.push({
      key: route.request().headers()['x-orbitjob-idempotency-key'],
      wait: params.get('wait_seconds'),
      version: params.get('expected_version'),
    });
    if (requests.length === 1) return route.abort('connectionreset');
    return route.fulfill({
      json: {
        namespace: 'orbitjob',
        name: 'waited-run',
        occurrence_key: 'waited-occurrence',
        trigger: 'Function',
        phase: 'Succeeded',
        created: false,
      },
    });
  });
  await page.getByRole('button', { name: 'Invoke indexer', exact: true }).click();
  const wait = page.getByRole('spinbutton', { name: 'Wait for an outcome (seconds)', exact: true });
  await expect(wait).toHaveAccessibleDescription(/Enter 0 for an immediate receipt/);
  const confirm = page.getByRole('button', { name: 'Confirm invoke', exact: true });
  await wait.fill('61');
  await expect(confirm).toBeDisabled();
  await wait.fill('60');
  await confirm.click();
  await expect(page.getByRole('dialog')).toContainText('The previous result is unknown.');
  await page.getByRole('button', { name: 'Keep reviewing', exact: true }).click();
  const receipt = page.getByRole('region', { name: 'Function invocation receipt for indexer' });
  await receipt.getByRole('button', { name: 'Retry same request', exact: true }).click();
  await expect(receipt.locator('.phase-label')).toHaveText('Succeeded');
  expect(requests).toHaveLength(2);
  expect(requests[0]).toEqual({ key: expect.any(String), wait: '60', version: '3' });
  expect(requests[1]).toEqual(requests[0]);
});

test('a stale Function confirmation reads and reviews a ready version before submitting a new invocation', async ({
  page,
}) => {
  await setup(page);
  await expect(page.getByRole('heading', { name: fn.name, exact: true })).toBeVisible();
  const requests: { key: string; version: string | null }[] = [];
  const next = { ...fn, version: 4, args: ['new-release-input'] };
  let reads = 0;
  await page.route(/\/api\/v1\/functions\/27(?:\?.*)?$/, (route) => {
    reads++;
    if (reads === 1)
      return route.fulfill({
        status: 503,
        json: {
          error: { code: 'UNAVAILABLE', message: 'Definition read temporarily unavailable.' },
        },
      });
    return route.fulfill({
      json: { ...next, ready: reads > 2, active_revision_version: reads > 2 ? 4 : 3 },
    });
  });
  await page.route(/\/api\/v1\/functions\/27\/invoke\?/, (route) => {
    const url = new URL(route.request().url());
    requests.push({
      key: route.request().headers()['x-orbitjob-idempotency-key'],
      version: url.searchParams.get('expected_version'),
    });
    if (requests.length === 1)
      return route.fulfill({
        status: 409,
        json: {
          error: { code: 'CONFLICT', field: 'expected_version', message: 'The Function changed.' },
        },
      });
    return route.fulfill({
      status: 201,
      json: {
        namespace: 'orbitjob',
        name: 'version-four',
        occurrence_key: 'version-four-occurrence',
        trigger: 'Function',
        phase: 'Succeeded',
        created: true,
      },
    });
  });
  await page.route('**/openapi.json', (route) => route.fulfill({ json: { paths: {} } }));
  await page.getByRole('button', { name: 'Invoke indexer', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Confirm invoke', exact: true }).click();
  const read = dialog.getByRole('button', { name: 'Read current definition', exact: true });
  await read.click();
  await expect(dialog).toContainText('Definition read temporarily unavailable.');
  await expect(dialog).toContainText('The Function changed.');
  expect(requests.map((r) => r.version)).toEqual(['3']);
  await read.click();
  await expect(dialog).toContainText('Definition version 4 is getting ready.');
  await expect(dialog.getByRole('button', { name: 'Confirm invoke', exact: true })).toBeDisabled();

  await read.click();
  const current = dialog.getByRole('region', { name: 'Current Function definition', exact: true });
  await expect(current).toContainText('Definition version 4 is ready.');
  await expect(current).toContainText('new-release-input');
  expect(requests).toHaveLength(1);
  await dialog.getByRole('button', { name: 'Confirm invoke version 4', exact: true }).click();
  await expect(
    page.getByRole('region', { name: 'Function invocation receipt for indexer' }).last(),
  ).toContainText('accepted');
  expect(requests.map((r) => r.version)).toEqual(['3', '4']);
  expect(requests[1].key).not.toBe(requests[0].key);

  const previousRun = '255fb37b-c44a-4c6f-a015-388bbfc1eabc';
  let haveRevision = true;
  await page.route(new RegExp(`/api/v1/functions/27/runs/${previousRun}(?:\\?.*)?$`), (route) =>
    route.fulfill({
      json: {
        id: 16,
        run_id: previousRun,
        function_id: 27,
        status: 'success',
        version: 42,
        triggered_at: stamp,
        created_at: stamp,
        ...(haveRevision && { revision_id: 85, definition_version: 3 }),
      },
    }),
  );
  await page.goto(`/console/functions/27/runs/${previousRun}`);
  const fact = (label: string) =>
    page.locator('dt').getByText(label, { exact: true }).locator('xpath=following-sibling::dd');
  await expect(fact('Execution revision')).toHaveText('#85');
  await expect(fact('Definition version')).toHaveText('3');
  await expect(
    page.getByRole('link', { name: 'Open current function', exact: true }),
  ).toBeVisible();
  haveRevision = false;
  await page.reload();
  await expect(fact('Execution revision')).toHaveText('Not recorded');
  await expect(fact('Definition version')).toHaveText('Not recorded');
});

test('a paused Function rejection reads its current state without another invocation', async ({
  page,
}) => {
  await setup(page);
  const invoke = page.getByRole('button', { name: 'Invoke indexer', exact: true });
  await invoke.click();
  const dialog = page.getByRole('dialog');
  const requests: (string | null)[] = [];
  await page.route(/\/api\/v1\/functions\/27\/invoke\?/, (route) => {
    requests.push(new URL(route.request().url()).searchParams.get('expected_version'));
    return route.fulfill({
      status: 409,
      json: {
        error: { code: 'CONFLICT', field: 'status', message: 'cannot invoke a paused function' },
      },
    });
  });
  await page.route(/\/api\/v1\/functions\/27(?:\?.*)?$/, (route) =>
    route.fulfill({ json: { ...fn, status: 'paused', version: 4, ready: false } }),
  );
  await dialog.getByRole('button', { name: 'Confirm invoke', exact: true }).click();
  await dialog.getByRole('button', { name: 'Read current definition', exact: true }).click();
  const current = dialog.getByRole('region', { name: 'Current Function definition', exact: true });
  await expect(current).toContainText('The current Function is paused.');
  await expect(dialog.getByRole('button', { name: 'Confirm invoke', exact: true })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Keep reviewing', exact: true }).click();
  await expect(invoke).toBeDisabled();
  expect(requests).toEqual(['3']);
});

test('a Function receipt with exact history lookup keeps its live Run while terminal history is pending', async ({
  page,
}) => {
  await setup(page);
  const occurrence = 'accepted-function-occurrence';
  const source = 'function-27';
  const run = {
    id: 982,
    tenant_id: 'tenant',
    source_uid: source,
    occurrence_key: occurrence,
    revision_id: 88,
    trigger: 'Function',
    actor: 'fixture-user',
    phase: 'Running',
    attempt: 1,
    max_attempts: 1,
    created_at: stamp,
    updated_at: stamp,
  };
  const queries: URLSearchParams[] = [];
  const terminalQueries: URLSearchParams[] = [];
  let items = [{ ...run, occurrence_key: 'unrelated' }];
  let completed = false;
  await page.route('**/openapi.json', (route) =>
    route.fulfill({
      json: {
        paths: {
          '/api/v1/instances': {
            get: {
              parameters: ['source_uid', 'occurrence_key'].map((name) => ({ name, in: 'query' })),
            },
          },
          '/api/v1/functions/{id}/runs': {
            get: { parameters: [{ name: 'occurrence_key', in: 'query' }] },
          },
        },
      },
    }),
  );
  await page.route('**/api/v1/instances?*', (route) => {
    const params = new URL(route.request().url()).searchParams;
    if (!params.has('occurrence_key')) return route.fallback();
    queries.push(params);
    return route.fulfill({ json: { items } });
  });
  await page.route('**/api/v1/functions/27/runs?*', (route) => {
    const params = new URL(route.request().url()).searchParams;
    if (params.has('occurrence_key')) terminalQueries.push(params);
    return route.fulfill({
      json: {
        items: completed
          ? [
              {
                id: 23,
                run_id: '5e5067e2-420d-4ef5-b089-689943108810',
                function_id: 27,
                occurrence_key: occurrence,
                status: 'canceled',
                version: 1,
                triggered_at: stamp,
                created_at: stamp,
              },
            ]
          : [],
      },
    });
  });
  await page.route('**/api/v1/functions/27/invoke?*', (route) =>
    route.fulfill({
      status: 201,
      json: {
        namespace: 'orbitjob',
        name: 'accepted-on-cluster',
        occurrence_key: occurrence,
        trigger: 'Function',
        phase: 'Pending',
        created: true,
      },
    }),
  );
  await page.getByRole('button', { name: 'Invoke indexer', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm invoke', exact: true }).click();
  const receipt = page.getByRole('region', { name: 'Function invocation receipt for indexer' });
  const live = receipt.getByRole('link', { name: 'Open live run', exact: true });
  await expect.poll(() => queries.length).toBeGreaterThan(0);
  expect(queries[0].get('source_uid')).toBe(source);
  expect(queries[0].get('occurrence_key')).toBe(occurrence);
  expect(queries[0].get('limit')).toBe('2');
  await expect.poll(() => terminalQueries[0]?.get('occurrence_key')).toBe(occurrence);
  await expect(receipt).toContainText('No terminal invocation record has been observed');
  await expect(live).toHaveCount(0);
  items = [run];
  await receipt.getByRole('button', { name: 'Check execution history again' }).click();
  await expect(live).toHaveAttribute('href', '/console/runs/982');
  await expect(receipt).toContainText('Running');
  completed = true;
  await receipt.getByRole('button', { name: 'Check execution history again' }).click();
  await expect(
    receipt.getByRole('link', { name: 'Open this execution', exact: true }),
  ).toHaveAttribute('href', '/console/functions/27/runs/5e5067e2-420d-4ef5-b089-689943108810');
  await expect(live).toHaveCount(0);
});

test('409 is rejected without blind replay; refresh then deliberate new confirmation', async ({
  page,
}) => {
  await setup(page);
  let count = 0;
  await page.route('**/api/v1/functions/27/invoke?wait_seconds=0*', (route) => {
    count++;
    return route.fulfill({
      status: 409,
      json: { error: { code: 'CONFLICT', message: 'The function has no active revision yet' } },
    });
  });
  await page.getByRole('button', { name: 'Invoke indexer' }).click();
  await page.getByRole('button', { name: 'Confirm invoke', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('This request was rejected');
  await expect(
    page.getByRole('dialog').getByRole('button', { name: 'Confirm invoke' }),
  ).toBeDisabled();
  await page.getByRole('button', { name: 'Keep reviewing' }).click();
  expect(count).toBe(1);
  await expect(page.getByRole('button', { name: 'Retry same request' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Refresh definition', exact: true }).click();
  await page.getByRole('button', { name: 'Invoke indexer' }).click();
  await expect(page.getByRole('button', { name: 'Confirm invoke' })).toBeEnabled();
  expect(count).toBe(1);
});
test('pending submit is guarded and disconnect clears unknown receipts', async ({ page }) => {
  await setup(page);
  let release!: () => void;
  const hold = new Promise<void>((r) => (release = r));
  let count = 0;
  await page.route('**/api/v1/functions/27/invoke?wait_seconds=0*', async (route) => {
    count++;
    await hold;
    await route.abort('connectionreset');
  });
  await page.getByRole('button', { name: 'Invoke indexer' }).click();
  await page.getByRole('button', { name: 'Confirm invoke' }).click();
  await expect(page.getByRole('button', { name: 'Keep reviewing' })).toBeDisabled();
  release();
  await expect(page.getByRole('dialog')).toContainText('unknown');
  await page.getByRole('button', { name: 'Keep reviewing' }).click();
  expect(count).toBe(1);
  await page.getByRole('link', { name: 'Account', exact: true }).first().click();
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page.getByRole('region', { name: /receipt for/ })).toHaveCount(0);
});
test('cancellation unknown persists; accepted response leaves observed phase unchanged', async ({
  page,
}) => {
  await setup(page, 'workflow');
  await page.getByRole('tab', { name: 'Runs', exact: true }).click();
  await page.getByRole('link', { name: '#94', exact: true }).click();
  let calls = 0;
  await page.route(/\/api\/v1\/workflows\/412\/runs\/94\/cancel(?:\?.*)?$/, (route) =>
    ++calls === 1
      ? route.abort('connectionreset')
      : route.fulfill({
          json: {
            namespace: 'orbitjob',
            name: 'wf-94',
            occurrence_key: 'wf-occurrence',
            phase: 'Running',
          },
        }),
  );
  await page.getByRole('button', { name: 'Request cancel', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm cancel request' }).click();
  await page.getByRole('button', { name: 'Keep observing' }).click();
  await expect(
    page.getByText('Cancellation request outcome unknown.', { exact: false }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Back to Workflow runs', exact: true }).click();
  await page.getByRole('link', { name: '#94', exact: true }).click();
  await expect(
    page.getByText('Cancellation request outcome unknown.', { exact: false }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Review cancel request' }).click();
  await page.getByRole('button', { name: 'Confirm cancel request' }).click();
  await expect(page.getByText('Cancel request accepted.', { exact: false })).toBeVisible();
  await expect(page.locator('.run-meta')).toContainText('Running');
  await expect(page.locator('.run-meta')).not.toContainText('Canceled');
});

test('Workflow unknown trigger blocks the same source after active revision changes', async ({
  page,
}) => {
  await setup(page, 'workflow');
  let posts = 0;
  await page.route(/\/api\/v1\/workflows\/412\/runs(?:\?.*)?$/, (route) =>
    route.request().method() === 'POST'
      ? (posts++, route.abort('connectionreset'))
      : route.fallback(),
  );
  await page.getByRole('button', { name: 'Trigger billing-close' }).click();
  await page.getByRole('button', { name: 'Confirm trigger' }).click();
  await expect(page.getByRole('dialog')).toContainText('unknown');
  await page.getByRole('button', { name: 'Keep reviewing' }).click();
  await page.route(/\/api\/v1\/workflows(?:\?.*)?$/, (route) =>
    route.fulfill({ json: { items: [{ ...wf, id: 413 }] } }),
  );
  await page.route(/\/api\/v1\/workflows\/413(?:\?.*)?$/, (route) =>
    route.fulfill({ json: { ...wf, id: 413 } }),
  );
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'Workflows', exact: true })
    .click();
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expect(page.getByRole('link', { name: 'billing-close', exact: true })).toHaveAttribute(
    'href',
    '/console/workflows/413',
  );
  await page.getByRole('link', { name: 'billing-close', exact: true }).click();
  await page.getByText('Definition identity', { exact: true }).click();
  await expect(
    page.locator('.fact-pair').filter({ has: page.locator('dt', { hasText: /^Revision$/ }) }),
  ).toHaveText('Revision#413');
  await expect(page.getByRole('button', { name: 'Trigger billing-close' })).toBeDisabled();
  const activity = page.locator('details.operation-activity');
  await expect(activity).not.toHaveAttribute('open');
  await activity.locator('summary').first().click();
  const replay = page.waitForRequest(
    (r) => r.method() === 'POST' && new URL(r.url()).pathname.endsWith('/workflows/412/runs'),
  );
  await page.getByRole('button', { name: 'Retry same request' }).click();
  await replay;
  expect(posts).toBe(2);
});

for (const accepted of [false, true])
  test(`Workflow ${accepted ? 'accepted' : 'unknown'} cancellation survives revision change`, async ({
    page,
  }) => {
    await setup(page, 'workflow');
    await page.getByRole('tab', { name: 'Runs', exact: true }).click();
    await page.getByRole('link', { name: '#94', exact: true }).click();
    await page.route(/\/api\/v1\/workflows\/412\/runs\/94\/cancel(?:\?.*)?$/, (route) =>
      accepted
        ? route.fulfill({
            json: {
              name: 'wf-94',
              namespace: 'orbitjob',
              occurrence_key: 'wf-occurrence',
              phase: 'Running',
            },
          })
        : route.abort('connectionreset'),
    );
    await page.getByRole('button', { name: 'Request cancel', exact: true }).click();
    await page.getByRole('button', { name: 'Confirm cancel request' }).click();
    if (!accepted) {
      await expect(page.getByRole('dialog')).toContainText('unknown');
      await page.getByRole('button', { name: 'Keep observing' }).click();
    }
    await page.route(/\/api\/v1\/workflows(?:\?.*)?$/, (route) =>
      route.fulfill({ json: { items: [{ ...wf, id: 413 }] } }),
    );
    await page.route(/\/api\/v1\/workflows\/413(?:\?.*)?$/, (route) =>
      route.fulfill({ json: { ...wf, id: 413 } }),
    );
    await page.route(/\/api\/v1\/workflows\/413\/runs(?:\?.*)?$/, (route) =>
      route.fulfill({ json: { items: [run] } }),
    );
    await page.route(/\/api\/v1\/workflows\/413\/runs\/94(?:\?.*)?$/, (route) =>
      route.fulfill({ json: run }),
    );
    await page
      .getByRole('navigation', { name: 'Main navigation' })
      .getByRole('link', { name: 'Workflows', exact: true })
      .click();
    await page.getByRole('button', { name: 'Refresh', exact: true }).click();
    await expect(page.getByRole('link', { name: 'billing-close', exact: true })).toHaveAttribute(
      'href',
      '/console/workflows/413',
    );
    await page.getByRole('link', { name: 'billing-close', exact: true }).click();
    await page.getByRole('tab', { name: 'Runs', exact: true }).click();
    await page.getByRole('link', { name: '#94', exact: true }).click();
    await expect(
      page.getByText(
        accepted ? 'Cancel request accepted.' : 'Cancellation request outcome unknown.',
        { exact: false },
      ),
    ).toBeVisible();
    if (accepted)
      await expect(page.getByRole('button', { name: 'Cancel requested' })).toBeDisabled();
    else await expect(page.getByRole('button', { name: 'Review cancel request' })).toBeEnabled();
  });

test('a directly opened CancelUnknown Workflow run supports observation without another stop request', async ({
  page,
}) => {
  await setup(page, 'workflow');
  await page.route(/\/api\/v1\/workflows\/412\/runs\/94(?:\?.*)?$/, (route) =>
    route.fulfill({ json: { ...run, phase: 'CancelUnknown' } }),
  );
  await page.getByRole('tab', { name: 'Runs', exact: true }).click();
  await page.getByRole('link', { name: '#94', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Request cancel', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Refresh', exact: true })).toBeEnabled();
  await expect(page.getByText('A stop has not been confirmed.', { exact: false })).toBeVisible();
});
