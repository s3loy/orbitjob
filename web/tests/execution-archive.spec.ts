import { expect, fixtureAccount, fixtureIdentity, signIn, test } from './support';
import { demoClient } from '../src/api/demo';
import { readFile } from 'node:fs/promises';

test.use({ baseURL: process.env.ORBITJOB_BROWSER_INSTALLED_URL || 'http://127.0.0.1:4174' });

test('a failed Run leads to a new trigger that names and submits only its reviewed Job revision', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const demo = demoClient();
  const job = {
    ...(await demo.job('17')),
    id: 1332,
    tenant_id: fixtureIdentity.tenant_id,
    name: 'shift-delivery-audit-1127',
    namespace: 'lan-batch',
    source_kind: 'ScheduledJob',
    source_uid: 'delivery-audit-immutable-uid',
    generation: 2,
    job_template: {
      image: 'registry.example.invalid/batch/delivery-audit:stable',
      command: ['delivery-audit'],
      args: ['--manifest=v2'],
      backoff_limit: 0,
    },
  };
  const failed = {
    ...(await demo.run('1042')),
    id: 15,
    tenant_id: fixtureIdentity.tenant_id,
    source_uid: job.source_uid,
    source_name: job.name,
    source_namespace: job.namespace,
    revision_id: 1331,
    trigger: 'Manual',
    phase: 'Failed',
  };
  demo.dispose();
  let active = job;
  let signedIn = false;
  const posts: Array<{ revision: number; active: boolean }> = [];
  await page.route('**/openapi.json', (route) =>
    route.fulfill({
      json: {
        paths: {
          '/api/v1/jobs': { get: { parameters: [{ name: 'source_uid', in: 'query' }] } },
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
    const u = new URL(route.request().url());
    if (u.pathname === '/api/v1/auth/login') signedIn = true;
    if (u.pathname === '/api/v1/auth/login' || u.pathname === '/api/v1/auth/session')
      return route.fulfill({
        json: signedIn
          ? {
              ...fixtureAccount,
              user: { ...fixtureAccount.user, installation_admin: false },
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
          installation_admin: false,
          membership_role: 'operator',
          tenant_name: 'Batch Operations',
          workload_namespaces: [job.namespace],
        },
      });
    if (u.pathname === '/api/v1/jobs') return route.fulfill({ json: { items: [active] } });
    if (u.pathname === '/api/v1/instances')
      return route.fulfill({
        json: {
          items: u.searchParams.has('occurrence_key') ? [] : [failed],
        },
      });
    if (u.pathname === '/api/v1/instances/15') return route.fulfill({ json: failed });
    if (u.pathname.endsWith('/logs/archive'))
      return route.fulfill({
        status: 403,
        json: {
          error: { code: 'FORBIDDEN', message: 'Archive permission required.' },
        },
      });
    if (u.pathname.endsWith('/execution-controls'))
      return route.fulfill({
        json: {
          source_mode: 'kubernetes',
          source_uid: job.source_uid,
          version: 0,
          can_manage: false,
          schedule_paused: false,
          execution_paused: false,
          tombstoned: false,
        },
      });
    const target = /^\/api\/v1\/jobs\/(\d+)(\/trigger)?$/.exec(u.pathname);
    if (target) {
      const revision = Number(target[1]);
      const current = revision === active.id;
      if (target[2]) posts.push({ revision, active: current });
      if (!current)
        return route.fulfill({
          status: 404,
          json: {
            error: { code: 'NOT_FOUND', message: 'The requested Job revision is unavailable.' },
          },
        });
      if (!target[2]) return route.fulfill({ json: active });
      return route.fulfill({
        status: 201,
        json: {
          namespace: job.namespace,
          name: 'delivery-check-manual',
          occurrence_key: 'new-delivery-run',
          trigger: 'Manual',
          phase: '',
          created: true,
        },
      });
    }
    return route.fulfill({ json: { items: [] } });
  });

  const trigger = page.getByRole('button', { name: `Trigger ${job.name}`, exact: true });
  const dialog = page.getByRole('dialog');
  const backToRun = page.getByRole('link', { name: 'Back to Run', exact: true });
  await page.goto('/console/jobs');
  await signIn(page);
  await trigger.click();
  await expect(dialog).toContainText('using Job revision #1332');
  await expect(dialog).not.toContainText('Run #15');
  await dialog.getByRole('button', { name: 'Keep reviewing', exact: true }).click();
  await page.getByRole('link', { name: 'Runs', exact: true }).click();
  await page.getByRole('link', { name: 'View run 15', exact: true }).click();
  await expect(page.getByText('Run revision #1331', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Open current job', exact: true }).click();
  await expect(page.getByText('["--manifest=v2"]', { exact: true })).toBeVisible();
  await trigger.click();
  await expect(dialog).toContainText('using Job revision #1332');
  await expect(dialog).toContainText('Run #15 used Job revision #1331');
  await page.screenshot({
    path: testInfo.outputPath('bound-confirmation.png'),
    animations: 'disabled',
  });

  active = {
    ...job,
    id: 1333,
    generation: 3,
    job_template: { ...job.job_template, args: ['--manifest=v3'] },
  };
  await dialog.getByRole('button', { name: 'Confirm trigger', exact: true }).click();
  await expect(dialog).toContainText('The requested Job revision is unavailable.');
  expect(posts).toEqual([{ revision: 1332, active: false }]);
  await dialog.getByRole('button', { name: 'Keep reviewing', exact: true }).click();
  await backToRun.click();
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  const current = page.getByRole('link', { name: 'Open current job', exact: true });
  await expect(current).toHaveAttribute('href', '/console/jobs/1333?tab=definition');
  await current.click();
  await expect(page.getByText('["--manifest=v3"]', { exact: true })).toBeVisible();
  await trigger.click();
  await expect(dialog).toContainText('using Job revision #1333');
  await expect(dialog).toContainText('Run #15 used Job revision #1331');
  await dialog.getByRole('button', { name: 'Confirm trigger', exact: true }).click();
  await expect(page.getByText(`Trigger accepted for ${job.name}`, { exact: true })).toBeVisible();
  expect(posts).toEqual([
    { revision: 1332, active: false },
    { revision: 1333, active: true },
  ]);
});

test('the run archive separates execution-stage platform events from command output', async ({
  page,
  context,
}, testInfo) => {
  const demo = demoClient();
  const run = { ...(await demo.run('1042')), id: 77, phase: 'ExecutionUnknown' };
  demo.dispose();
  const ledger = 'Execution admitted in ledger; observed phase: Running';
  const stdout = 'Read input manifest';
  const stderr = 'One input shard is missing';
  const record = (sequence: number, kind: string, text: string) => ({
    id: `line-${sequence}`,
    sequence,
    time: '2026-11-26T20:56:59.074868331Z',
    observed_at: '2026-11-26T20:56:59.074868331Z',
    kind,
    stage: 'running',
    attempt: 1,
    pod_uid: '',
    container: '',
    restart: 0,
    text,
  });
  let includeCommandOutput = false;
  let releaseSearch: () => void = () => {};
  const allowSearch = new Promise<void>((resolve) => {
    releaseSearch = resolve;
  });
  const lineReads: URLSearchParams[] = [];
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.route('**/api/v1/**', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/v1/auth/') || url.pathname === '/api/v1/identity')
      return route.fallback();
    if (url.pathname === '/api/v1/instances/77') return route.fulfill({ json: run });
    if (url.pathname === '/api/v1/instances/77/logs/archive') {
      const rows = [record(3, 'event', ledger)];
      if (includeCommandOutput) rows.push(record(4, 'stdout', stdout), record(5, 'stderr', stderr));
      const after = Number(url.searchParams.get('after') || 0);
      const limit = Number(url.searchParams.get('limit') || 500);
      const search = url.searchParams.get('search');
      if (search) await allowSearch;
      if (limit === 1) lineReads.push(url.searchParams);
      return route.fulfill({
        json: {
          state: 'collecting',
          reason: '',
          outcome: run.phase,
          records: rows
            .filter((row) => row.sequence > after && (!search || row.text.includes(search)))
            .slice(0, limit),
          gaps: [],
          next: rows.at(-1)?.sequence,
          has_more: false,
          output_bytes: 0,
          retained_bytes: 120,
          limit_bytes: 1024,
        },
      });
    }
    return route.fulfill({ json: { items: [] } });
  });

  await page.goto('/console/runs/77');
  await signIn(page);
  const logs = page.getByRole('region', { name: 'Execution logs', exact: true });
  const stages = logs.getByRole('navigation', { name: 'Execution log stages', exact: true });
  const copyFiltered = logs.getByRole('button', { name: 'Copy filtered output', exact: true });
  await expect(logs.getByText(ledger, { exact: true })).toBeVisible();
  await stages.getByRole('button', { name: /Command output/ }).click();
  await expect(stages.getByRole('button', { name: 'Command output 0', exact: true })).toBeVisible();
  await expect(logs.getByText(ledger, { exact: true })).toHaveCount(0);
  await expect(copyFiltered).toBeDisabled();
  await logs.screenshot({
    path: testInfo.outputPath('command-output.png'),
    animations: 'disabled',
  });
  await stages.getByRole('button', { name: 'Platform events 1', exact: true }).click();
  await expect(logs.getByText(ledger, { exact: true })).toBeVisible();
  await logs.screenshot({
    path: testInfo.outputPath('platform-events.png'),
    animations: 'disabled',
  });

  includeCommandOutput = true;
  await logs.getByRole('button', { name: 'Refresh output', exact: true }).click();
  await expect(stages.getByRole('button', { name: 'Command output 2', exact: true })).toBeVisible();
  async function download(name: string) {
    const response = page.waitForEvent('download');
    await logs.getByRole('button', { name, exact: true }).click();
    return readFile((await (await response).path())!, 'utf8');
  }
  const platformFile = await download('Download filtered logs');
  expect(platformFile).toContain(ledger);
  expect(platformFile).not.toContain(stdout);
  expect(platformFile).not.toContain(stderr);
  await stages.getByRole('button', { name: 'Command output 2', exact: true }).click();
  await expect(logs.getByText(stdout, { exact: true })).toBeVisible();
  const outputTime = logs
    .locator('.execution-line')
    .filter({ has: page.getByRole('link', { name: 'Log line 4.1', exact: true }) })
    .locator('time');
  await expect(outputTime).toContainText('20:56:59 UTC');
  await expect(outputTime).toHaveAttribute('datetime', '2026-11-26T20:56:59.074868331Z');
  await expect(logs.getByText(stderr, { exact: true })).toBeVisible();
  await expect(logs.getByText(ledger, { exact: true })).toHaveCount(0);
  await copyFiltered.click();
  await expect(logs.getByText('Filtered log text copied.', { exact: true })).toBeVisible();
  const commandCopy = await page.evaluate(() => navigator.clipboard.readText());
  expect(commandCopy).toContain(stdout);
  expect(commandCopy).toContain(stderr);
  expect(commandCopy).not.toContain(ledger);
  const commandFile = await download('Download filtered logs');
  expect(commandFile).toContain(stdout);
  expect(commandFile).toContain(stderr);
  expect(commandFile).not.toContain(ledger);
  expect(commandFile).toContain('# Record 4 [attempt 1] stdout 2026-11-26T20:56:59.074868331Z');
  expect(commandFile).toContain('# Record 5 [attempt 1] stderr 2026-11-26T20:56:59.074868331Z');
  const all = await download('Download logs');
  expect(all).toContain(ledger);
  expect(all).toContain(stdout);
  expect(all).toContain(stderr);
  expect(all).not.toContain('# Record 4');

  const search = logs.getByLabel('Search execution logs', { exact: true });
  await search.fill('input shard');
  await expect(copyFiltered).toBeDisabled();
  releaseSearch();
  await expect(logs.getByText(stderr, { exact: true })).toBeVisible();
  await expect(logs.getByText(stdout, { exact: true })).toHaveCount(0);
  await copyFiltered.click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(stderr);
  await search.clear();
  await expect(logs.getByText(stdout, { exact: true })).toBeVisible();
  await page.evaluate(() => navigator.clipboard.writeText(''));

  await logs.getByRole('link', { name: 'Log line 4.1', exact: true }).click();
  const reference = logs.getByRole('region', { name: 'Referenced log line 4.1', exact: true });
  await expect(reference).toContainText(stdout);
  expect(lineReads.at(-1)?.get('after')).toBe('3');
  expect(lineReads.at(-1)?.has('search')).toBe(false);
  expect(new URL(page.url()).searchParams.get('log_stage')).toBe('running');
  await page.reload();
  await expect(reference).toContainText(stdout);
  await expect(
    stages.getByRole('button', { name: 'Command output 2', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(logs.getByText(ledger, { exact: true })).toHaveCount(0);
  await stages.getByRole('button', { name: 'All stages', exact: true }).click();
  expect(new URL(page.url()).searchParams.has('log_stage')).toBe(false);
  expect(new URL(page.url()).searchParams.get('log_line')).toBe('4.1');

  const missing = new URL(page.url());
  missing.searchParams.set('log_line', '2.1');
  await page.goto(missing.href);
  const unavailable = logs.getByRole('region', { name: 'Referenced log line 2.1', exact: true });
  await expect(unavailable).toContainText('The referenced line is unavailable');
  await expect(unavailable).not.toContainText(ledger);
});

test('a live Function ledger run keeps cancellation available and directs output to its invocation history', async ({
  page,
}) => {
  const demo = demoClient();
  const run = {
    ...(await demo.run('1042')),
    id: 77,
    phase: 'Running',
    trigger: 'Function',
    source_uid: 'function-27',
  };
  demo.dispose();
  let phase = run.phase;
  let cancellations = 0;
  const unsupportedReads: string[] = [];
  await page.route('**/api/v1/**', (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname.startsWith('/api/v1/auth/') || pathname === '/api/v1/identity')
      return route.fallback();
    if (pathname === '/api/v1/instances/77') return route.fulfill({ json: { ...run, phase } });
    if (pathname === '/api/v1/instances/77/cancel') {
      cancellations++;
      phase = 'CancelRequested';
      return route.fulfill({
        json: {
          namespace: 'finance-prod',
          name: 'function-27-test',
          occurrence_key: run.occurrence_key,
          phase,
        },
      });
    }
    if (pathname.includes('/logs') || pathname.startsWith('/api/v1/jobs/'))
      unsupportedReads.push(pathname);
    return route.fulfill({ json: { items: [] } });
  });
  await page.goto('/console/runs/77');
  await signIn(page);
  await expect(page.getByRole('heading', { name: 'Run #77', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Request cancel' })).toBeEnabled();
  await expect(page.getByRole('region', { name: 'Selected attempt evidence' })).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Open invocation history', exact: true }),
  ).toHaveAttribute('href', '/console/functions/27');
  await expect(page.getByRole('region', { name: 'Execution logs', exact: true })).toHaveCount(0);
  await expect(page.getByText('Container logs', { exact: true })).toHaveCount(0);
  expect(unsupportedReads).toEqual([]);

  await page.getByRole('button', { name: 'Request cancel', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm cancel request', exact: true }).click();
  await expect(
    page.getByText('Cancel request accepted. A stop is awaiting confirmation.'),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancel requested', exact: true })).toBeDisabled();
  phase = 'Canceled';
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expect(page.locator('.run-meta').getByText('Canceled', { exact: true })).toBeVisible();
  await expect(page.getByText('Cancellation confirmed. The run has stopped.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Request cancel|Cancel requested/ })).toHaveCount(
    0,
  );
  await expect(
    page.getByText('Cancel request accepted. A stop is awaiting confirmation.'),
  ).toHaveCount(0);
  expect(cancellations).toBe(1);
});

test('a failed run finds its current Job by source UID independently of archive access', async ({
  page,
}) => {
  const demo = demoClient();
  const source = { ...(await demo.job('17')), source_kind: 'kubernetes' };
  const run = {
    ...(await demo.run('1042')),
    id: 77,
    phase: 'Failed',
    revision_id: 17,
    source_uid: source.source_uid,
  };
  demo.dispose();
  const exactLookups: string[] = [];
  const permissionReads: string[] = [];
  const resource = `orbitjob:${fixtureIdentity.tenant_id}:*:instance/77`;
  await page.route('**/api/v1/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/v1/identity' && url.searchParams.get('action')) {
      permissionReads.push(url.searchParams.get('resource') ?? '');
      return route.fulfill({
        json: {
          ...fixtureIdentity,
          capabilities: [{ action: 'instance:ReadLogs', resource, allowed: false }],
        },
      });
    }
    if (url.pathname.startsWith('/api/v1/auth/') || url.pathname === '/api/v1/identity')
      return route.fallback();
    if (url.pathname === '/api/v1/instances/77') return route.fulfill({ json: run });
    if (url.pathname === '/api/v1/jobs/17')
      return route.fulfill({
        status: 404,
        json: { error: { code: 'NOT_FOUND', message: 'Job revision is inactive.' } },
      });
    if (url.pathname === '/api/v1/jobs') {
      exactLookups.push(url.searchParams.get('source_uid') ?? '');
      return route.fulfill({
        json: {
          items: [
            { ...source, id: 99, source_uid: 'replacement-source' },
            { ...source, id: 53 },
          ],
        },
      });
    }
    if (url.pathname.endsWith('/logs/archive'))
      return route.fulfill({
        status: 403,
        json: { error: { code: 'FORBIDDEN', message: 'Archive permission required.' } },
      });
    return route.fulfill({ json: { items: [] } });
  });
  await page.goto('/console/runs/77');
  await signIn(page);
  await expect(page.getByRole('link', { name: 'Open current job', exact: true })).toHaveAttribute(
    'href',
    '/console/jobs/53?tab=definition',
  );
  await expect(page.getByText('Run revision #17', { exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Execution logs' })).toContainText(
    'Archive permission required.',
  );
  expect(exactLookups).toEqual([source.source_uid]);
  await page.getByRole('link', { name: 'Check log permission', exact: true }).click();
  await expect(page.getByLabel('Capability action')).toHaveValue('instance:ReadLogs');
  await expect(page.getByLabel('Capability resource')).toHaveValue(resource);
  expect(permissionReads).toEqual([]);
  await page.getByRole('button', { name: 'Check policy grant', exact: true }).click();
  await expect(
    page.getByText('instance:ReadLogs: Denied by policy', { exact: true }),
  ).toBeVisible();
  expect(permissionReads).toEqual([resource]);
  await page.getByRole('link', { name: 'Return to previous page', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Run #77', exact: true })).toBeVisible();
});

test('an on-call run link keeps the selected Attempt and retained output together after cleanup', async ({
  page,
}, testInfo) => {
  const demo = demoClient();
  const oldRun = await demo.run('1042');
  const job = await demo.job('17');
  demo.dispose();
  const run = {
    ...oldRun,
    id: 77,
    trigger: 'Workflow',
    phase: 'Failed',
    attempts: oldRun.attempts.map((attempt) => ({ ...attempt, phase: 'Failed' })),
  };
  const archiveReads: string[] = [];
  let hold = false;
  let showAttemptOne!: () => void;
  const loadingAttemptOne = new Promise<void>((resolve) => {
    showAttemptOne = resolve;
  });
  await page.route('**/api/v1/**', async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path.startsWith('/api/v1/auth/') || path === '/api/v1/identity') return route.fallback();
    if (path === '/api/v1/instances/77') return route.fulfill({ json: run });
    if (path === '/api/v1/jobs/17') return route.fulfill({ json: job });
    if (path === '/api/v1/instances/77/attempts/1/logs')
      return route.fulfill({
        json: {
          state: 'absent',
          text: '',
          truncated: false,
          attempt: 1,
          tail_lines: 100,
          limit_bytes: 65536,
          container: 'workload',
          reason: 'The original Pod was removed.',
        },
      });
    if (path === '/api/v1/instances/77/logs/archive') {
      const attempt = url.searchParams.get('attempt') || 'all';
      archiveReads.push(attempt);
      if (attempt === '1' && hold) await loadingAttemptOne;
      const records = [1, 2]
        .filter((number) => attempt === 'all' || String(number) === attempt)
        .map((number) => ({
          id: `line-${number}`,
          sequence: number,
          time: '2026-11-26T19:02:00Z',
          observed_at: '2026-11-26T19:02:00Z',
          kind: 'stderr',
          stage: 'running',
          attempt: number,
          pod_uid: `step-pod-${number}`,
          container: 'workload',
          restart: 0,
          text:
            number === 1
              ? 'Attempt one: source batch unavailable'
              : 'Attempt two: deadline exceeded',
        }));
      return route.fulfill({
        json: {
          state: 'sealed',
          reason: 'Retained evidence',
          outcome: 'Failed',
          records,
          gaps: [],
          next: records.at(-1)?.sequence || 0,
          has_more: false,
          output_bytes: 74,
          retained_bytes: 74,
          limit_bytes: 1024,
        },
      });
    }
    return route.fulfill({ json: { items: [] } });
  });
  await page.goto('/console/runs/77');
  await signIn(page);
  const archive = page.getByRole('region', { name: 'Execution logs', exact: true });
  const evidence = page.getByRole('region', { name: 'Selected attempt evidence' });
  await expect(archive).toContainText('Attempt two: deadline exceeded');
  hold = true;
  await evidence.getByLabel('Inspect attempt', { exact: true }).selectOption('1');
  const originalPod = page.locator('details[aria-label="Attempt logs"]');
  await page.getByRole('button', { name: 'Container logs and Job evidence', exact: true }).click();
  await expect(originalPod).toHaveAttribute('open', '');
  await expect(originalPod).toBeFocused();
  await originalPod.getByRole('button', { name: 'Read logs', exact: true }).click();
  await expect(originalPod).toContainText('The original Pod was removed.');
  await page.screenshot({ path: testInfo.outputPath('attempt-selection.png') });
  try {
    await expect(archive.getByLabel('Execution log attempt', { exact: true })).toHaveValue('1');
    await expect(archive).not.toContainText('Attempt two: deadline exceeded');
    await expect.poll(() => archiveReads.includes('1')).toBe(true);
  } finally {
    hold = false;
    showAttemptOne();
  }
  await expect(originalPod.getByRole('status')).toContainText(
    'Container logs are unavailable for this Attempt.',
  );
  await evidence.getByRole('button', { name: 'View retained output', exact: true }).click();
  await expect(archive).toContainText('Attempt one: source batch unavailable');
  await expect(archive).not.toContainText('Attempt two: deadline exceeded');
  await page.screenshot({ path: testInfo.outputPath('retained-output.png') });
  await page.reload();
  await expect(page).toHaveURL(/\/console\/runs\/77\?attempt=1$/);
  await expect(evidence.getByRole('heading', { name: 'Attempt 1' })).toBeVisible();
  await expect(archive).toContainText('Attempt one: source batch unavailable');
  await archive.getByLabel('Execution log attempt', { exact: true }).selectOption('2');
  await expect(evidence.getByRole('heading', { name: 'Attempt 2' })).toBeVisible();
  await expect(archive).toContainText('Attempt two: deadline exceeded');
});

test('log searches preserve Unicode characters up to the API boundary', async ({ page }) => {
  const demo = demoClient();
  const run = { ...(await demo.run('1042')), id: 77, phase: 'Succeeded' };
  demo.dispose();
  const searches: string[] = [];
  await page.route('**/api/v1/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/v1/auth/') || url.pathname === '/api/v1/identity')
      return route.fallback();
    if (url.pathname === '/api/v1/instances/77') return route.fulfill({ json: run });
    if (url.pathname.endsWith('/logs/archive')) {
      const search = url.searchParams.get('search') || '';
      if (search) searches.push(search);
      return route.fulfill({
        json: {
          state: 'sealed',
          reason: 'Retained evidence',
          outcome: 'Succeeded',
          records: [],
          gaps: [],
          next: 0,
          has_more: false,
          output_bytes: 0,
          retained_bytes: 0,
          limit_bytes: 1024,
        },
      });
    }
    return route.fulfill({ json: { items: [] } });
  });
  await page.goto('/console/runs/77');
  await signIn(page);
  const input = page.getByRole('textbox', { name: 'Search execution logs', exact: true });
  for (const [value, expected] of [
    ['\u4e2d'.repeat(86), '\u4e2d'.repeat(86)],
    ['\u4e2d'.repeat(257), '\u4e2d'.repeat(256)],
    ['\u{1f600}'.repeat(256), '\u{1f600}'.repeat(256)],
    ['\u{1f680}'.repeat(257), '\u{1f680}'.repeat(256)],
  ]) {
    searches.length = 0;
    await input.fill('');
    await expect(input).toHaveValue('');
    await input.fill(value);
    await expect(input).toHaveValue(expected);
    await expect.poll(() => searches.includes(expected)).toBe(true);
    expect(searches.every((search) => Array.from(search).length <= 256)).toBe(true);
  }
});

test('archive reconnect reloads cleared history and keeps both retry choices', async ({ page }) => {
  const demo = demoClient();
  const run = { ...(await demo.run('1042')), id: 77, phase: 'Succeeded' };
  demo.dispose();
  let failNext = false;
  let denied = false;
  let canDelete = true;
  let recoveredFromZero = false;
  let hasFailed = false;
  const records = [
    {
      id: 'first',
      sequence: 1,
      time: '2026-10-26T00:00:00Z',
      observed_at: '2026-10-26T00:00:00Z',
      kind: 'stderr',
      stage: 'running',
      attempt: 1,
      pod_uid: 'pod-first',
      container: 'task',
      restart: 0,
      text: 'first attempt failed: exit 7\n',
    },
    {
      id: 'retry',
      sequence: 2,
      time: '2026-10-26T00:00:02Z',
      observed_at: '2026-10-26T00:00:02Z',
      kind: 'stdout',
      stage: 'running',
      attempt: 2,
      pod_uid: 'pod-retry',
      container: 'task',
      restart: 0,
      text: 'retry succeeded: result 42\n',
    },
  ];
  await page.route('**/api/v1/**', (route) => {
    if (new URL(route.request().url()).pathname.startsWith('/api/v1/auth/'))
      return route.fallback();
    const url = new URL(route.request().url());
    if (url.pathname === '/api/v1/identity') return route.fallback();
    if (url.pathname === '/api/v1/instances/77') return route.fulfill({ json: run });
    if (url.pathname.endsWith('/logs/archive')) {
      if (denied)
        return route.fulfill({
          status: 403,
          json: { error: { code: 'FORBIDDEN', message: 'Archive permission was withdrawn.' } },
        });
      if (failNext) {
        failNext = false;
        hasFailed = true;
        return route.fulfill({
          status: 503,
          json: { error: { code: 'SERVICE_UNAVAILABLE', message: 'Archive restart in progress' } },
        });
      }
      const after = Number(url.searchParams.get('after') || 0);
      if (hasFailed && after === 0) recoveredFromZero = true;
      const attempt = Number(url.searchParams.get('attempt') || 0);
      return route.fulfill({
        json: {
          state: 'sealed',
          reason: 'Retained after Pod removal',
          outcome: 'Succeeded',
          records: records.filter((r) => r.sequence > after && (!attempt || r.attempt === attempt)),
          gaps: [{ from: 3, through: 4, reason: 'A retained archive gap' }],
          next: 2,
          has_more: false,
          output_bytes: 60,
          retained_bytes: 60,
          limit_bytes: 33554432,
          protected_until: '2026-11-10T00:00:02Z',
          ...(canDelete ? { can_delete: true } : {}),
        },
      });
    }
    return route.fulfill({ json: { items: [] } });
  });
  await page.clock.install();
  await page.goto('/console/runs/77');
  await signIn(page, 'otj_mock_archive_not_real');
  const logs = page.getByRole('region', { name: 'Execution logs', exact: true });
  await expect(logs.getByRole('button', { name: 'Copy loaded output', exact: true })).toBeVisible();
  await expect(logs.getByRole('button', { name: 'Download logs', exact: true })).toBeVisible();
  await expect(logs.getByText('Collection finished', { exact: true })).toBeVisible();
  await expect(logs.getByText('Log actions', { exact: true })).toBeVisible();
  await expect(
    logs.getByRole('button', { name: 'Delete retained logs', exact: true }),
  ).toBeHidden();
  await logs.getByText('Log actions', { exact: true }).click();
  await expect(
    logs.getByRole('button', { name: 'Delete retained logs', exact: true }),
  ).toBeVisible();
  await logs.getByText('Log actions', { exact: true }).click();
  await expect(logs.getByText('first attempt failed: exit 7', { exact: true })).toBeVisible();
  await expect(logs.getByText('retry succeeded: result 42', { exact: true })).toBeVisible();
  canDelete = false;
  await page.clock.runFor(1500);
  await expect(logs.getByText('Log actions', { exact: true })).toHaveCount(0);
  await expect(logs.getByText('first attempt failed: exit 7', { exact: true })).toBeVisible();
  await expect(logs.getByText('retry succeeded: result 42', { exact: true })).toBeVisible();
  failNext = true;
  await page.clock.runFor(1500);
  await expect(logs.getByRole('alert')).toContainText('Archive restart in progress');
  await expect(logs.getByText('Log actions', { exact: true })).toHaveCount(0);
  await expect(logs).toContainText(
    'Waiting for the execution archive. Reconnecting automatically…',
  );
  await page.clock.runFor(2100);
  await expect(logs.getByText('first attempt failed: exit 7', { exact: true })).toBeVisible();
  await expect(logs.getByText('retry succeeded: result 42', { exact: true })).toBeVisible();
  await expect(logs.getByText('Log actions', { exact: true })).toHaveCount(0);
  expect(recoveredFromZero).toBe(true);
  await expect(
    logs.getByText('Waiting for the execution archive. Reconnecting automatically…', {
      exact: true,
    }),
  ).toHaveCount(0);
  await logs.getByLabel('Execution log attempt', { exact: true }).selectOption('1');
  await expect(logs.getByText('first attempt failed: exit 7', { exact: true })).toBeVisible();
  await expect(logs.getByText('retry succeeded: result 42', { exact: true })).toHaveCount(0);
  await expect(logs.getByLabel('Execution log attempt').locator('option[value="2"]')).toHaveCount(
    1,
  );
  await logs.getByLabel('Execution log attempt', { exact: true }).selectOption('2');
  await expect(logs.getByText('retry succeeded: result 42', { exact: true })).toBeVisible();
  await expect(logs.getByText(/A retained archive gap/)).toBeVisible();
  await logs.getByText('Collection details', { exact: true }).click();
  await expect(logs.getByText('Protected until', { exact: true })).toBeVisible();
  denied = true;
  await logs.getByRole('button', { name: 'Refresh output', exact: true }).click();
  await expect(logs.getByRole('alert')).toContainText('Archive permission was withdrawn.');
  await expect(page.getByRole('heading', { name: 'Run #77', exact: true })).toBeVisible();
  await expect(logs.getByText('retry succeeded: result 42', { exact: true })).toHaveCount(0);
  await expect(logs.getByText(/A retained archive gap/)).toHaveCount(0);
  await expect(logs.getByText('Protected until', { exact: true })).toHaveCount(0);
  await expect(logs.getByText('Log actions', { exact: true })).toHaveCount(0);
  const deniedAttempt = logs.getByLabel('Execution log attempt', { exact: true });
  await expect(deniedAttempt).toBeDisabled();
  await expect(deniedAttempt).toHaveValue('2');
  await expect(deniedAttempt.locator('option[value="1"]')).toHaveCount(0);
  await expect(page).toHaveURL(/\/console\/runs\/77\?attempt=2$/);
  await expect(logs.getByRole('button', { name: 'Download logs', exact: true })).toBeDisabled();
});

test('pausing follow during an attempt change keeps only that attempt’s pages', async ({
  page,
}) => {
  const demo = demoClient();
  const run = { ...(await demo.run('1042')), id: 77, phase: 'Succeeded' };
  demo.dispose();
  const row = (sequence: number, attempt: number, text: string) => ({
    id: `row-${sequence}`,
    sequence,
    time: '2026-11-17T00:00:00Z',
    observed_at: '2026-11-17T00:00:00Z',
    kind: 'stdout',
    stage: 'running',
    attempt,
    pod_uid: `pod-${attempt}`,
    container: 'task',
    restart: 0,
    text,
  });
  const cursors: number[] = [];
  let releaseFirstRead!: () => void;
  const firstRead = new Promise<void>((resolve) => {
    releaseFirstRead = resolve;
  });
  await page.route('**/api/v1/**', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/v1/auth/') || url.pathname === '/api/v1/identity')
      return route.fallback();
    if (url.pathname === '/api/v1/instances/77') return route.fulfill({ json: run });
    if (url.pathname.endsWith('/logs/archive')) {
      const selected = url.searchParams.get('attempt') === '2';
      const after = Number(url.searchParams.get('after') || 0);
      if (selected) cursors.push(after);
      if (selected && cursors.length === 1) await firstRead;
      const later = selected && after > 0;
      const records = later
        ? [row(3, 2, 'later selected output\n')]
        : [row(1, 1, 'old attempt output\n'), row(2, 2, 'first selected output\n')].filter(
            (record) => record.sequence > after && (!selected || record.attempt === 2),
          );
      return route.fulfill({
        json: {
          state: 'sealed',
          reason: 'Retained evidence',
          outcome: 'Succeeded',
          records,
          gaps: [],
          next: later ? 3 : 2,
          has_more: selected && !later,
          output_bytes: 60,
          retained_bytes: 60,
          limit_bytes: 1024,
        },
      });
    }
    return route.fulfill({ json: { items: [] } });
  });
  try {
    await page.goto('/console/runs/77');
    await signIn(page);
    const logs = page.getByRole('region', { name: 'Execution logs', exact: true });
    await expect(logs.getByText('old attempt output', { exact: true })).toBeVisible();
    await logs.getByLabel('Execution log attempt', { exact: true }).selectOption('2');
    await expect.poll(() => cursors).toEqual([0]);
    await logs.getByRole('button', { name: 'Pause following', exact: true }).click();
    await expect(logs.getByText('later selected output', { exact: true })).toBeVisible();
    await expect(logs.getByText('first selected output', { exact: true })).toHaveCount(1);
    await expect(logs.getByText('old attempt output', { exact: true })).toHaveCount(0);
    expect(cursors).toEqual([0, 0, 2]);
  } finally {
    releaseFirstRead();
  }
});

test('log downloads retain collection changes and gaps reported on later pages', async ({
  page,
}) => {
  const demo = demoClient();
  const run = { ...(await demo.run('1042')), id: 77, phase: 'Succeeded' };
  demo.dispose();
  const row = (sequence: number, text: string) => ({
    id: `row-${sequence}`,
    sequence,
    time: '2026-11-17T00:00:00Z',
    observed_at: '2026-11-17T00:00:00Z',
    kind: 'stdout',
    stage: 'running',
    attempt: 1,
    pod_uid: 'pod-first',
    container: 'task',
    restart: 0,
    text,
  });
  const exportCursors: number[] = [];
  const exportFilters: { attempt: string | null; search: string | null }[] = [];
  await page.route('**/api/v1/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/v1/auth/') || url.pathname === '/api/v1/identity')
      return route.fallback();
    if (url.pathname === '/api/v1/instances/77') return route.fulfill({ json: run });
    if (url.pathname.endsWith('/logs/archive')) {
      const after = Number(url.searchParams.get('after') || 0);
      const exporting = url.searchParams.get('limit') === '1000';
      if (exporting) {
        exportCursors.push(after);
        exportFilters.push({
          attempt: url.searchParams.get('attempt'),
          search: url.searchParams.get('search'),
        });
      }
      const later = exporting && after > 0;
      return route.fulfill({
        json: {
          state: later ? 'partial' : exporting ? 'collecting' : 'sealed',
          reason: later ? 'window rotated' : 'initial retained window',
          outcome: 'Succeeded',
          records: later ? [row(4, 'remaining output\n')] : [row(1, 'first output\n')],
          gaps: [
            { from: 0, through: 0, reason: 'exact missing source range is unavailable' },
            ...(later ? [{ from: 2, through: 3, reason: 'ROTATION_GAP' }] : []),
          ],
          next: later ? 4 : 1,
          has_more: exporting && !later,
          output_bytes: 40,
          retained_bytes: 40,
          limit_bytes: 1024,
        },
      });
    }
    return route.fulfill({ json: { items: [] } });
  });
  await page.goto('/console/runs/77');
  await signIn(page);
  const logs = page.getByRole('region', { name: 'Execution logs', exact: true });
  await expect(logs.getByRole('button', { name: 'Download logs', exact: true })).toBeEnabled();
  await expect(logs).toContainText('Output gap (range unknown)');
  const downloading = page.waitForEvent('download');
  await logs.getByRole('button', { name: 'Download logs', exact: true }).click();
  const download = await downloading;
  const text = await readFile((await download.path())!, 'utf8');
  expect(exportCursors).toEqual([0, 1]);
  expect(text).toContain('# Export scope: all retained output');
  expect(text).toContain('# Collection: collecting — initial retained window');
  expect(text).toContain('# Collection: partial — window rotated');
  expect(text).toContain('# OUTPUT GAP 2-3: ROTATION_GAP');
  expect(
    text.match(/# OUTPUT GAP \(range unknown\): exact missing source range is unavailable/g),
  ).toHaveLength(1);
  expect(text).not.toContain('# OUTPUT GAP 0-0:');
  expect(text).toContain('remaining output\n');
  expect(text).toContain('# END OF RETAINED LOG EXPORT');
  await expect(logs).toContainText(
    'Reported collection changes and omitted ranges are included in the file.',
  );
  await logs.getByLabel('Execution log attempt', { exact: true }).selectOption('1');
  await logs.getByRole('button', { name: /^Command output/ }).click();
  await logs.getByLabel('Search execution logs', { exact: true }).fill('synthetic search term');
  const filtered = page.waitForEvent('download');
  await logs.getByRole('button', { name: 'Download filtered logs', exact: true }).click();
  const filteredDownload = await filtered;
  expect(filteredDownload.suggestedFilename()).toBe('orbitjob-77-filtered-logs.txt');
  const filteredText = await readFile((await filteredDownload.path())!, 'utf8');
  expect(filteredText).toContain('# Export scope: filtered retained output');
  expect(filteredText).toContain('# Attempt: 1\n# Stage: Command output\n# Search filter: applied');
  expect(filteredText).not.toContain('synthetic search term');
  expect(exportFilters).toEqual([
    { attempt: null, search: null },
    { attempt: null, search: null },
    { attempt: '1', search: 'synthetic search term' },
    { attempt: '1', search: 'synthetic search term' },
  ]);
});

test('log downloads report an archive lost during pagination as incomplete', async ({ page }) => {
  const demo = demoClient();
  const run = { ...(await demo.run('1042')), id: 77, phase: 'Succeeded' };
  demo.dispose();
  const exportCursors: number[] = [];
  await page.route('**/api/v1/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/v1/auth/') || url.pathname === '/api/v1/identity')
      return route.fallback();
    if (url.pathname === '/api/v1/instances/77') return route.fulfill({ json: run });
    if (url.pathname.endsWith('/logs/archive')) {
      const after = Number(url.searchParams.get('after') || 0);
      const exporting = url.searchParams.get('limit') === '1000';
      if (exporting) exportCursors.push(after);
      const lost = exporting && after > 0;
      return route.fulfill({
        json: {
          state: lost ? 'expired' : 'sealed',
          reason: lost ? 'retention elapsed during export' : 'retained evidence',
          outcome: 'Succeeded',
          records: lost
            ? []
            : [
                {
                  id: 'row-1',
                  sequence: 1,
                  time: '2026-11-17T00:00:00Z',
                  observed_at: '2026-11-17T00:00:00Z',
                  kind: 'stdout',
                  stage: 'running',
                  attempt: 1,
                  pod_uid: 'pod-first',
                  container: 'task',
                  restart: 0,
                  text: 'retained before expiration\n',
                },
              ],
          gaps: lost ? [{ from: 2, through: 9, reason: 'retention expired' }] : [],
          next: 1,
          has_more: exporting && !lost,
          output_bytes: 40,
          retained_bytes: lost ? 0 : 40,
          limit_bytes: 1024,
        },
      });
    }
    return route.fulfill({ json: { items: [] } });
  });
  await page.goto('/console/runs/77');
  await signIn(page);
  const logs = page.getByRole('region', { name: 'Execution logs', exact: true });
  await expect(logs.getByRole('button', { name: 'Download logs', exact: true })).toBeEnabled();
  const downloading = page.waitForEvent('download');
  await logs.getByRole('button', { name: 'Download logs', exact: true }).click();
  const download = await downloading;
  const text = await readFile((await download.path())!, 'utf8');
  expect(exportCursors).toEqual([0, 1]);
  expect(text).toContain('retained before expiration\n');
  expect(text).toContain('# Collection: expired — retention elapsed during export');
  expect(text).toContain('# OUTPUT GAP 2-9: retention expired');
  expect(text).toContain('# EXPORT INCOMPLETE: logs expired');
  expect(text).not.toContain('# END OF RETAINED LOG EXPORT');
  await expect(logs).toContainText('Download incomplete: logs expired.');
});
