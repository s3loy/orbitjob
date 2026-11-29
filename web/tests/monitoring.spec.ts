import { signIn } from './support';
import { expect, fixtureIdentity, test, type Page } from './support';
import { demoClient } from '../src/api/demo';
async function demo(page: Page, section = 'Checks') {
  await page.goto('/console/');
  await page.getByRole('button', { name: 'Explore sample data' }).click();
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: section, exact: true })
    .click();
}

test.describe('Check result handoff', () => {
  test.use({ locale: 'en-US', timezoneId: 'Asia/Shanghai' });

  test('an older Check result reopens and copies its exact execution run ID', async ({ page }) => {
    const fixture = demoClient();
    const check = await fixture.check('2');
    const result = await fixture.checkResult('699');
    fixture.dispose();
    const older = {
      ...result,
      id: 711,
      run_id: '622f9248-5388-4be2-9e65-7abe256dfeb3',
      status: 'failed',
      scheduled_at: '2026-11-26T11:13:00Z',
      created_at: '2026-11-26T11:13:17Z',
      started_at: null,
      finished_at: '2026-11-26T11:13:15Z',
    };
    const latest = {
      ...older,
      id: 712,
      run_id: '022ab6b8-9e7c-405c-9a93-dbcd89837573',
      status: 'success',
      scheduled_at: '0001-01-01T00:00:00Z',
      created_at: '2026-11-26T14:00:00Z',
    };
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.route('**/openapi.json', (route) => route.fulfill({ json: { paths: {} } }));
    await page.route('**/api/v1/**', (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path.startsWith('/api/v1/auth/') || path === '/api/v1/identity') return route.fallback();
      if (path === '/api/v1/checks/2') return route.fulfill({ json: check });
      if (path === '/api/v1/check-runs') return route.fulfill({ json: { items: [latest, older] } });
      if (path === '/api/v1/check-runs/711') return route.fulfill({ json: older });
      if (path === '/api/v1/check-runs/712') return route.fulfill({ json: latest });
      return route.fulfill({ json: { items: [] } });
    });
    await page.goto('/console/checks/2');
    await signIn(page);
    await expect(page.getByRole('link', { name: '#712', exact: true })).toBeVisible();
    await page.getByRole('link', { name: '#711', exact: true }).click();
    const resultHeading = page.getByRole('heading', { name: 'Result #711', exact: true });
    await expect(resultHeading).toBeVisible();
    const exactResultURL = page.url();
    await page.getByRole('link', { name: 'Back to Check results', exact: true }).click();
    await page.goto(exactResultURL);
    await page.reload();
    await expect(resultHeading).toBeVisible();
    await expect(page.locator('dl').getByText(older.run_id, { exact: true })).toBeVisible();
    await expect(page.locator('dl').getByText(latest.run_id, { exact: true })).toHaveCount(0);
    const fact = (label: string) =>
      page.locator('dt').getByText(label, { exact: true }).locator('xpath=following-sibling::dd');
    await expect(fact('Scheduled')).toHaveText('Nov 26, 11:13:00 UTC');
    await expect(fact('Recorded')).toHaveText('Nov 26, 11:13:17 UTC');
    await page.getByRole('button', { name: 'Copy execution run ID', exact: true }).click();
    await expect(page.getByText('Execution run ID copied.', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(older.run_id);
    await page.getByRole('link', { name: 'Back to Check results', exact: true }).click();
    await page.getByRole('link', { name: '#712', exact: true }).click();
    await expect(fact('Scheduled')).toHaveText('Not recorded');
  });
});

test('a historical alert carries a verified reference into a user-selected Check results range', async ({
  page,
}) => {
  const fixture = demoClient();
  const objective = await fixture.slo('22');
  const indicator = await fixture.sli('12');
  const check = await fixture.check('2');
  const template = await fixture.checkResult('699');
  fixture.dispose();
  const alert = {
    id: 81,
    slo_id: objective.id,
    budget_id: 823,
    status: 'active',
    alert_type: 'fast_burn',
    burn_rate: 15,
    triggered_at: '2026-11-26T11:17:00Z',
  };
  const failed = {
    ...template,
    id: 711,
    status: 'failed',
    created_at: '2026-11-26T11:13:01Z',
    output: { status_code: 503 },
  };
  const recent = { ...template, id: 900, status: 'success', created_at: '2026-11-26T21:00:00Z' };
  const rangeReads: URLSearchParams[] = [];
  let timeSupported = true;
  let sourceMatches = true;
  await page.route('**/openapi.json', (route) =>
    route.fulfill({
      json: {
        paths: {
          '/api/v1/check-runs': {
            get: {
              parameters: timeSupported
                ? [
                    { name: 'created_from', in: 'query' },
                    { name: 'created_before', in: 'query' },
                  ]
                : [],
            },
          },
        },
      },
    }),
  );
  await page.route('**/api/v1/**', (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path.startsWith('/api/v1/auth/')) return route.fallback();
    if (path === '/api/v1/identity')
      return route.fulfill({
        json: { ...fixtureIdentity, membership_role: 'viewer', installation_admin: false },
      });
    if (path === '/api/v1/slo-alerts') return route.fulfill({ json: { items: [alert] } });
    if (path === '/api/v1/slo-alerts/81') return route.fulfill({ json: alert });
    if (path === '/api/v1/slos/22') return route.fulfill({ json: objective });
    if (path === '/api/v1/slis/12')
      return route.fulfill({
        json: sourceMatches
          ? indicator
          : { ...indicator, source_config: { source_uid: 'check-3' } },
      });
    if (path === '/api/v1/checks/2') return route.fulfill({ json: check });
    if (path === '/api/v1/checks/2/execution-controls')
      return route.fulfill({
        json: {
          source_mode: 'check',
          source_uid: 'check-2',
          version: 0,
          can_manage: false,
          schedule_paused: false,
          execution_paused: false,
          tombstoned: false,
        },
      });
    if (path === '/api/v1/check-runs') {
      rangeReads.push(url.searchParams);
      return route.fulfill({
        json: {
          items:
            url.searchParams.get('status') === 'pending'
              ? []
              : url.searchParams.has('created_before')
                ? [failed]
                : [recent],
        },
      });
    }
    if (path === '/api/v1/check-runs/711') return route.fulfill({ json: failed });
    return route.fulfill({ json: { items: [] } });
  });

  await page.goto('/console/slo-alerts');
  await signIn(page);
  await page.getByRole('link', { name: 'Alert #81', exact: true }).click();
  await page.getByRole('link', { name: 'SLO #22', exact: true }).click();
  await page.getByRole('link', { name: 'SLI #12', exact: true }).first().click();
  await page.getByRole('link', { name: 'checkout-ready', exact: true }).click();
  const reference = page.getByRole('region', { name: 'Alert investigation', exact: true });
  await expect(reference).toContainText('2026-11-26T11:17:00Z');
  await expect(page.getByRole('link', { name: '#900', exact: true })).toBeVisible();
  expect(rangeReads[0].has('created_from')).toBe(false);
  expect(rangeReads[0].has('created_before')).toBe(false);

  await page.getByText('Recorded time range', { exact: true }).click();
  await page.getByLabel('Recorded time from', { exact: true }).fill('2026-11-26T11:00:00Z');
  await page.getByLabel('Recorded time before', { exact: true }).fill('2026-11-26T11:16:00Z');
  await page.getByRole('button', { name: 'Apply range', exact: true }).click();
  await expect(page.getByRole('columnheader', { name: 'Recorded (UTC)' })).toBeVisible();
  await expect(
    page.getByRole('row').filter({ has: page.getByRole('link', { name: '#711', exact: true }) }),
  ).toContainText('Nov 26, 11:13:01 UTC');
  await page.getByLabel('Result status').click();
  await page.getByRole('option', { name: 'Pending', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'No matching results' })).toBeVisible();
  await page.getByRole('button', { name: 'Clear status filter', exact: true }).click();
  await expect(page.getByRole('link', { name: '#711', exact: true })).toBeVisible();
  const clearedStatus = new URL(page.url()).searchParams;
  expect(clearedStatus.has('status')).toBe(false);
  expect(clearedStatus.get('created_from')).toBe('2026-11-26T11:00:00Z');
  expect(clearedStatus.get('created_before')).toBe('2026-11-26T11:16:00Z');
  await page.getByRole('link', { name: '#711', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Result #711', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Back to Check results', exact: true }).click();
  const share = page.url();
  await page.reload();
  await expect(reference).toContainText('Alert #81');
  await expect(page.getByRole('link', { name: '#711', exact: true })).toBeVisible();
  expect(Object.fromEntries(rangeReads.at(-1)!)).toMatchObject({
    check_id: '2',
    created_from: '2026-11-26T11:00:00Z',
    created_before: '2026-11-26T11:16:00Z',
    offset: '0',
  });

  sourceMatches = false;
  await page.reload();
  await expect(page.getByRole('link', { name: '#711', exact: true })).toBeVisible();
  await expect(reference).toHaveCount(0);
  timeSupported = false;
  await page.goto(share);
  await expect(
    page.getByText('Recorded-time filtering is unavailable', { exact: false }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: '#900', exact: true })).toBeVisible();
  expect(rangeReads.at(-1)?.has('created_before')).toBe(false);
});

