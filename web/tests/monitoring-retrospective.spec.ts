import { signIn } from './support';
import { expect, test } from './support';
import { demoClient } from '../src/api/demo';

test('Scheduling labels and every related-record return retain the original context', async ({
  page,
}) => {
  await page.goto('/console/');
  await page.getByRole('button', { name: 'Explore sample data' }).click();
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  await nav.getByRole('link', { name: 'Checks', exact: true }).click();
  await expect(page.getByRole('columnheader', { name: 'Scheduling', exact: true })).toBeVisible();
  await expect(page.getByRole('row', { name: /gateway-health/ })).toContainText('Not scheduled');
  await page.getByRole('link', { name: 'gateway-health', exact: true }).click();
  await page.getByRole('tab', { name: 'Configuration', exact: true }).click();
  await expect(
    page.locator('.fact-pair').filter({ has: page.locator('dt', { hasText: /^Next scheduled$/ }) }),
  ).toHaveText('Next scheduledNot scheduled');
  await nav.getByRole('link', { name: 'Checks', exact: true }).click();
  await page.getByLabel('Search records').fill('api');
  await page.getByRole('link', { name: 'api-health', exact: true }).click();
  await page.getByRole('link', { name: 'Back to Checks', exact: true }).click();
  await expect(page.getByLabel('Search records')).toHaveValue('api');
  await page.getByRole('link', { name: 'api-health', exact: true }).click();
  await nav.getByRole('link', { name: 'Checks', exact: true }).click();
  await expect(page.getByLabel('Search records')).toHaveValue('api');

  await nav.getByRole('link', { name: 'SLOs', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Service objectives', exact: true }),
  ).toBeVisible();
  await page.getByLabel('Search records').fill('API');
  await page.getByRole('link', { name: 'Payments API availability', exact: true }).click();
  await page.getByRole('tab', { name: 'History', exact: true }).click();
  await page.getByRole('link', { name: 'SLI #11', exact: true }).first().click();
  await page.getByRole('link', { name: 'api-health', exact: true }).click();
  await page.getByRole('combobox', { name: 'Result status', exact: true }).click();
  await page.getByRole('option', { name: 'Failed', exact: true }).click();
  await page.getByRole('link', { name: '#701', exact: true }).click();
  // The related Check link has the same recovery behavior as explicit Back.
  await page.getByRole('link', { name: 'Check #1', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Result status' })).toHaveText('Failed');
  await page.getByRole('link', { name: 'Back to SLI', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Payments API readiness', exact: true }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Back to Objective', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'History', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.getByRole('link', { name: 'Back to Objectives', exact: true }).click();
  await expect(page.getByLabel('Search records')).toHaveValue('API');
});

test('Failed SLI preflight keeps a retryable draft; an uncertain POST blocks duplicate submission', async ({
  page,
}) => {
  const fixture = demoClient();
  let preflights = 0;
  let writes = 0;
  await page.route('**/api/v1/**', async (route) => {
    if (new URL(route.request().url()).pathname.startsWith('/api/v1/auth/'))
      return route.fallback();
    if (new URL(route.request().url()).pathname === '/api/v1/identity') return route.fallback();
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/v1/slis/11') {
      preflights++;
      if (preflights === 1)
        return route.fulfill({
          status: 503,
          json: { error: { code: 'INTERNAL', message: 'Preflight unavailable' } },
        });
      return route.fulfill({ json: await fixture.sli('11') });
    }
    if (path === '/api/v1/slos' && route.request().method() === 'POST') {
      writes++;
      return route.fulfill({
        status: 503,
        json: { error: { code: 'INTERNAL', message: 'Creation outcome unknown' } },
      });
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
  await page.getByLabel('Name', { exact: true }).fill('retained-draft');
  await page.getByText('Enter indicator ID manually', { exact: true }).click();
  await page.getByLabel('SLI ID', { exact: true }).fill('11');
  const create = page.getByRole('button', { name: 'Create SLO', exact: true });
  await create.click();
  await expect(page.getByRole('alert')).toContainText('Preflight unavailable');
  await expect(create).toBeEnabled();
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('retained-draft');
  const unconfirmed = page.getByRole('region', { name: 'Unconfirmed monitoring creation' });
  await expect(unconfirmed).toHaveCount(0);
  expect(writes).toBe(0);
  await create.click();
  await expect(page.getByRole('alert')).toContainText('Creation outcome unknown');
  await expect(create).toBeDisabled();
  await expect(unconfirmed).toContainText('retained-draft');
  expect(writes).toBe(1);
});

test('a Check creation with a lost response stays locked after reload and finds the submitted name', async ({
  page,
}) => {
  const fixture = demoClient();
  const name = 'recover-the-check';
  const check = { ...(await fixture.check('1')), name };
  fixture.dispose();
  let writes = 0;
  await page.route('**/api/v1/checks*', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname !== '/api/v1/checks') return route.fallback();
    if (route.request().method() === 'POST') {
      writes++;
      return route.abort('connectionreset');
    }
    return route.fulfill({
      json: {
        items:
          writes && url.searchParams.get('search') === name && !url.searchParams.get('status')
            ? [check]
            : [],
      },
    });
  });
  await page.goto('/console/checks?search=older-check&status=paused');
  await signIn(page);
  const newCheck = page.getByRole('button', { name: 'New check', exact: true });
  await newCheck.click();
  await page.getByLabel('Name', { exact: true }).fill(name);
  await page.getByLabel('URL', { exact: true }).fill('http://check.test/healthz');
  await page.getByRole('button', { name: 'Create check', exact: true }).click();
  await expect(page.getByText('Creation was not confirmed for', { exact: false })).toBeVisible();
  await page.reload();
  await newCheck.click();
  const unconfirmed = page.getByRole('region', { name: 'Unconfirmed monitoring creation' });
  await expect(unconfirmed).toContainText(name);
  await expect(page.getByRole('button', { name: 'Create check', exact: true })).toBeDisabled();
  await unconfirmed.getByRole('button', { name: 'Find submitted name' }).click();
  await expect(page.getByLabel('Search records')).toHaveValue(name);
  await expect(page.getByRole('link', { name, exact: true })).toBeVisible();
  await newCheck.click();
  await expect(unconfirmed).toContainText(name);
  expect(writes).toBe(1);
});

test('Denied related definitions retain a return path and at-risk budgets use the warning state', async ({
  page,
}) => {
  const fixture = demoClient();
  let sourceReads = 0;
  await page.route('**/api/v1/**', async (route) => {
    if (new URL(route.request().url()).pathname.startsWith('/api/v1/auth/'))
      return route.fallback();
    if (new URL(route.request().url()).pathname === '/api/v1/identity') return route.fallback();
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/v1/slos') return route.fulfill({ json: { items: await fixture.slos() } });
    if (path === '/api/v1/slos/21') return route.fulfill({ json: await fixture.slo('21') });
    if (path === '/api/v1/slos/21/budget')
      return route.fulfill({ json: { ...(await fixture.budget('21')), status: 'at_risk' } });
    if (path === '/api/v1/slis/11') return route.fulfill({ json: await fixture.sli('11') });
    if (path === '/api/v1/checks/1') {
      if (++sourceReads === 1) return route.fulfill({ json: await fixture.check('1') });
      return route.fulfill({
        status: 403,
        json: { error: { code: 'FORBIDDEN', message: 'Source definition unavailable' } },
      });
    }
    return route.fulfill({ json: { items: [] } });
  });
  await page.goto('/console/');
  await signIn(page, 'otj_fixture_test_key');
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'SLOs', exact: true })
    .click();
  await page.getByRole('link', { name: 'Payments API availability', exact: true }).click();
  await expect(
    page.getByRole('region', { name: 'Current error budget' }).locator('.phase-label'),
  ).toHaveClass(/warning/);
  await page.getByRole('link', { name: 'SLI #11', exact: true }).first().click();
  await page.getByRole('link', { name: 'api-health', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Permission required');
  expect(sourceReads).toBeGreaterThanOrEqual(2);
  await page.getByRole('link', { name: 'Back to SLI', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Payments API readiness', exact: true }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Back to Objective', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Payments API availability', exact: true }),
  ).toBeVisible();
});

test('a burn alert leads to recorded budget state even when the allowed events are zero', async ({
  page,
}, testInfo) => {
  const fixture = demoClient();
  const objective = await fixture.slo('23');
  const alert = { ...(await fixture.alert('31')), id: 91, slo_id: objective.id, burn_rate: 999999 };
  fixture.dispose();
  const exhausted = {
    window_start: '2026-11-26T12:00:00Z',
    window_end: '2026-11-26T13:00:00Z',
    budget_total: 0,
    budget_consumed: 1,
    budget_remaining: -1,
    burn_rate: 999999,
    status: 'exhausted',
  };
  const history = [
    exhausted,
    {
      ...exhausted,
      window_start: '2026-11-26T11:00:00Z',
      window_end: exhausted.window_start,
      budget_consumed: 0,
      budget_remaining: 0,
      burn_rate: 0,
      status: 'unevaluated',
    },
    {
      ...exhausted,
      window_start: '2026-11-26T10:00:00Z',
      window_end: '2026-11-26T11:00:00Z',
      budget_consumed: 0,
      budget_remaining: 0,
      burn_rate: 0,
      status: 'healthy',
    },
  ];
  await page.route('**/api/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.startsWith('/api/v1/auth/') || path === '/api/v1/identity') return route.fallback();
    if (path === '/api/v1/slo-alerts/91') return route.fulfill({ json: alert });
    if (path === '/api/v1/slos/23') return route.fulfill({ json: objective });
    if (path === '/api/v1/slos/23/budget') return route.fulfill({ json: exhausted });
    if (path === '/api/v1/slos/23/budgets') return route.fulfill({ json: { items: history } });
    return route.fulfill({ json: { items: [] } });
  });
  await page.goto('/console/slo-alerts/91');
  await signIn(page);
  const alertDetails = page.getByRole('region', { name: 'Alert details' });
  await expect(alertDetails).toContainText('Fast burn');
  await page.screenshot({ path: testInfo.outputPath('alert.png') });
  await expect.soft(alertDetails.getByText('At reporting limit', { exact: true })).toBeVisible();
  await alertDetails.getByRole('link', { name: 'SLO #23', exact: true }).click();
  const currentBudget = page.getByRole('region', { name: 'Current error budget' });
  await expect(currentBudget.getByRole('heading', { name: 'Zero allowance' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('current-budget.png') });
  await expect.soft(currentBudget.getByText('Exhausted', { exact: true })).toBeVisible();
  await expect(currentBudget.getByText('Not comparable', { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'History', exact: true }).click();
  const historyTable = page.getByRole('table');
  await expect(historyTable.getByRole('row')).toHaveCount(4);
  await page.screenshot({ path: testInfo.outputPath('history.png') });
  const stateCells = historyTable.locator('tbody td[data-label="State"]');
  await expect(stateCells).toHaveText(['Exhausted', 'Unevaluated', 'Healthy']);
  await page.getByRole('link', { name: 'Back to Alert', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Alert #91', exact: true })).toBeVisible();
});

test('Missing direct result links name their fallback collection accurately', async ({ page }) => {
  await page.goto('/console/check-results/9999');
  await page.getByRole('button', { name: 'Explore sample data' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByRole('link', { name: 'Back to Checks', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Checks', exact: true })).toBeVisible();
});
