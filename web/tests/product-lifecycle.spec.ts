import { isDeepStrictEqual } from 'node:util';
import { ulid } from 'ulid';
import { signIn } from './support';
import { expect, fixtureAccount, fixtureIdentity, test } from './support';
import { demoClient } from '../src/api/demo';
import type { Page } from '@playwright/test';
test.use({ baseURL: process.env.ORBITJOB_BROWSER_INSTALLED_URL || 'http://127.0.0.1:4174' });
async function connect(page: import('@playwright/test').Page, path: string) {
  await page.goto(path);
  await signIn(page, 'otj_product_lifecycle_fixture');
}

test.describe('scheduled Job handoff from a different time zone', () => {
  test.use({
    timezoneId: 'America/Los_Angeles',
    locale: 'en-US',
    viewport: { width: 1440, height: 900 },
  });

  test('an operator checks an empty history and compares a later recorded occurrence', async ({
    page,
  }, testInfo) => {
    await page.clock.setFixedTime(new Date('2026-11-27T01:45:00Z'));
    const demo = demoClient();
    const job = {
      ...(await demo.job('17')),
      name: 'daily-delivery-audit',
      namespace: 'batch-processing',
      source_kind: 'ScheduledJob',
      schedule: '30 1 * * *',
      schedule_summary: '30 1 * * *',
      misfire_policy: 'Skip',
      concurrency_policy: 'Allow',
      timeout_seconds: 90,
      retry_max_attempts: 1,
      job_template: {
        image: 'registry.example.invalid/batch/delivery-audit:stable',
        command: ['delivery-audit'],
        args: ['--date=scheduled'],
        backoff_limit: 0,
      },
      suspend: false,
    };
    const run = {
      ...(await demo.run('1042')),
      id: 77,
      source_uid: job.source_uid,
      revision_id: job.id,
      trigger: 'Schedule',
      phase: 'Failed',
      scheduled_for: '2026-11-27T01:30:00Z',
      created_at: '2026-11-27T01:30:41Z',
    };
    const olderRun = {
      ...run,
      id: 76,
      scheduled_for: undefined,
      created_at: '2026-11-26T01:30:05Z',
    };
    demo.dispose();
    let signedIn = false;
    let recorded = false;
    const sourceReads: string[] = [];
    const writes: string[] = [];
    await page.route('**/openapi.json', (route) =>
      route.fulfill({
        json: {
          paths: {
            '/api/v1/instances': {
              get: {
                parameters: [
                  { name: 'source_uid', in: 'query' },
                  { name: 'occurrence_key', in: 'query' },
                ],
              },
            },
          },
        },
      }),
    );
    await page.route('**/api/v1/**', (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/v1/auth/login') signedIn = true;
      if (url.pathname === '/api/v1/auth/login' || url.pathname === '/api/v1/auth/session')
        return route.fulfill({
          json: signedIn
            ? {
                ...fixtureAccount,
                user: { ...fixtureAccount.user, installation_admin: false },
                workspaces: [
                  {
                    ...fixtureAccount.workspaces[0],
                    name: 'Batch Operations',
                    slug: 'batch-operations',
                    role: 'operator',
                  },
                ],
              }
            : { authenticated: false, initialized: true, workspaces: [] },
        });
      if (url.pathname === '/api/v1/identity')
        return route.fulfill({
          json: {
            ...fixtureIdentity,
            installation_admin: false,
            membership_role: 'operator',
            tenant_name: 'Batch Operations',
            tenant_slug: 'batch-operations',
            workload_namespaces: [job.namespace],
          },
        });
      if (route.request().method() !== 'GET') writes.push(url.pathname);
      if (url.pathname === '/api/v1/jobs') return route.fulfill({ json: { items: [job] } });
      if (url.pathname === `/api/v1/jobs/${job.id}`)
        return route.fulfill({
          json: {
            ...job,
            ...(url.searchParams.get('schedule_preview') === 'true' && {
              schedule_preview: {
                time_zone: 'UTC',
                calculated_at: '2026-11-27T01:45:00Z',
                upcoming: ['2026-11-28T01:30:00Z'],
              },
            }),
          },
        });
      if (url.pathname.endsWith('/execution-controls'))
        return route.fulfill({
          json: {
            source_mode: 'kubernetes',
            source_uid: job.source_uid,
            version: 1,
            can_manage: false,
            schedule_paused: false,
            execution_paused: false,
            tombstoned: false,
          },
        });
      if (url.pathname === '/api/v1/instances') {
        const source = url.searchParams.get('source_uid');
        if (source) sourceReads.push(source);
        return route.fulfill({
          json: { items: source === job.source_uid && recorded ? [run, olderRun] : [] },
        });
      }
      if (url.pathname === '/api/v1/instances/77') return route.fulfill({ json: run });
      return route.fulfill({ json: { items: [] } });
    });

    await connect(page, '/console/');
    await page.getByRole('link', { name: 'Jobs', exact: true }).click();
    await page.getByRole('link', { name: job.name, exact: true }).click();
    await expect(page.getByRole('heading', { name: 'No runs to show' })).toBeVisible();
    await expect(
      page.getByText(/check for accepted work before starting a manual run/),
    ).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath('empty-history.png'),
      animations: 'disabled',
    });
    await page.getByRole('link', { name: 'Definition', exact: true }).click();
    await expect(page.getByText(/Schedule uses UTC\./)).toBeVisible();
    await expect(page.locator('time[datetime="2026-11-28T01:30:00Z"]')).toContainText('UTC');
    await expect(page.getByText('Skip missed starts', { exact: true })).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath('schedule-definition.png'),
      animations: 'disabled',
    });

    await page.getByRole('tab', { name: /Runs/ }).click();
    recorded = true;
    await page.getByRole('button', { name: 'Refresh runs', exact: true }).click();
    const newest = page
      .getByRole('row')
      .filter({ has: page.getByRole('link', { name: 'View run 77', exact: true }) });
    await expect(newest).toContainText('Failed');
    await expect(newest).toContainText('Scheduled for Nov 27, 01:30:00 UTC');
    await expect(newest).toContainText('Nov 27, 01:30:41 UTC');
    const older = page
      .getByRole('row')
      .filter({ has: page.getByRole('link', { name: 'View run 76', exact: true }) });
    await expect(older).not.toContainText('Scheduled for');
    await expect(older).toContainText('Nov 26, 01:30:05 UTC');
    await page.screenshot({
      path: testInfo.outputPath('recorded-occurrence.png'),
      animations: 'disabled',
    });
    await newest.getByRole('link').click();
    await expect(page.getByRole('heading', { name: 'Run #77', exact: true })).toBeVisible();
    await expect(
      page.getByText(/Scheduled for Nov 27, 01:30:00 UTC.*Created Nov 27, 01:30:41 UTC/),
    ).toBeVisible();
    expect(sourceReads).toEqual([job.source_uid, job.source_uid]);
    expect(writes).toEqual([]);
  });
});