test('Checks retain context, separate recorded evidence and support versioned changes', async ({
  page,
}) => {
  await demo(page);
  await page.getByLabel('Search records').fill('api');
  await page.getByRole('link', { name: 'api-health', exact: true }).click();
  const schedule = page.getByRole('status', { name: 'Check schedule', exact: true });
  await expect(schedule.locator('time')).toContainText('UTC');
  await page.getByRole('tab', { name: 'Configuration', exact: true }).click();
  await expect(page.getByText('https://api-health.example/health', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm pause', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Results', exact: true }).click();
  await expect(schedule).toContainText('Schedule paused.');
  await expect(schedule.locator('time')).toHaveCount(0);
  await page.getByRole('link', { name: '#700', exact: true }).click();
  await expect(page.getByText('No response was recorded.', { exact: false })).toBeVisible();
  await expect(page.getByRole('link', { name: /View run/ })).toHaveCount(0);
  await page.getByRole('link', { name: 'Back to Check results' }).click();
  await page.getByLabel('Result status').click();
  await page.getByRole('option', { name: 'Failed', exact: true }).click();
  await page.getByRole('link', { name: '#701', exact: true }).click();
  await expect(page.getByText('No response was recorded.')).toBeVisible();
  await page.getByRole('link', { name: 'Review current check settings', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'Configuration', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.getByRole('link', { name: 'Back to Check result', exact: true }).click();
  await page.getByRole('link', { name: 'Back to Check results' }).click();
  await expect(page).toHaveURL(/status=failed/);
  await page.getByRole('link', { name: 'Back to Checks' }).click();
  await expect(page.getByLabel('Search records')).toHaveValue('api');
});

test('Check creation uses a collection grant independent of existing records', async ({ page }) => {
  const fixture = demoClient();
  const check = await fixture.check('2');
  fixture.dispose();
  const group = '00000000000000000000000003';
  const resource = `orbitjob:${fixtureIdentity.tenant_id}:${group}:check/*`;
  const requests: string[] = [];
  let allowed = false;
  await page.route('**/api/v1/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/v1/auth/')) return route.fallback();
    if (url.pathname === '/api/v1/identity') {
      const requested = url.searchParams.get('resource') ?? '';
      const action = url.searchParams.get('action');
      if (action === 'check:Create') requests.push(requested);
      return route.fulfill({
        json: {
          ...fixtureIdentity,
          group_id: group,
          capabilities: action ? [{ action, resource: requested, allowed }] : [],
        },
      });
    }
    if (url.pathname === '/api/v1/checks') return route.fulfill({ json: { items: [check] } });
    if (url.pathname === '/api/v1/checks/2') return route.fulfill({ json: check });
    return route.fulfill({ json: { items: [] } });
  });
  await page.goto('/console/checks');
  await signIn(page);
  const existing = page.getByRole('link', { name: check.name, exact: true });
  const create = page.getByRole('button', { name: 'New check', exact: true });
  await expect(existing).toBeVisible();
  await expect.poll(() => requests).toEqual([resource]);
  await expect(create).toHaveCount(0);
  await existing.click();
  await expect(page.getByRole('heading', { name: check.name, exact: true })).toBeVisible();
  allowed = true;
  await page.goto('/console/checks');
  await expect(create).toBeEnabled();
  expect(requests).toEqual([resource, resource]);
});

