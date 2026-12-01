import { parse } from 'yaml';
import { demoClient } from '../src/api/demo';
import type { DefinitionInput, DefinitionResult } from '../src/api/definitions';
import { expect, fixtureIdentity, signIn, test, type Page } from './support';

test.use({
  baseURL: process.env.ORBITJOB_BROWSER_INSTALLED_URL || 'http://127.0.0.1:4174',
  viewport: { width: 1440, height: 1000 },
});

const namespace = 'work-queue';
const name = 'reconcile-dispatched-batches';
const target = `/api/v1/definitions/jobs/${namespace}/${name}`;

async function openTaskJob(page: Page, denied = false) {
  const demo = demoClient();
  const source = await demo.job('17');
  demo.dispose();
  const state = {
    checks: [] as DefinitionInput[],
    saves: [] as DefinitionInput[],
    reads: [] as string[],
    workflowWrites: 0,
    result: undefined as DefinitionResult | undefined,
    projected: false,
  };
  const job = { ...source, namespace, name, generation: 42, source_kind: 'kubernetes' };
  await page.route('**/api/v1/**', (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.startsWith('/api/v1/auth/')) return route.fallback();
    if (url.pathname === '/api/v1/identity')
      return route.fulfill({ json: { ...fixtureIdentity, workload_namespaces: [namespace] } });
    if (request.method() === 'PUT' && url.pathname === target) {
      const input = request.postDataJSON() as DefinitionInput;
      (input.dry_run ? state.checks : state.saves).push(input);
      if (denied)
        return route.fulfill({
          status: 403,
          json: { error: { code: 'FORBIDDEN', message: 'Job authoring is unavailable.' } },
        });
      const result: DefinitionResult = {
        kind: 'jobs',
        name,
        namespace,
        generation: job.generation,
        resource_version: '23',
        uid: job.source_uid,
        spec_json: input.spec_json,
        manifest_digest: 'checked-task-job',
        request_id: input.request_id,
        last_request_id: input.dry_run ? '' : input.request_id,
        last_manifest_digest: input.dry_run ? '' : 'checked-task-job',
        state: input.dry_run ? 'validated' : 'accepted',
      };
      if (input.dry_run) return route.fulfill({ json: result });
      state.result = result;
      return route.fulfill({
        status: 502,
        json: { error: { code: 'SERVER_ERROR', message: 'The response was lost.' } },
      });
    }
    if (url.pathname.startsWith(target + '/operations/')) {
      const requestID = url.pathname.split('/').at(-1);
      if (requestID) state.reads.push(requestID);
      return route.fulfill({
        json: {
          request_id: requestID,
          kind: 'jobs',
          namespace,
          name,
          state: 'accepted',
          result: state.result,
        },
      });
    }
    if (url.pathname === '/api/v1/jobs')
      return route.fulfill({
        json: { items: state.result ? [{ ...job, generation: state.projected ? 42 : 41 }] : [] },
      });
    if (request.method() === 'PUT' && url.pathname.startsWith('/api/v1/definitions/workflows/'))
      state.workflowWrites++;
    return route.fulfill({ json: { items: [] } });
  });
  await page.goto('/console/manifests/workflow');
  await signIn(page);
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('batch-inventory');
  await page.getByRole('tab', { name: 'Tasks', exact: true }).click();
  const taskName = page.getByRole('textbox', { name: 'Task name', exact: true });
  await taskName.fill('inventory');
  await taskName.press('Enter');
  await page.getByRole('button', { name: 'Create job', exact: true }).click();
  const jobDialog = page.getByRole('dialog', { name: 'Create a job for this task' });
  await expect(jobDialog).toContainText(namespace);
  await jobDialog.getByRole('textbox', { name: 'Job name', exact: true }).fill(name);
  const runtime = jobDialog.getByLabel('Runtime', { exact: true });
  await runtime.selectOption('python');
  await expect(jobDialog.getByLabel('Python script', { exact: true })).toHaveValue('');
  await runtime.selectOption('shell');
  await jobDialog.getByLabel('Shell script', { exact: true }).fill("printf 'dispatch reconciled'");
  const reviewJob = jobDialog.getByRole('button', { name: 'Review job', exact: true });
  await expect(reviewJob).toBeInViewport();
  if (!denied)
    await test.info().attach('task-job-form', {
      body: await page.screenshot({ animations: 'disabled' }),
      contentType: 'image/png',
    });
  await reviewJob.click();
  await jobDialog.getByRole('button', { name: 'Check against cluster', exact: true }).click();
  return state;
}

