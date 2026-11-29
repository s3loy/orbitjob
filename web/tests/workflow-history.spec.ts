import { signIn } from './support';
import { expect, fixtureIdentity, test, type Page } from './support';
import { demoClient } from '../src/api/demo';

type Variant =
  | 'pinned'
  | 'failed-step'
  | 'step-denied'
  | 'legacy'
  | 'missing'
  | 'definition-denied'
  | 'run-denied'
  | 'retired'
  | 'retired-list-denied'
  | 'retired-get-denied'
  | 'retired-limit'
  | 'retired-cached';
async function history(page: Page, variant: Variant) {
  const client = demoClient();
  const definition = await client.workflow('412');
  const run = await client.workflowRun('412', '94');
  client.dispose();
  let historyOpened = false;
  const lookups: number[] = [];
  const currentReads: string[] = [];
  const cancellations: string[] = [];
  const stepAccesses: string[][] = [];
  const current = { ...definition, id: 613, name: 'Renamed current workflow' };
  let retired = variant.startsWith('retired') && variant !== 'retired-cached';
  if (retired) run.phase = 'Running';
  if (variant === 'legacy') {
    delete run.tasks;
    delete run.task_decisions;
    delete run.pinned_revision_available;
    run.steps = run.steps.map((step) => {
      const old = { ...step };
      delete old.task_name;
      return old;
    });
  }
  if (variant === 'missing') {
    run.tasks = null;
    run.pinned_revision_available = false;
  }
  if (variant === 'pinned') {
    run.steps = [{ ...run.steps[0], id: 888, task_name: undefined }, ...run.steps];
    run.snapshot_version = 1;
    run.task_snapshots = Object.fromEntries(
      run
        .tasks!.filter((task) => task.name === 'extract' || task.name === 'publish')
        .map((task) => [
          task.name,
          {
            source_uid: `fixture-${task.name}`,
            revision_id: task.name === 'extract' ? 271 : 275,
            namespace: 'fixture-execution',
            name: task.job_ref,
            image: 'registry.example.invalid/fixture:1',
          },
        ]),
    );
  }
  if (variant === 'failed-step') {
    run.phase = 'Failed';
    run.steps = [{ ...run.steps[0], id: 888, task_name: 'publish', phase: 'Failed' }];
    delete run.task_decisions;
  }
  if (variant === 'step-denied') run.steps = [{ ...run.steps[0], id: 888 }, ...run.steps];
  await page.route('**/api/v1/**', async (route) => {
    if (new URL(route.request().url()).pathname.startsWith('/api/v1/auth/'))
      return route.fallback();
    const url = new URL(route.request().url());
    const path = url.pathname;
    const deny = () =>
      route.fulfill({
        status: 403,
        json: { error: { code: 'FORBIDDEN', message: 'Independent grant denied' } },
      });
    if (path === '/api/v1/identity') {
      const resources = url.searchParams.getAll('resource');
      if (variant === 'step-denied' && url.searchParams.get('action') === 'instance:Get') {
        stepAccesses.push(resources);
        return route.fulfill({
          json: {
            ...fixtureIdentity,
            capabilities: resources.map((resource) => ({
              resource,
              action: 'instance:Get',
              allowed: !resource.endsWith('/888'),
            })),
          },
        });
      }
      return route.fulfill({
        json: {
          ...fixtureIdentity,
        },
      });
    }
    if (path === '/api/v1/workflows') {
      if (retired && historyOpened) {
        const offset = Number(url.searchParams.get('offset'));
        lookups.push(offset);
        if (variant === 'retired-list-denied' || variant === 'retired-cached') return deny();
        const unrelated = Array.from({ length: 20 }, (_, index) => ({
          ...definition,
          id: 1000 + offset + index,
          source_uid: `unrelated-${offset + index}`,
        }));
        return route.fulfill({
          json: { items: offset === 0 || variant === 'retired-limit' ? unrelated : [current] },
        });
      }
      return route.fulfill({ json: { items: [definition] } });
    }
    if (path === '/api/v1/workflows/412') {
      if (retired && historyOpened)
        return route.fulfill({
          status: 404,
          json: { error: { code: 'NOT_FOUND', message: 'The old revision is inactive.' } },
        });
      return variant === 'definition-denied' ? deny() : route.fulfill({ json: definition });
    }
    if (path === '/api/v1/workflows/613') {
      currentReads.push(path);
      return variant === 'retired-get-denied' ? deny() : route.fulfill({ json: current });
    }
    if (path === '/api/v1/workflows/412/runs') return route.fulfill({ json: { items: [run] } });
    if (path === '/api/v1/workflows/412/runs/94') {
      historyOpened = true;
      return variant === 'run-denied' ? deny() : route.fulfill({ json: run });
    }
    if (route.request().method() === 'POST' && path.endsWith('/runs/94/cancel')) {
      cancellations.push(path);
      return path === '/api/v1/workflows/613/runs/94/cancel'
        ? route.fulfill({
            json: {
              name: current.name,
              namespace: current.namespace,
              occurrence_key: run.occurrence_key,
              phase: 'CancelRequested',
            },
          })
        : route.fulfill({
            status: 404,
            json: { error: { code: 'NOT_FOUND', message: 'Inactive revision' } },
          });
    }
    return route.fulfill({ json: { items: [] } });
  });
  await page.goto('/console/');
  await signIn(page, 'fixture_not_a_real_credential');
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'Workflows', exact: true })
    .click();
  await page.getByRole('link', { name: definition.name, exact: true }).click();
  await page.getByRole('tab', { name: 'Runs', exact: true }).click();
  await page.getByRole('link', { name: '#94', exact: true }).click();
  return {
    lookups,
    currentReads,
    cancellations,
    stepAccesses,
    retireDefinition: () => {
      retired = true;
    },
  };
}
async function revealRunContext(page: Page) {
  const context = page.locator('details[aria-label="Current workflow definition context"]');
  await context.locator(':scope > summary').click();
  return context;
}