test('M3 create forms preserve supplied configuration and require typed deletion', async ({
  page,
}) => {
  await demo(page);
  await page.getByRole('button', { name: 'New check', exact: true }).click();
  await page.getByLabel('Name', { exact: true }).fill('new-head-check');
  await page.getByLabel('URL', { exact: true }).fill('https://service.example/ready');
  await expect(page.getByLabel('Timeout (seconds)', { exact: true })).toHaveAccessibleDescription(
    'This limit applies to the HTTP request and to the probe Job, including startup.',
  );
  await page.getByRole('combobox', { name: 'Method', exact: true }).click();
  await page.getByRole('option', { name: 'HEAD', exact: true }).click();
  await page.getByLabel('Expected status', { exact: true }).fill('204');
  const retry = page.getByLabel('Retry limit', { exact: true });
  await retry.fill('11');
  await expect(retry).toHaveAttribute('max', '10');
  expect(await retry.evaluate((input: HTMLInputElement) => input.validity.rangeOverflow)).toBe(
    true,
  );
  await retry.fill('0');
  expect(await retry.evaluate((input: HTMLInputElement) => input.checkValidity())).toBe(true);
  await page.getByRole('button', { name: 'Create check', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'new-head-check', exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Configuration', exact: true }).click();
  await expect(page.getByText('HEAD', { exact: true })).toBeVisible();
  await expect(page.getByText('204', { exact: true })).toBeVisible();
  await expect(page.locator('dt', { hasText: /^Retry limit$/ }).locator('+ dd')).toHaveText('0');
  await page.getByText('Manage Check', { exact: true }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Confirm delete' })).toBeDisabled();
  await page.getByLabel('Definition name', { exact: true }).fill('new-head-check');
  await page.getByRole('button', { name: 'Confirm delete' }).click();
  await expect(page.getByRole('heading', { name: 'Checks', exact: true })).toBeVisible();
});

test('a short monitoring dialog keeps its actions and validation feedback in reach', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await demo(page);
  const open = page.getByRole('button', { name: 'New check', exact: true });
  await open.click();
  const dialog = page.getByRole('dialog', { name: 'New check' });
  const cancel = dialog.getByRole('button', { name: 'Cancel', exact: true });
  const create = dialog.getByRole('button', { name: 'Create check', exact: true });
  await expect(cancel).toBeInViewport({ ratio: 1 });
  await expect(create).toBeInViewport({ ratio: 1 });

  await dialog.getByLabel('Name', { exact: true }).fill('check-draft');
  await dialog.getByLabel('URL', { exact: true }).fill('ftp://service.example/health');
  await create.click();
  const feedback = dialog.getByRole('alert');
  await expect(feedback).toContainText('Use an absolute HTTP or HTTPS URL.');
  await expect(feedback).toBeInViewport({ ratio: 0.95 });
  await expect(cancel).toBeInViewport({ ratio: 1 });
  await cancel.click();
  await expect(open).toBeFocused();
  await open.click();
  await expect(dialog.getByLabel('Name', { exact: true })).toHaveValue('check-draft');
});

test('SLOs show real count semantics, zero allowance, absent data and historical windows', async ({
  page,
}) => {
  await demo(page, 'SLOs');
  await expect(page.getByRole('combobox', { name: 'Status', exact: true })).toHaveCount(0);
  await page.getByRole('link', { name: 'Payments API availability', exact: true }).click();
  await expect(
    page
      .getByRole('region', { name: 'Current error budget' })
      .getByText('-23 events', { exact: true }),
  ).toBeVisible();
  await page.getByRole('tab', { name: 'History', exact: true }).click();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await page.getByRole('tab', { name: 'Alerts', exact: true }).click();
  await page.getByRole('link', { name: 'Fast burn', exact: true }).click();
  await expect(page.getByText('15×', { exact: true })).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'SLOs', exact: true })
    .click();
  await page.getByRole('link', { name: 'Checkout readiness', exact: true }).click();
  await page.getByRole('link', { name: 'SLI #12', exact: true }).first().click();
  await expect(page.getByRole('heading', { name: 'Checkout successful probes' })).toBeVisible();
  await page.getByRole('link', { name: 'checkout-ready', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'checkout-ready', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Back to SLI', exact: true }).click();
  await page.getByRole('link', { name: 'Back to Objective', exact: true }).click();
  await page.getByRole('link', { name: 'Back to Objectives', exact: true }).click();
  await page.getByRole('link', { name: 'Checkout release gate', exact: true }).click();
  await expect(page.getByText('Zero allowance', { exact: true })).toBeVisible();
  await expect(page.getByText('Not comparable', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Back to Objectives' }).click();
  await page.getByRole('link', { name: 'Gateway cutover readiness', exact: true }).click();
  await expect(page.getByText('No budget recorded', { exact: true })).toBeVisible();
});

test('SLI form rejects unsupported evaluation criteria while preserving draft', async ({
  page,
}) => {
  await demo(page, 'SLOs');
  await page.getByRole('link', { name: 'SLIs', exact: true }).click();
  await page.getByRole('button', { name: 'New SLI' }).click();
  await page.getByLabel('Name', { exact: true }).fill('latency');
  await page.getByText('Enter source ID manually', { exact: true }).click();
  await page.getByLabel('Source UID', { exact: true }).fill('check-1');
  await page.getByText('Custom criteria', { exact: true }).click();
  await page
    .getByLabel('Good-event criteria (JSON)')
    .fill('{"duration_ms":{"op":"banana","value":10}}');
  await page.getByRole('button', { name: 'Create SLI', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('supported operator');
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('latency');
  for (const invalid of ['{"status":["success"]}', '{"duration_ms":{"op":["<="],"value":1000}}']) {
    await page.getByLabel('Good-event criteria (JSON)').fill(invalid);
    await page.getByRole('button', { name: 'Create SLI', exact: true }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.getByRole('dialog')).toBeVisible();
  }
  await page
    .getByLabel('Good-event criteria (JSON)')
    .fill('{"status":"success","duration_ms":{"op":"<=","value":125.5}}');
  await page.getByRole('button', { name: 'Create SLI', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'latency', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Indicator settings' })).toContainText(
    'Successful runs with recorded duration at most 125.5 ms',
  );
  await page.getByText('Good-event criteria', { exact: true }).click();
  await expect(page.getByText('"value": 125.5', { exact: false })).toBeVisible();
});

test('M3 320px dark navigation and form fit', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await demo(page, 'SLOs');
  for (const name of ['Jobs', 'Runs', 'Checks', 'SLOs'])
    await expect(
      page
        .getByRole('navigation', { name: 'Main navigation' })
        .getByRole('link', { name, exact: true }),
    ).toBeVisible();
  await page.getByRole('button', { name: 'New SLO', exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.getByLabel('Rolling window (hours)')).toHaveAttribute('min', '1');
  await expect(page.getByLabel('Target (%)')).toHaveAttribute('step', '0.01');
  await page.screenshot({ path: 'test-results/m3-mobile-dark.png', fullPage: true });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'New SLO', exact: true })).toBeFocused();
  await expect(
    page.getByRole('rowheader', { name: /Payments API availability/ }).getByText('168h rolling'),
  ).toBeVisible();
});

test('Version conflicts require refresh and deliberate retry; denied results retain configuration', async ({
  page,
}) => {
  let version = 1,
    status = 'active',
    writes = 0;
  const definition = {
    id: 1,
    tenant_id: 'tenant',
    name: 'conflict-check',
    check_type: 'http_health',
    execution_policy_version: 0,
    schedule_type: 'interval',
    interval_sec: 60,
    status,
    version,
    created_at: '2026-10-19T00:00:00Z',
    updated_at: '2026-10-19T00:00:00Z',
    check_config: { url: 'https://example.com' },
    labels: {},
    assertion_rules: [],
    timezone: 'UTC',
    timeout_sec: 10,
    retry_limit: 2,
    priority: 0,
  };
  await page.route('**/api/v1/**', async (route) => {
    if (new URL(route.request().url()).pathname.startsWith('/api/v1/auth/'))
      return route.fallback();
    if (new URL(route.request().url()).pathname === '/api/v1/identity') return route.fallback();
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/pause')) {
      writes++;
      const submitted = route.request().postDataJSON().version;
      if (writes === 1) {
        version = 2;
        return route.fulfill({
          status: 409,
          json: { error: { code: 'CONFLICT', message: 'Changed elsewhere' } },
        });
      }
      expect(submitted).toBe(2);
      version = 3;
      status = 'paused';
      return route.fulfill({ json: { id: 1, status, version } });
    }
    if (path === '/api/v1/checks/1')
      return route.fulfill({ json: { ...definition, status, version } });
    if (path === '/api/v1/checks')
      return route.fulfill({ json: { items: [{ ...definition, status, version }] } });
    if (path === '/api/v1/check-runs')
      return route.fulfill({
        status: 403,
        json: { error: { code: 'FORBIDDEN', message: 'Missing checkrun:List grant' } },
      });
    return route.fulfill({ json: { items: [] } });
  });
  await page.goto('/console/');
  await signIn(page, 'otj_fixture_test_key');
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'Checks', exact: true })
    .click();
  await page.getByRole('link', { name: 'conflict-check', exact: true }).click();
  await expect(
    page.getByRole('tabpanel', { name: 'Results', exact: true }).getByRole('alert'),
  ).toContainText('Permission required');
  const controls = page.getByRole('region', { name: 'Execution controls', exact: true });
  await expect(controls.getByRole('alert')).toContainText(
    'The API response does not match the supported contract.',
  );
  await expect(controls.getByRole('switch')).toHaveCount(0);
  await expect(controls.getByRole('button', { name: 'Save controls', exact: true })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Configuration', exact: true }).click();
  await expect(page.getByText('https://example.com', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm pause', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Confirm pause', exact: true })).toBeDisabled();
  expect(writes).toBe(1);
  await page.getByRole('button', { name: 'Refresh and review' }).click();
  await expect(page.getByRole('dialog')).toContainText('Review version 2');
  await page.getByRole('button', { name: 'Confirm pause', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeVisible();
  expect(writes).toBe(2);
});

test('SLO preflight locks submission and navigation cannot create after unmount', async ({
  page,
}) => {
  let writes = 0;
  let release!: () => void;
  const waiting = new Promise<void>((r) => {
    release = r;
  });
  await page.route('**/api/v1/**', async (route) => {
    if (new URL(route.request().url()).pathname.startsWith('/api/v1/auth/'))
      return route.fallback();
    if (new URL(route.request().url()).pathname === '/api/v1/identity') return route.fallback();
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/v1/slis/11') {
      await waiting;
      return route.fulfill({
        json: {
          id: 11,
          name: 'source',
          sli_type: 'availability',
          source_type: 'job_run',
          source_config: { source_uid: 'check-1' },
          aggregation: 'ratio',
          good_event_criteria: { status: 'success' },
          version: 1,
          created_at: '2026-10-19T00:00:00Z',
          updated_at: '2026-10-19T00:00:00Z',
        },
      });
    }
    if (path === '/api/v1/slos' && route.request().method() === 'POST') {
      writes++;
      return route.fulfill({ status: 201, json: { id: 22 } });
    }
    return route.fulfill({ json: { items: [] } });
  });
  await page.goto('/console/');
  await signIn(page, 'otj_fixture_test_key');
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'SLOs', exact: true })
    .click();
  await page.getByRole('button', { name: 'New SLO', exact: true }).click();
  await page.getByLabel('Name', { exact: true }).fill('single-intent');
  await page.getByText('Enter indicator ID manually', { exact: true }).click();
  await page.getByLabel('SLI ID', { exact: true }).fill('11');
  await page.getByRole('button', { name: 'Create SLO', exact: true }).dblclick();
  await expect(page.getByRole('button', { name: 'Creating…', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Cancel', exact: true })).toBeDisabled();
  await page.goBack();
  release();
  await expect(page.getByRole('heading', { name: 'Jobs', exact: true })).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'Checks', exact: true })
    .click();
  await expect(page.getByRole('heading', { name: 'No records on this page' })).toBeVisible();
  expect(writes).toBe(0);
});

test('Deleting on Results returns to the collection before deleted detail can refetch', async ({
  page,
}) => {
  const fixture = await (await import('../src/api/demo')).demoClient().check('1');
  let deleted = false,
    evidenceReads = 0;
  await page.route('**/api/v1/**', async (route) => {
    if (new URL(route.request().url()).pathname.startsWith('/api/v1/auth/'))
      return route.fallback();
    if (new URL(route.request().url()).pathname === '/api/v1/identity') return route.fallback();
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/v1/checks/1') {
      if (route.request().method() === 'DELETE') {
        deleted = true;
        return route.fulfill({ json: { deleted: true } });
      }
      return route.fulfill(
        deleted
          ? { status: 404, json: { error: { code: 'NOT_FOUND', message: 'Check missing' } } }
          : { json: fixture },
      );
    }
    if (path === '/api/v1/checks')
      return route.fulfill({ json: { items: deleted ? [] : [fixture] } });
    if (path === '/api/v1/check-runs') {
      evidenceReads++;
      if (deleted) await new Promise((r) => setTimeout(r, 800));
      return route.fulfill({ json: { items: [] } });
    }
    return route.fulfill({ json: { items: [] } });
  });
  await page.goto('/console/');
  await signIn(page, 'otj_fixture_test_key');
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'Checks', exact: true })
    .click();
  await page.getByRole('link', { name: fixture.name, exact: true }).click();
  await expect(page.getByRole('heading', { name: 'No recorded results' })).toBeVisible();
  await page.getByText('Manage Check', { exact: true }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByLabel('Definition name', { exact: true }).fill(fixture.name);
  await page.getByRole('button', { name: 'Confirm delete', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Checks', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'No records on this page' })).toBeVisible();
  expect(evidenceReads).toBe(1);
});

test('M3 deep links resume after connection and empty pages keep Previous available', async ({
  page,
}) => {
  await page.goto('/console/checks?page=2');
  await page.getByRole('button', { name: 'Explore sample data' }).click();
  await expect(page.getByRole('heading', { name: 'Checks', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'No records on this page' })).toBeVisible();
  await page.getByRole('button', { name: 'Previous page', exact: true }).click();
  await expect(page.getByRole('link', { name: 'api-health', exact: true })).toBeVisible();
});