test('a task Job recovers its original save before attaching the exact ready revision', async ({
  page,
}) => {
  const state = await openTaskJob(page);
  await page.getByRole('button', { name: 'Save definition', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm save', exact: true }).click();
  await expect(page.getByText('Save outcome unknown', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Return to workflow', exact: true }).click();
  await expect(page.getByLabel('Referenced Job name', { exact: true })).toHaveValue('');
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', {
      name: 'Jobs',
      exact: true,
    })
    .click();
  const activity = page.locator('details[aria-label="Operation activity"]');
  await activity.locator('summary').click();
  await activity.getByRole('link', { name: 'Return to workflow task', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'Tasks', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.getByRole('button', { name: 'Resume job draft', exact: true }).click();
  const reconcile = page.getByRole('button', { name: 'Check save outcome', exact: true });
  const gettingReady = page.getByText('Saved. Getting ready', { exact: true });
  await expect(reconcile.or(gettingReady)).toBeVisible();
  if (await reconcile.isVisible()) await reconcile.click();
  await expect(page.getByText('Saved. Getting ready', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Use job in task', exact: true })).toHaveCount(0);
  state.projected = true;
  await page.getByRole('button', { name: 'Check readiness again', exact: true }).click();
  await page.getByRole('button', { name: 'Use job in task', exact: true }).click();
  await expect(page.getByLabel('Referenced Job name', { exact: true })).toHaveValue(name);
  expect(state.checks).toHaveLength(1);
  expect(state.saves).toHaveLength(1);
  expect(state.saves[0]).toMatchObject({
    request_id: state.checks[0].request_id,
    expected_uid: '',
    manifest_digest: 'checked-task-job',
  });
  expect(state.reads).toContain(state.saves[0].request_id);
  expect(state.workflowWrites).toBe(0);
  await page.getByRole('tab', { name: 'Advanced YAML', exact: true }).click();
  const yaml = parse(await page.getByLabel('Generated YAML').inputValue());
  expect(yaml.metadata).toMatchObject({ name: 'batch-inventory', namespace });
  expect(yaml.spec.tasks).toEqual([{ name: 'inventory', jobRef: { name } }]);
});

test('a denied task Job check leaves the selected workflow task untouched', async ({ page }) => {
  const state = await openTaskJob(page, true);
  await expect(page.getByRole('alert')).toContainText('Job authoring is unavailable.');
  await expect(page.getByRole('button', { name: 'Save definition', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Return to workflow', exact: true }).click();
  await expect(page.getByLabel('Referenced Job name', { exact: true })).toHaveValue('');
  expect(state.checks).toHaveLength(1);
  expect(state.saves).toHaveLength(0);
  expect(state.workflowWrites).toBe(0);
});

test('reload restores the workflow, the task Job and its unresolved save identity', async ({
  page,
}) => {
  const state = await openTaskJob(page);
  await page.getByRole('button', { name: 'Save definition', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm save', exact: true }).click();
  await expect(page.getByText('Save outcome unknown', { exact: true })).toBeVisible();
  await page.reload();
  const selected = page.getByRole('tab', { name: 'Tasks', exact: true });
  await expect(selected).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByLabel('Task name', { exact: true })).toHaveValue('inventory');
  await page.getByRole('button', { name: 'Resume job draft', exact: true }).click();
  const reconcile = page.getByRole('button', { name: 'Check save outcome', exact: true });
  const waiting = page.getByText('Saved. Getting ready', { exact: true });
  await expect(reconcile.or(waiting)).toBeVisible();
  if (await reconcile.isVisible()) await reconcile.click();
  await expect(waiting).toBeVisible();
  state.projected = true;
  await page.getByRole('button', { name: 'Check readiness again', exact: true }).click();
  await page.getByRole('button', { name: 'Use job in task', exact: true }).click();
  await page.reload();
  await expect(page.getByLabel('Referenced Job name', { exact: true })).toHaveValue(name);
  await expect(page.getByRole('button', { name: 'Resume job draft', exact: true })).toHaveCount(0);
  expect(state.saves).toHaveLength(1);
  expect(state.reads).toContain(state.saves[0].request_id);
});
