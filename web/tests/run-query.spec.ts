import { signIn } from './support';
import { expect, test } from './support';
import { demoClient } from '../src/api/demo';

test('a Job reader can view and refresh saved schedule times from Definition', async ({ page }) => {
  const demo = demoClient();
  const sample = await demo.job('17');
  demo.dispose();
  const reads: string[] = [];
  const writes: string[] = [];
  const next = '2027-11-27T00:45:00Z';
  await page.route('**/api/v1/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/v1/auth/') || url.pathname === '/api/v1/identity')
      return route.fallback();
    if (route.request().method() !== 'GET') writes.push(url.pathname);
    if (url.pathname === '/api/v1/jobs/17') {
      const mode = url.searchParams.get('schedule_preview') ?? '';
      reads.push(mode);
      return route.fulfill({
        json: {
          ...sample,
          schedule: 'CRON_TZ=Etc/UTC 45 0 27 11 *',
          schedule_summary: 'cron: CRON_TZ=Etc/UTC 45 0 27 11 *',
          ...(mode === 'true' && {
            schedule_preview: {
              time_zone: 'Etc/UTC',
              calculated_at: '2026-11-27T06:15:00Z',
              upcoming: [next],
            },
          }),
        },
      });
    }
    return route.fulfill({ json: { items: [] } });
  });
  await page.goto('/console/jobs/17');
  await signIn(page);
  await expect(page.getByRole('tab', { name: 'Runs', exact: true })).toBeVisible();
  expect(reads).toEqual(['']);
  await page.getByRole('tab', { name: 'Definition', exact: true }).click();
  await expect(page.locator(`time[datetime="${next}"]`)).toHaveText(/2027.*UTC/);
  const refresh = page.getByRole('button', { name: 'Refresh schedule times', exact: true });
  await refresh.click();
  await expect.poll(() => reads).toEqual(['', 'true', 'true']);
  expect(writes).toEqual([]);
});

test('a Function ledger Run opens only the invocation with the same occurrence on an older server', async ({
  page,
}) => {
  const demo = demoClient();
  const original = await demo.run('1042');
  const definition = await demo.functionDefinition('27');
  const [sample] = await demo.functionRuns('27', 20);
  demo.dispose();
  const occurrence = 'verified-function-occurrence';
  const matching = { ...sample, occurrence_key: occurrence };
  const unrelated = {
    ...sample,
    id: Number(sample.id) + 1,
    run_id: '019a0371-d232-7000-8000-000000000099',
    occurrence_key: 'unrelated-occurrence',
  };
  const detailPath = `/console/functions/27/runs/${matching.run_id}`;
  const detailAPIPath = `/api/v1/functions/27/runs/${matching.run_id}`;
  const details: string[] = [];
  const history: URLSearchParams[] = [];
  await page.route('**/openapi.json', (route) =>
    route.fulfill({
      json: { paths: { '/api/v1/functions/{id}/runs': { get: { parameters: [] } } } },
    }),
  );
  await page.route('**/api/v1/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/v1/auth/') || url.pathname === '/api/v1/identity')
      return route.fallback();
    if (url.pathname === '/api/v1/instances/1042')
      return route.fulfill({
        json: {
          ...original,
          source_uid: 'function-27',
          trigger: 'Function',
          phase: 'Failed',
          occurrence_key: occurrence,
        },
      });
    if (url.pathname === '/api/v1/functions/27') return route.fulfill({ json: definition });
    if (url.pathname === '/api/v1/functions/27/runs') {
      history.push(url.searchParams);
      return route.fulfill({ json: { items: [unrelated, matching] } });
    }
    if (/^\/api\/v1\/functions\/27\/runs\/[^/]+$/.test(url.pathname)) {
      details.push(url.pathname);
      if (url.pathname === detailAPIPath) return route.fulfill({ json: matching });
    }
    return route.fulfill({ json: { items: [] } });
  });
  await page.goto('/console/runs/1042?attempt=1');
  await signIn(page);
  await page.getByRole('link', { name: 'Find this invocation', exact: true }).click();
  await expect(page).toHaveURL((url) => url.pathname === detailPath);
  await expect(page.getByRole('heading', { name: 'Execution outcome', exact: true })).toBeVisible();
  const returnLink = page.getByRole('link', { name: 'Back to Run', exact: true });
  await expect(returnLink).toHaveAttribute('href', '/console/runs/1042?attempt=1');
  expect(history).toHaveLength(1);
  expect(history[0].get('occurrence_key')).toBeNull();
  expect(details).toEqual([detailAPIPath]);
  await page.goto('/console/functions/27?occurrence_key=absent-occurrence');
  await expect(
    page.getByRole('heading', { name: 'No matching invocation', exact: true }),
  ).toBeVisible();
  expect(details).toEqual([detailAPIPath]);
});