test('returning from accepted work shows the schedule restored by another operator', async ({
  page,
  browser,
  baseURL,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const demo = demoClient();
  const job = {
    ...(await demo.job('17')),
    name: 'nightly-report-delivery',
    namespace: 'reporting',
    source_kind: 'ScheduledJob',
    schedule: '0 1 * * *',
    schedule_summary: '0 1 * * *',
    suspend: false,
  };
  const accepted = {
    ...(await demo.run('1042')),
    id: 14,
    source_uid: job.source_uid,
    source_name: job.name,
    source_namespace: job.namespace,
    revision_id: job.id,
    phase: 'Pending',
    trigger: 'Schedule',
    scheduled_for: '2026-11-27T01:00:00Z',
    created_at: '2026-11-27T01:00:10Z',
    attempt: 0,
    attempts: [],
  };
  demo.dispose();
  let controls = {
    source_mode: 'kubernetes',
    source_uid: job.source_uid,
    version: 0,
    can_manage: true,
    schedule_paused: false,
    execution_paused: false,
    tombstoned: false,
  };
  const path = `/api/v1/jobs/${job.id}/execution-controls`;
  const writes: Array<{
    actor: string;
    version: number;
    schedule_paused: boolean;
    execution_paused: boolean;
  }> = [];
  async function connectOperator(tab: Page, operatorId: string) {
    let authenticated = false;
    await tab.route('**/openapi.json', (route) =>
      route.fulfill({
        json: {
          paths: {
            '/api/v1/instances': {
              get: {
                parameters: [
                  { name: 'source_uid', in: 'query' },
                  { name: 'occurrence_key', in: 'query' },
                ],
              },
            },
          },
        },
      }),
    );
    await tab.route('**/api/v1/**', (route) => {
      const request = route.request();
      const u = new URL(request.url());
      const operator = { ...fixtureAccount.user, id: operatorId, installation_admin: false };
      if (u.pathname === '/api/v1/auth/login') authenticated = true;
      if (u.pathname === '/api/v1/auth/session' || u.pathname === '/api/v1/auth/login')
        return route.fulfill({
          json: authenticated
            ? {
                ...fixtureAccount,
                user: operator,
                workspaces: [
                  { ...fixtureAccount.workspaces[0], name: 'Batch Operations', role: 'operator' },
                ],
              }
            : { authenticated: false, initialized: true, workspaces: [] },
        });
      if (u.pathname === '/api/v1/identity')
        return route.fulfill({
          json: {
            ...fixtureIdentity,
            user_id: operatorId,
            installation_admin: false,
            membership_role: 'operator',
            tenant_name: 'Batch Operations',
            workload_namespaces: [job.namespace],
          },
        });
      if (u.pathname === path) {
        if (request.method() === 'PATCH') {
          const { version, schedule_paused, execution_paused } = request.postDataJSON();
          writes.push({ actor: operatorId, version, schedule_paused, execution_paused });
          if (version !== controls.version)
            return route.fulfill({
              status: 409,
              json: { error: { code: 'CONFLICT', message: 'Execution control version changed' } },
            });
          controls = { ...controls, version: version + 1, schedule_paused, execution_paused };
        }
        return route.fulfill({ json: controls });
      }
      if (u.pathname === '/api/v1/jobs') return route.fulfill({ json: { items: [job] } });
      if (u.pathname === `/api/v1/jobs/${job.id}`) return route.fulfill({ json: job });
      if (u.pathname === '/api/v1/instances') return route.fulfill({ json: { items: [accepted] } });
      if (u.pathname === '/api/v1/instances/14') return route.fulfill({ json: accepted });
      if (u.pathname.endsWith('/logs/archive'))
        return route.fulfill({
          json: {
            state: 'collecting',
            reason: '',
            outcome: 'Pending',
            records: [],
            gaps: [],
            next: 0,
            has_more: false,
            output_bytes: 0,
            retained_bytes: 0,
            limit_bytes: 1024,
          },
        });
      return route.fulfill({ json: { items: [] } });
    });
    await connect(tab, '/console/jobs');
    await tab.getByRole('link', { name: job.name, exact: true }).click();
    const panel = tab.getByRole('region', { name: 'Execution controls', exact: true });
    return { panel, paused: panel.getByRole('switch', { name: 'Pause schedule', exact: true }) };
  }

  const secondContext = await browser.newContext({ baseURL });
  try {
    const second = await secondContext.newPage();
    const originalId = ulid();
    const secondId = ulid();
    const original = await connectOperator(page, originalId);
    await original.paused.click();
    await expect(original.panel.getByRole('status')).toContainText(
      'Unsaved changes. Schedule pause was last confirmed off. Select Save controls to apply.',
    );
    expect(writes).toHaveLength(0);
    await original.panel.getByRole('button', { name: 'Save controls' }).click();
    await expect(original.panel.getByText('Controls saved', { exact: true })).toBeVisible();
    await expect(original.panel.getByRole('switch', { name: 'Pause tasks' })).not.toBeChecked();
    await page.getByRole('link', { name: 'View run 14', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Run #14', exact: true })).toBeVisible();
    await expect(page.locator('.run-meta').getByText('Pending', { exact: true })).toBeVisible();

    const other = await connectOperator(second, secondId);
    await expect(other.paused).toBeChecked();
    await other.paused.click();
    await expect(other.panel.getByRole('status')).toContainText(
      'Schedule pause was last confirmed on.',
    );
    expect(writes).toHaveLength(1);
    await other.panel.getByRole('button', { name: 'Save controls' }).click();
    await expect(other.panel.getByText('Controls saved', { exact: true })).toBeVisible();

    const observed = page.waitForResponse(
      (response) =>
        response.ok() &&
        new URL(response.url()).pathname === path &&
        response.request().method() === 'GET',
      { timeout: 8000 },
    );
    await page.getByRole('link', { name: 'Back to Job', exact: true }).click();
    expect(await (await observed).json()).toMatchObject({ version: 2, schedule_paused: false });
    await expect(original.paused).toBeVisible();
    await expect(original.paused).not.toBeChecked();
    await expect(original.panel.getByRole('button', { name: 'Save controls' })).toBeDisabled();
    await expect(page.getByRole('link', { name: 'View run 14', exact: true })).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath('restored-schedule.png'),
      animations: 'disabled',
    });
    expect(writes).toEqual([
      { actor: originalId, version: 0, schedule_paused: true, execution_paused: false },
      { actor: secondId, version: 1, schedule_paused: false, execution_paused: false },
    ]);
  } finally {
    await secondContext.close();
  }
});

test('a lost Function update reconciles normalized labels and permits a second pause edit', async ({
  page,
}) => {
  const fixture = demoClient();
  let current = {
    ...(await fixture.functionDefinition('27')),
    version: 1,
    active_revision_version: 1,
  };
  fixture.dispose();
  let writes = 0;
  await page.route('**/api/v1/**', async (route) => {
    if (new URL(route.request().url()).pathname.startsWith('/api/v1/auth/'))
      return route.fallback();
    const url = new URL(route.request().url());
    if (url.pathname === '/api/v1/identity') return route.fallback();
    if (url.pathname === '/api/v1/functions/27') {
      if (route.request().method() === 'PUT') {
        const { expected_version, ...input } = route.request().postDataJSON();
        expect(expected_version).toBe(current.version);
        writes++;
        current = {
          ...current,
          ...input,
          name: input.name.trim(),
          image: input.image.trim(),
          labels: { a: 1, z: 2 },
          version: current.version + 1,
          active_revision_version: current.version + 1,
          ready: input.status === 'active',
        };
        if (writes === 1)
          return route.fulfill({
            status: 503,
            json: { error: { code: 'INTERNAL', message: 'Save response unavailable' } },
          });
      }
      return route.fulfill({ json: current });
    }
    return route.fulfill({ json: { items: [] } });
  });
  await connect(page, '/console/functions/27/edit');
  await page.getByLabel('Function name').fill('  normalized-report  ');
  await page.getByText('Advanced settings', { exact: true }).click();
  await page.getByLabel('Labels JSON').fill('{"z":2,"a":1}');
  await page.getByRole('button', { name: 'Review function' }).click();
  await page.getByRole('button', { name: 'Confirm save' }).click();
  await expect(page.getByRole('heading', { name: 'Save outcome unknown' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Save outcome unknown' })).toBeVisible();
  await page.getByRole('button', { name: 'Check stored definition' }).click();
  await expect(page.getByRole('heading', { name: 'Saved version is ready' })).toBeVisible();
  await expect(page.getByText(/stored version matches the submitted configuration/i)).toBeVisible();
  expect(writes).toBe(1);
  await page.getByRole('button', { name: 'Continue editing current version' }).click();
  await page.getByRole('combobox', { name: 'Invocation state' }).click();
  await page.getByRole('option', { name: 'Paused', exact: true }).click();
  await page.getByRole('button', { name: 'Review function' }).click();
  await page.getByRole('button', { name: 'Confirm save' }).click();
  await expect(page.getByRole('heading', { name: 'Saved and paused' })).toBeVisible();
  expect(current.version).toBe(3);
  expect(writes).toBe(2);
});

test('a Function create accepted before a browser reload retries the same key and configuration', async ({
  page,
}) => {
  const fixture = demoClient();
  const template = await fixture.functionDefinition('27');
  fixture.dispose();
  const requests: { key: string; payload: unknown }[] = [];
  let saved: typeof template | undefined;
  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.startsWith('/api/v1/auth/') || path === '/api/v1/identity') return route.fallback();
    if (path === '/api/v1/functions' && route.request().method() === 'POST') {
      const key = route.request().headers()['x-orbitjob-idempotency-key'];
      const payload = route.request().postDataJSON();
      requests.push({ key, payload });
      if (!saved) {
        saved = { ...template, ...payload, ready: true, version: 1, active_revision_version: 1 };
        return route.abort('connectionreset');
      }
      if (key !== requests[0].key || !isDeepStrictEqual(payload, requests[0].payload))
        return route.fulfill({
          status: 409,
          json: { error: { code: 'CONFLICT', message: 'Request did not match the original.' } },
        });
      return route.fulfill({ json: saved });
    }
    if (path === '/api/v1/functions/27' && saved) return route.fulfill({ json: saved });
    return route.fulfill({ json: { items: [] } });
  });
  await connect(page, '/console/functions/new');
  await page.getByLabel('Function name').fill('retained-function');
  await page.getByLabel('Container image', { exact: true }).fill('busybox:1.37.0');
  await page.getByRole('button', { name: 'Review function' }).click();
  await page.getByRole('button', { name: 'Confirm save' }).click();
  await expect(page.getByRole('heading', { name: 'Save outcome unknown' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Save outcome unknown' })).toBeVisible();
  expect(requests).toHaveLength(1);
  await page.getByRole('button', { name: 'Retry the same creation request' }).click();
  await expect(page.getByRole('heading', { name: 'Saved version is ready' })).toBeVisible();
  expect(requests).toEqual([requests[0], requests[0]]);
  expect(requests[0].key).toBeTruthy();
});

test('Job and Function form drafts recover on reload and are cleared on sign-out', async ({
  page,
}) => {
  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.startsWith('/api/v1/auth/')) return route.fallback();
    if (path === '/api/v1/identity')
      return route.fulfill({ json: { ...fixtureIdentity, workload_namespaces: ['orbitjob'] } });
    expect(route.request().method()).toBe('GET');
    return route.fulfill({ json: { items: [] } });
  });
  await connect(page, '/console/manifests/job');
  await page.getByLabel('Name', { exact: true }).fill('retained-job');
  await page.getByRole('combobox', { name: 'Execution method' }).selectOption('executable');
  await page.getByLabel('Command', { exact: true }).fill('echo "unfinished');
  await page.reload();
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('retained-job');
  await expect(page.getByLabel('Command', { exact: true })).toHaveValue('echo "unfinished');
  await expect(page.getByRole('alert', { name: 'Command needs attention' })).toBeVisible();
  await page.getByLabel('Command', { exact: true }).fill('printf hello');
  await page.getByRole('tab', { name: 'Advanced YAML', exact: true }).click();
  const yaml = page.getByLabel('Generated YAML', { exact: true });
  const unimported = (await yaml.inputValue()) + '\n# Work in progress\n';
  await yaml.fill(unimported);
  await page.reload();
  await expect(yaml).toHaveValue(unimported);
  await expect(page.getByText('YAML changes need importing', { exact: true })).toBeVisible();

  await page.goto('/console/functions/new');
  await page.getByLabel('Function name').fill('unfinished-function');
  await page.getByText('Advanced settings', { exact: true }).click();
  await page.getByLabel('Labels JSON').fill('{"draft":');
  await page.reload();
  await expect(page.getByLabel('Function name')).toHaveValue('unfinished-function');
  await page.getByText('Advanced settings', { exact: true }).click();
  await expect(page.getByLabel('Labels JSON')).toHaveValue('{"draft":');
  await page.getByRole('link', { name: 'Account', exact: true }).click();
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page
    .getByRole('alertdialog', { name: 'Sign out and discard local drafts?' })
    .getByRole('button', { name: 'Discard drafts and sign out', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Sign in to OrbitJob', exact: true }),
  ).toBeVisible();
  await signIn(page);
  await page.goto('/console/functions/new');
  await expect(page.getByLabel('Function name')).toHaveValue('');
  await page.goto('/console/manifests/job');
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('');
});

test('opening another Job keeps a retained draft read-only until its target is reopened', async ({
  page,
}) => {
  const fixture = demoClient();
  const original = await fixture.definition('jobs', 'finance-prod', 'billing-reconciliation');
  fixture.dispose();
  const writes: string[] = [];
  await page.route('**/api/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.startsWith('/api/v1/auth/') || path === '/api/v1/identity') return route.fallback();
    if (route.request().method() !== 'GET') writes.push(path);
    if (path === '/api/v1/definitions/jobs/finance-prod/billing-reconciliation')
      return route.fulfill({ json: original });
    return route.fulfill({ json: { items: [] } });
  });
  await connect(
    page,
    '/console/definitions/jobs?namespace=finance-prod&name=billing-reconciliation',
  );
  await page.getByLabel('Timeout in seconds', { exact: true }).fill('777');
  await page.goto('/console/definitions/jobs?namespace=finance-prod&name=different-live-job');
  await expect(
    page.getByRole('region', { name: 'Another definition draft is open' }),
  ).toContainText('different-live-job');
  await expect(
    page.getByRole('button', { name: 'Check against cluster', exact: true }),
  ).toBeDisabled();
  await expect(page.getByLabel('Timeout in seconds', { exact: true })).toBeDisabled();
  await page.getByRole('link', { name: 'Review retained draft', exact: true }).click();
  await expect(page.getByLabel('Definition name', { exact: true })).toHaveValue(
    'billing-reconciliation',
  );
  await expect(page.getByLabel('Timeout in seconds', { exact: true })).toBeEnabled();
  await expect(page.getByLabel('Timeout in seconds', { exact: true })).toHaveValue('777');
  expect(writes).toEqual([]);
});

test('a Function draft stays in its workspace and cannot cross a changed account session', async ({
  page,
}) => {
  const original = ulid();
  const other = ulid();
  const account = {
    ...fixtureAccount,
    user: { ...fixtureAccount.user, id: ulid() },
    workspaces: [
      { id: original, name: 'Authoring A', slug: 'authoring-a', role: 'admin' },
      { id: other, name: 'Authoring B', slug: 'authoring-b', role: 'admin' },
    ],
  };
  await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: account }));
  await page.route('**/api/v1/identity*', (route) => {
    const tenant = new URL(route.request().url()).searchParams.get('tenant_id') || original;
    return route.fulfill({
      json: {
        ...fixtureIdentity,
        user_id: account.user.id,
        tenant_id: tenant,
        target_tenant_id: tenant,
      },
    });
  });
  await page.goto('/console/functions/new');
  await page.getByLabel('Function name').fill('only-workspace-a');
  await page.getByRole('link', { name: 'Account', exact: true }).click();
  await page.getByLabel('Workspace', { exact: true }).selectOption(other);
  await page.getByRole('button', { name: 'Open workspace', exact: true }).click();
  await expect(page).toHaveURL(/\/console\/overview$/);
  await page.goto('/console/functions/new');
  await expect(page.getByLabel('Function name')).toHaveValue('');
  await page.getByRole('link', { name: 'Account', exact: true }).click();
  await page.getByLabel('Workspace', { exact: true }).selectOption(original);
  await page.getByRole('button', { name: 'Open workspace', exact: true }).click();
  await expect(page).toHaveURL(/\/console\/overview$/);
  await page.goto('/console/functions/new');
  await expect(page.getByLabel('Function name')).toHaveValue('only-workspace-a');

  account.user.id = ulid();
  account.expires_at = '2099-01-01T00:01:00Z';
  await page.reload();
  await expect(page.getByLabel('Function name')).toHaveValue('');
  const storage = await page.evaluate(() => JSON.stringify({ ...sessionStorage }));
  expect(storage).not.toContain('only-workspace-a');
  expect(storage).not.toContain(fixtureAccount.csrf_token);
});