test('a failed historical workflow opens the failed step evidence and the current workflow', async ({
  page,
}) => {
  await history(page, 'failed-step');
  const task = page.getByRole('region', { name: 'Selected pinned task', exact: true });
  await expect(task.getByRole('heading', { name: 'publish', exact: true })).toBeVisible();
  await expect(task.getByRole('link', { name: 'Step #888 logs and attempts' })).toHaveAttribute(
    'href',
    '/console/runs/888',
  );
  await expect(page.getByText('Pinned revision #398', { exact: true })).toBeVisible();
  const current = page.getByRole('link', { name: 'Open current workflow', exact: true });
  await expect(current).toHaveAttribute('href', '/console/workflows/412');
  await current.click();
  await expect(page.getByRole('link', { name: 'Edit definition', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to Workflow run', exact: true })).toBeVisible();
});

test('a denied step stays in the pinned task and ledger without a detail link', async ({
  page,
}) => {
  const { stepAccesses } = await history(page, 'step-denied');
  const task = page.getByRole('region', { name: 'Selected pinned task' });
  const ledger = page.getByRole('table').filter({
    has: page.getByRole('columnheader', { name: 'Step run', exact: true }),
  });
  await expect(task.getByText('Run read access required', { exact: true })).toBeVisible();
  await expect(task.getByRole('link', { name: 'Step #888 logs and attempts' })).toHaveCount(0);
  await expect(task.getByRole('link', { name: 'Step #1040 logs and attempts' })).toBeVisible();
  await expect(ledger.getByText('Run read access required', { exact: true })).toBeVisible();
  await expect(ledger.getByRole('link', { name: '#888', exact: true })).toHaveCount(0);
  await expect(ledger.getByRole('link', { name: '#1040', exact: true })).toBeVisible();
  expect(stepAccesses).toHaveLength(1);
  expect(stepAccesses[0].filter((resource) => resource.endsWith(':instance/888'))).toHaveLength(1);
});

test('pinned history retains old DAG, skip evidence and exact task mapping', async ({ page }) => {
  await history(page, 'pinned');
  const pinned = page.getByRole('region', { name: 'Pinned workflow history' });
  const selected = pinned.getByRole('region', { name: 'Selected pinned task' });
  await expect(pinned.getByRole('group', { name: 'Pinned revision tasks' })).toBeVisible();
  await expect(pinned.getByText('Revision #398', { exact: true })).toBeVisible();
  await expect(pinned.getByRole('button', { name: /reconcile/ })).toHaveCount(0);
  const defaultTask = await selected.getByRole('heading').innerText();
  const staleLink = new URL(page.url());
  staleLink.searchParams.set('workspace', fixtureIdentity.tenant_id);
  staleLink.searchParams.set('task', 'reconcile');
  await page.goto(staleLink.href);
  await expect(selected.getByRole('heading')).toHaveText(defaultTask);
  await pinned.getByRole('button', { name: /publish billing-publish-v2/ }).click();
  await expect(page).toHaveURL(/task=publish/);
  expect(new URL(page.url()).searchParams.get('workspace')).toBe(fixtureIdentity.tenant_id);
  await page.reload();
  await expect(selected.getByRole('heading')).toHaveText('publish');
  await expect(selected).toContainText('Skipped (fail_fast)');
  const pinnedJob = selected.locator('div.fact-pair').filter({
    has: page.getByText('Pinned Job revision', { exact: true }),
  });
  await expect(pinnedJob.locator('dd')).toHaveText('#275');
  await expect(selected).toContainText('No execution recorded for this task');
  const validate = selected.getByRole('link', { name: 'validate', exact: true });
  await expect(
    selected
      .getByRole('listitem')
      .filter({ has: page.getByRole('link', { name: 'validate', exact: true }) }),
  ).toContainText('Skipped (fail_fast)');
  await validate.click();
  await expect(selected.getByRole('heading')).toHaveText('validate');
  await expect(pinnedJob.locator('dd')).toHaveText('Not recorded');
  expect(new URL(page.url()).searchParams.get('workspace')).toBe(fixtureIdentity.tenant_id);
  const extract = selected.getByRole('link', { name: 'extract', exact: true });
  await expect(
    selected
      .getByRole('listitem')
      .filter({ has: page.getByRole('link', { name: 'extract', exact: true }) }),
  ).toContainText('Failed');
  await extract.click();
  await expect(selected.getByRole('heading')).toHaveText('extract');
  await expect(pinnedJob.locator('dd')).toHaveText('#271');
  await expect(selected.getByRole('link', { name: 'Step #1040 logs and attempts' })).toBeVisible();
  await expect(
    page.getByRole('row').filter({ has: page.getByRole('link', { name: '#888', exact: true }) }),
  ).toContainText('Not recorded');
  await expect(
    page.getByRole('row').filter({ has: page.getByRole('link', { name: '#1040', exact: true }) }),
  ).toContainText('extract');
  const context = await revealRunContext(page);
  await expect(context.getByRole('link', { name: 'Revision #412', exact: true })).toBeVisible();
});
for (const variant of ['legacy', 'missing'] as const)
  test(`${variant} history stays readable without current-DAG substitution`, async ({ page }) => {
    await history(page, variant);
    await expect(page.getByText('Pinned task graph unavailable', { exact: true })).toBeVisible();
    await expect(page.getByRole('group', { name: 'Pinned revision tasks' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: '#1040', exact: true })).toBeVisible();
    if (variant === 'legacy') await page.getByText('Task decisions', { exact: true }).click();
    await expect(
      page.getByText(
        variant === 'legacy'
          ? 'Skip decisions are unavailable for this run.'
          : 'The pinned revision could not be loaded.',
        { exact: false },
      ),
    ).toBeVisible();
  });
test('independent current-definition denial does not hide recorded pinned history', async ({
  page,
}) => {
  await history(page, 'definition-denied');
  await expect(page.getByRole('group', { name: 'Pinned revision tasks' })).toBeVisible();
  await expect(
    page.getByText('The current definition is unavailable.', { exact: false }),
  ).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});
test('workflow run denial does not show a current graph as historical evidence', async ({
  page,
}) => {
  await history(page, 'run-denied');
  await expect(page.getByRole('alert')).toContainText('Permission required');
  await expect(page.getByRole('group', { name: 'Pinned revision tasks' })).toHaveCount(0);
});

test('retired parent resolves the current definition by exact source UID across authorized pages', async ({
  page,
}) => {
  const { lookups, currentReads, cancellations } = await history(page, 'retired');
  const pinned = page.getByRole('region', { name: 'Pinned workflow history' });
  const context = await revealRunContext(page);
  await expect(pinned.getByText('Revision #398', { exact: true })).toBeVisible();
  await expect(pinned.getByRole('group', { name: 'Pinned revision tasks' })).toBeVisible();
  await expect(context.getByRole('link', { name: 'Revision #613', exact: true })).toHaveAttribute(
    'href',
    '/console/workflows/613',
  );
  await expect(context).toContainText('Renamed current workflow');
  await expect(context.getByRole('link', { name: 'Revision #412', exact: true })).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(lookups).toEqual([0, 20]);
  expect(currentReads).toEqual(['/api/v1/workflows/613']);
  await page.getByRole('button', { name: 'Request cancel', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm cancel request', exact: true }).click();
  await expect(
    page.getByText('Cancel request accepted. The observed workflow phase determines the outcome.', {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Review workflow run #94', exact: true, includeHidden: true }),
  ).toHaveAttribute('href', '/console/workflows/412/runs/94');
  expect(cancellations).toEqual(['/api/v1/workflows/613/runs/94/cancel']);
});

for (const variant of ['retired-list-denied', 'retired-get-denied', 'retired-limit'] as const)
  test(`${variant} keeps pinned history readable without a dead current-definition link`, async ({
    page,
  }) => {
    const { lookups, currentReads } = await history(page, variant);
    const context = await revealRunContext(page);
    await expect(page.getByRole('group', { name: 'Pinned revision tasks' })).toBeVisible();
    await expect(page.getByRole('link', { name: '#1040', exact: true })).toBeVisible();
    await expect(
      page.getByText('The current definition is unavailable.', { exact: false }),
    ).toBeVisible();
    await expect(context).toContainText('at most 200 workflows available to your account');
    await expect(page.getByRole('link', { name: 'Browse workflows', exact: true })).toHaveAttribute(
      'href',
      '/console/workflows',
    );
    await expect(
      context.getByRole('link', { name: /Revision|Open current definition/, includeHidden: true }),
    ).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Request cancel', exact: true })).toBeDisabled();
    expect(lookups).toEqual(
      variant === 'retired-limit'
        ? Array.from({ length: 10 }, (_, i) => i * 20)
        : variant === 'retired-get-denied'
          ? [0, 20]
          : [0],
    );
    expect(currentReads).toHaveLength(variant === 'retired-get-denied' ? 1 : 0);
  });

test('a stale successful current definition is hidden when its replacement lookup is denied', async ({
  page,
}) => {
  await page.clock.install();
  const { retireDefinition, lookups } = await history(page, 'retired-cached');
  const context = await revealRunContext(page);
  await expect(context.getByRole('link', { name: 'Revision #412', exact: true })).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'Jobs', exact: true })
    .click();
  await expect(page).toHaveURL(/\/console\/jobs$/);
  retireDefinition();
  // Expire the application's 10-second query freshness without a real-time wait.
  await page.clock.fastForward(10_001);
  await page.goBack();
  await expect(page).toHaveURL(/\/console\/workflows\/412\/runs\/94$/);
  await revealRunContext(page);
  await expect(
    page.getByText('The current definition is unavailable.', { exact: false }),
  ).toBeVisible();
  await expect(
    context.getByRole('link', { name: /Revision|Open current definition/, includeHidden: true }),
  ).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Pinned revision tasks' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(lookups).toEqual([0]);
});