test('direct Runs entry keeps the phase and time filters aligned', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/console/runs');
  await page.getByRole('button', { name: 'Explore sample data', exact: true }).click();
  const phase = page.getByRole('combobox', { name: 'Run phase', exact: true });
  const range = page.getByText('Created time range', { exact: true });
  await expect(phase).toBeVisible();
  await expect(range).toBeVisible();
  const [select, disclosure] = await Promise.all([phase.boundingBox(), range.boundingBox()]);
  expect(disclosure!.x).toBeGreaterThanOrEqual(select!.x + select!.width);
  expect(Math.abs(disclosure!.y - select!.y)).toBeLessThan(4);
});

test('a Run trigger narrows both history and counts and survives reopening', async ({ page }) => {
  const demo = demoClient();
  const sample = await demo.run('1042');
  demo.dispose();
  const history = [
    { ...sample, id: 2001, trigger: 'Schedule' },
    { ...sample, id: 2002, trigger: 'Check' },
  ];
  let triggerSummarySupported = true;
  const triggerReads: Array<{ path: string; trigger: string }> = [];
  await page.route('**/openapi.json', (route) => {
    const operation = { get: { parameters: [{ name: 'trigger', in: 'query' }] } };
    return route.fulfill({
      json: {
        paths: {
          '/api/v1/instances': operation,
          '/api/v1/instances/summary': triggerSummarySupported ? operation : { get: {} },
        },
      },
    });
  });
  await page.route('**/api/v1/instances**', (route) => {
    const { pathname: path, searchParams } = new URL(route.request().url());
    const trigger = searchParams.get('trigger') ?? '';
    if (trigger) triggerReads.push({ path, trigger });
    const items = history.filter((run) => !trigger || run.trigger === trigger);
    return route.fulfill({
      json: path.endsWith('/summary') ? { total: items.length, phases: {} } : { items },
    });
  });
  await page.goto('/console/runs');
  await signIn(page);
  const trigger = page.getByRole('combobox', { name: 'Started from', exact: true });
  await trigger.click();
  await page.getByRole('option', { name: 'Schedule', exact: true }).click();
  await expect(page.getByRole('link', { name: 'View run 2001' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'View run 2002' })).toHaveCount(0);
  await expect(page.getByText('1 matching runs', { exact: true })).toBeVisible();
  expect(triggerReads).toEqual(
    expect.arrayContaining([
      { path: '/api/v1/instances', trigger: 'Schedule' },
      { path: '/api/v1/instances/summary', trigger: 'Schedule' },
    ]),
  );
  await expect(page).toHaveURL(/trigger=Schedule/);

  triggerSummarySupported = false;
  triggerReads.length = 0;
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Trigger filter unavailable' })).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
  expect(triggerReads).toHaveLength(0);
  await page.getByRole('button', { name: 'Clear trigger filter' }).click();
  await expect(page.getByRole('link', { name: 'View run 2002' })).toBeVisible();
});