test('Workflow preview uses the selected timezone and pausing its schedule still permits manual start', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-10-24T12:00:00Z') });
  const fixture = demoClient();
  const workflow = {
    ...(await fixture.workflow('412')),
    suspend: true,
    time_zone: 'Asia/Shanghai',
    concurrency_policy: 'Forbid',
  };
  fixture.dispose();
  let preview: unknown;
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
  await page.route('**/api/v1/**', async (route) => {
    if (new URL(route.request().url()).pathname.startsWith('/api/v1/auth/'))
      return route.fallback();
    const url = new URL(route.request().url());
    if (url.pathname === '/api/v1/identity') return route.fallback();
    if (url.pathname === '/api/v1/workflows/schedule-preview') {
      preview = route.request().postDataJSON();
      return route.fulfill({
        json: { time_zone: 'Asia/Shanghai', upcoming: ['2026-10-25T00:00:00Z'] },
      });
    }
    if (url.pathname === '/api/v1/workflows/412') return route.fulfill({ json: workflow });
    if (url.pathname.endsWith('/runs') && route.request().method() === 'POST')
      return route.fulfill({
        json: {
          namespace: workflow.namespace,
          name: 'workflow-rejected',
          occurrence_key: 'manual-forbid',
          trigger: 'Manual',
          phase: 'Rejected',
          created: true,
        },
      });
    if (url.pathname.endsWith('/runs'))
      return route.fulfill({
        json: {
          items: [
            {
              id: 900,
              workflow_source_uid: workflow.source_uid,
              revision_id: 412,
              occurrence_key: 'manual-forbid',
              trigger: 'Manual',
              actor: 'fixture',
              phase: 'Rejected',
              reason: 'concurrency_forbid',
              created_at: '2026-10-24T00:00:00Z',
              updated_at: '2026-10-24T00:00:00Z',
            },
          ],
        },
      });
    return route.fulfill({ json: { items: [] } });
  });
  await connect(page, '/console/manifests/workflow');
  await page.getByText('Run policies', { exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Concurrency policy' })).toHaveText(
    'Prevent overlapping runs',
  );
  await page.getByRole('combobox', { name: 'Trigger mode' }).click();
  await page.getByRole('option', { name: 'Scheduled and manual' }).click();
  await page.getByRole('textbox', { name: 'Configured schedule', exact: true }).fill('0 8 * * *');
  await page.getByRole('textbox', { name: 'Time zone', exact: true }).fill('Asia/Shanghai');
  await page.getByRole('button', { name: 'Preview schedule times' }).click();
  await expect(page.getByText('Times shown in Asia/Shanghai', { exact: false })).toBeVisible();
  expect(preview).toEqual({ schedule: '0 8 * * *', time_zone: 'Asia/Shanghai', count: 5 });
  await connect(page, '/console/workflows/412');
  await expect(page.getByText('Automatic starts paused', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: `Trigger ${workflow.name}` }).click();
  await page.getByRole('button', { name: 'Confirm trigger', exact: true }).click();
  await expect(page.getByText('No steps were started.', { exact: false })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open this execution' })).toHaveAttribute(
    'href',
    '/console/workflows/412/runs/900',
  );
});