test('opens a pasted Run ID independently of a filtered Run list', async ({ page }) => {
  const demo = demoClient();
  const sample = await demo.run('1042');
  demo.dispose();
  const id = '9223372036854775807';
  const details: string[] = [];
  await page.route('**/api/v1/instances**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/v1/instances') return route.fulfill({ json: { items: [] } });
    if (path === '/api/v1/instances/summary')
      return route.fulfill({ json: { total: 0, phases: {} } });
    if (!/^\/api\/v1\/instances\/\d+$/.test(path)) return route.fallback();
    details.push(path);
    return route.fulfill({ json: { ...sample, id } });
  });
  const history = '/console/runs?phase=Succeeded&created_from=2026-11-01T00%3A00%3A00Z';
  await page.goto(history);
  await signIn(page);
  await page.getByRole('button', { name: 'Open by Run ID', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Open by Run ID', exact: true });
  const input = dialog.getByRole('textbox', { name: 'Run ID' });
  await input.fill('9223372036854775808');
  await dialog.getByRole('button', { name: 'Open run', exact: true }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Enter a valid Run ID.');
  expect(details).toEqual([]);
  await input.fill(`Run #${id}`);
  await input.press('Enter');
  await expect(page.getByRole('heading', { name: `Run #${id}`, exact: true })).toBeVisible();
  expect(details).toEqual([`/api/v1/instances/${id}`]);
  await page.getByRole('link', { name: 'Back to Runs', exact: true }).click();
  await expect(page).toHaveURL(history);
});

test('a failed Check execution does not request Job definitions', async ({ page }) => {
  const demo = demoClient();
  const sample = await demo.run('1042');
  demo.dispose();
  const jobReads: string[] = [];
  await page.route('**/api/v1/jobs**', (route) => {
    jobReads.push(new URL(route.request().url()).pathname);
    return route.fulfill({ status: 404, json: {} });
  });
  await page.route(
    (url) => url.pathname === '/api/v1/instances/1042',
    (route) =>
      route.fulfill({
        json: {
          ...sample,
          source_uid: 'check-3',
          trigger: 'Check',
          phase: 'Failed',
        },
      }),
  );
  await page.goto('/console/runs');
  await signIn(page);
  await expect(page.getByRole('button', { name: 'Open by Run ID' })).toBeVisible();
  await page.goto('/console/runs/1042');
  await expect(page.getByText('Check execution', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Investigate failure' })).toBeVisible();
  const detail = page.waitForResponse(
    (r) => new URL(r.url()).pathname === '/api/v1/instances/1042',
  );
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await detail;
  expect(jobReads).toEqual([]);
});

test('clearing an unapplied time field keeps the range open without requesting new results', async ({
  page,
}) => {
  let reads = 0;
  await page.route('**/api/v1/instances**', (route) => {
    reads++;
    return route.fulfill({
      json: new URL(route.request().url()).pathname.endsWith('/summary')
        ? { total: 0, phases: {} }
        : { items: [] },
    });
  });
  await page.goto('/console/runs');
  await signIn(page);
  await expect(page.getByText('0 matching runs', { exact: true })).toBeVisible();
  const before = reads;
  const range = page.locator('details.history-range');
  await expect(range).not.toHaveAttribute('open', '');
  await range.locator(':scope > summary').click();
  const from = page.getByLabel('Created time from', { exact: true });
  await from.fill('2026-10-01T00:00:00Z');
  await from.fill('');
  await expect(range).toHaveAttribute('open', '');
  await expect(from).toBeVisible();
  await expect(range.getByRole('button', { name: 'Apply range', exact: true })).toBeVisible();
  expect(reads).toBe(before);
});
test('run counts and pages preserve the same exact execution identity and time filters', async ({
  page,
}) => {
  const reads: URL[] = [];
  await page.route('**/api/v1/**', (route) => {
    if (new URL(route.request().url()).pathname.startsWith('/api/v1/auth/'))
      return route.fallback();
    if (new URL(route.request().url()).pathname === '/api/v1/identity') return route.fallback();
    const url = new URL(route.request().url());
    if (url.pathname.includes('/instances')) reads.push(url);
    return route.fulfill({
      json: url.pathname.endsWith('/summary') ? { total: 0, phases: {} } : { items: [] },
    });
  });
  await page.goto(
    '/console/runs?source_uid=exact-source&occurrence_key=exact-occ&created_from=2026-10-01T00%3A00%3A00Z&created_before=2026-11-01T00%3A00%3A00Z',
  );
  await signIn(page, 'otj_fixture_query_only');
  await expect(page.getByText('0 matching runs', { exact: true })).toBeVisible();
  expect(reads).toHaveLength(2);
  for (const url of reads) {
    expect(url.searchParams.get('source_uid')).toBe('exact-source');
    expect(url.searchParams.get('occurrence_key')).toBe('exact-occ');
    expect(url.searchParams.get('created_from')).toBe('2026-10-01T00:00:00Z');
    expect(url.searchParams.get('created_before')).toBe('2026-11-01T00:00:00Z');
  }
  const range = page.locator('details.history-range');
  await expect(range).toHaveAttribute('open', '');
  await expect(page.getByLabel('Created time from', { exact: true })).toHaveValue(
    '2026-10-01T00:00:00Z',
  );
  await expect(page.getByLabel('Created time before', { exact: true })).toHaveValue(
    '2026-11-01T00:00:00Z',
  );
  await page.getByText('Source and request filters applied', { exact: true }).click();
  await expect(page.getByText('exact-source', { exact: true })).toBeVisible();
  await expect(page.getByText('exact-occ', { exact: true })).toBeVisible();
  const summary = page.getByRole('region', { name: 'Filtered run summary' });
  await expect(
    summary.getByRole('link', { name: 'Preparing attempt: 0', exact: true }),
  ).toBeVisible();
  await expect(summary.getByRole('link', { name: 'Retry waiting: 0', exact: true })).toBeVisible();
  await summary.getByRole('link', { name: 'Pending: 0', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Run phase' })).toHaveText('Pending');
  await expect(page.getByText('0 matching runs', { exact: true })).toBeVisible();
  expect(reads).toHaveLength(4);
  for (const url of reads.slice(2)) {
    expect(url.searchParams.get('phase')).toBe('Pending');
    expect(url.searchParams.get('source_uid')).toBe('exact-source');
    expect(url.searchParams.get('occurrence_key')).toBe('exact-occ');
    expect(url.searchParams.get('created_from')).toBe('2026-10-01T00:00:00Z');
    expect(url.searchParams.get('created_before')).toBe('2026-11-01T00:00:00Z');
  }
  await page.goBack();
  await expect(summary.getByRole('link', { name: 'Pending: 0', exact: true })).toBeVisible();
});
test('invalid run time URL cannot cause an unfiltered ledger or summary request', async ({
  page,
}) => {
  let reads = 0;
  await page.route('**/api/v1/**', (route) => {
    if (new URL(route.request().url()).pathname.startsWith('/api/v1/auth/'))
      return route.fallback();
    if (new URL(route.request().url()).pathname === '/api/v1/identity') return route.fallback();
    if (route.request().url().includes('/instances')) reads++;
    return route.fulfill({ json: { items: [] } });
  });
  await page.goto('/console/runs?created_from=invalid');
  await signIn(page, 'otj_fixture_query_only');
  await expect(page.getByRole('alert')).toContainText('RFC3339');
  await expect(page.getByRole('button', { name: 'Refresh', exact: true })).toBeDisabled();
  expect(reads).toBe(0);
});

test('a named Job filters its exact source across revisions before paging', async ({ page }) => {
  const demo = demoClient();
  const live = await demo.job('17');
  const run = await demo.run('1042');
  demo.dispose();
  const job = { ...live, name: 'warehouse-handoff', source_uid: 'warehouse-handoff-east' };
  const from = '2026-11-26T21:40:00Z';
  const before = '2026-11-26T21:45:00Z';
  const historical = {
    ...run,
    id: 100,
    source_uid: job.source_uid,
    revision_id: 16,
    created_at: from,
  };
  const rows = [
    ...Array.from({ length: 11 }, (_, index) => ({
      ...historical,
      id: 400 + index,
      revision_id: 17,
      created_at: before,
    })),
    { ...historical, id: 99, source_uid: 'warehouse-handoff-west', source_name: job.name },
    historical,
  ];
  const reads: URLSearchParams[] = [];
  let timeWindowSupported = true;
  await page.route('**/openapi.json', (route) =>
    route.fulfill({
      json: {
        paths: {
          '/api/v1/instances': {
            get: {
              parameters: [
                'source_uid',
                'occurrence_key',
                ...(timeWindowSupported ? ['created_from', 'created_before'] : []),
              ].map((name) => ({ name, in: 'query' })),
            },
          },
        },
      },
    }),
  );
  await page.route('**/api/v1/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/v1/auth/') || url.pathname === '/api/v1/identity')
      return route.fallback();
    if (url.pathname === '/api/v1/jobs') return route.fulfill({ json: { items: [job] } });
    if (url.pathname === '/api/v1/jobs/17') return route.fulfill({ json: job });
    if (url.pathname === '/api/v1/jobs/16') return route.fulfill({ json: { ...job, id: 16 } });
    if (url.pathname === '/api/v1/instances/100') return route.fulfill({ json: historical });
    if (url.pathname === '/api/v1/instances') {
      const p = url.searchParams;
      reads.push(p);
      const offset = Number(p.get('offset'));
      const limit = Number(p.get('limit'));
      const items = rows
        .filter(
          (row) =>
            row.source_uid === p.get('source_uid') &&
            (!p.has('created_from') || row.created_at >= p.get('created_from')!) &&
            (!p.has('created_before') || row.created_at < p.get('created_before')!),
        )
        .slice(offset, offset + limit);
      return route.fulfill({ json: { items } });
    }
    return route.fulfill({ json: { items: [] } });
  });
  await page.goto('/console/jobs');
  await signIn(page);
  await page.getByRole('textbox', { name: 'Search jobs', exact: true }).fill(job.name);
  await expect(page).toHaveURL(/\/console\/jobs\?search=warehouse-handoff$/);
  await page.getByRole('link', { name: job.name, exact: true }).click();
  await expect(page).toHaveURL(/\/console\/jobs\/17(?:\?|$)/);
  await expect(page.getByRole('heading', { name: job.name, exact: true })).toBeVisible();
  await page.getByLabel('Rows per page', { exact: true }).selectOption('10');
  await page.getByRole('button', { name: 'Next page', exact: true }).click();
  await expect(page.getByText('Page 2', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'View run 100', exact: true })).toBeVisible();
  await page.getByText('Created time range', { exact: true }).click();
  await page.getByLabel('Created time from', { exact: true }).fill(from);
  await page.getByLabel('Created time before', { exact: true }).fill(before);
  await page.getByRole('button', { name: 'Apply range', exact: true }).click();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  expect(Object.fromEntries(reads.at(-1)!)).toMatchObject({
    source_uid: job.source_uid,
    created_from: from,
    created_before: before,
    offset: '0',
    limit: '10',
  });

  const selection = page.url();
  await page.getByRole('link', { name: 'View run 100', exact: true }).click();
  await expect(page.getByText('Run revision #16', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Back to Job', exact: true }).click();
  await expect(page).toHaveURL(selection);
  await page.reload();
  await expect(page.getByRole('link', { name: 'View run 100', exact: true })).toBeVisible();
  await expect(page.getByLabel('Created time from', { exact: true })).toHaveValue(from);
  await expect(page.getByLabel('Created time before', { exact: true })).toHaveValue(before);

  timeWindowSupported = false;
  const beforeOldServer = reads.length;
  await page.reload();
  await expect(page.getByText('Time filtering unavailable', { exact: true })).toBeVisible();
  expect(reads).toHaveLength(beforeOldServer);
  await page.getByRole('button', { name: 'Clear range', exact: true }).click();
  await expect(page.locator('tbody tr')).toHaveCount(10);
  expect(reads.at(-1)?.get('source_uid')).toBe(job.source_uid);
  expect(reads.at(-1)?.has('created_from')).toBe(false);
});
