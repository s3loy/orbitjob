import { parse as parseJSON } from 'lossless-json';
import { parse as parseYAML, stringify as stringifyYAML } from 'yaml';
import type { DefinitionInput } from '../src/api/definitions';
import { expect, fixtureIdentity, signIn, test, type Page } from './support';

async function drag(
  page: Page,
  source: { x: number; y: number },
  target: { x: number; y: number },
) {
  await page.mouse.move(source.x, source.y);
  await page.mouse.down();
  await page.mouse.move(target.x, target.y, { steps: 10 });
  await page.mouse.up();
}

test.use({ viewport: { width: 1440, height: 900 } });

test('desktop canvas moves tasks and writes valid dependency edges to the new workflow draft', async ({
  page,
}) => {
  await page.goto('/console/manifests/workflow');
  await page.getByRole('button', { name: 'Explore sample data' }).click();
  await page.getByRole('tab', { name: 'Tasks', exact: true }).click();
  const graph = page.getByRole('region', { name: 'Workflow graph', exact: true });
  const source = graph.getByRole('button', { name: 'extract', exact: true });
  const node = (await source.boundingBox())!;
  await drag(page, { x: node.x + 40, y: node.y + 28 }, { x: node.x + 60, y: node.y + 65 });
  expect((await source.boundingBox())!.y).toBeCloseTo(node.y + 37, 0);
  await page.getByRole('tab', { name: 'Configuration', exact: true }).click();
  await page.getByRole('tab', { name: 'Tasks', exact: true }).click();
  expect((await source.boundingBox())!.y).toBeCloseTo(node.y + 37, 0);
  await page.getByRole('button', { name: 'Reset layout', exact: true }).click();
  expect((await source.boundingBox())!.y).toBeCloseTo(node.y, 0);

  const publish = graph.getByRole('button', { name: 'Connect from publish', exact: true });
  await publish.focus();
  await page.keyboard.press('Enter');
  await graph.getByRole('button', { name: 'Connect to extract', exact: true }).click();
  await expect(graph.getByRole('status')).toHaveText(
    'This connection would create a dependency cycle.',
  );

  await graph.getByRole('button', { name: 'publish', exact: true }).click();
  const field = page.getByRole('textbox', { name: 'Dependencies', exact: true });
  await expect(field).toHaveValue('extract');
  await page.getByRole('button', { name: 'Remove dependency extract', exact: true }).click();
  await expect(field).toHaveValue('');
  await expect(
    page.getByText('Each rule needs an upstream dependency.', { exact: false }),
  ).toBeVisible();

  const output = (await graph
    .getByRole('button', { name: 'Connect from extract', exact: true })
    .boundingBox())!;
  const target = (await graph.getByRole('button', { name: 'publish', exact: true }).boundingBox())!;
  await drag(
    page,
    { x: output.x + output.width / 2, y: output.y + output.height / 2 },
    { x: target.x + 22, y: target.y + target.height / 2 },
  );
  await expect(graph.getByRole('status')).toHaveText('Connected extract to publish.');
  await expect(field).toHaveValue('extract');
  await expect(graph.locator('svg path[marker-end]')).toHaveCount(1);

  await page.getByRole('tab', { name: 'Advanced YAML', exact: true }).click();
  const spec = parseYAML(await page.getByLabel('Generated YAML').inputValue()).spec;
  expect(spec.tasks[1].dependsOn).toEqual(['extract']);
  expect(spec.tasks[1].condition.rules[0].task).toBe('extract');
  expect(spec.tasks[0]).not.toHaveProperty('position');
});

test('editing a saved workflow runs the shared task form and preserves exact condition operands', async ({
  page,
}) => {
  await page.goto('/console/workflows/412');
  await page.getByRole('button', { name: 'Explore sample data' }).click();
  await page.getByRole('link', { name: 'Edit definition', exact: true }).click();
  const graph = page.getByRole('region', { name: 'Workflow graph', exact: true });
  await graph.getByRole('button', { name: 'publish', exact: true }).click();
  await page.getByRole('combobox', { name: 'Rule 1 field', exact: true }).click();
  await page.getByRole('option', { name: 'Attempts', exact: true }).click();
  await page
    .getByRole('textbox', { name: 'Rule 1 value', exact: true })
    .fill('9223372036854775807');

  await graph.getByRole('button', { name: 'validate', exact: true }).click();
  const taskName = page.getByRole('textbox', { name: 'Task name', exact: true });
  await taskName.fill('validate-invoice');
  await taskName.press('Enter');
  await graph.getByRole('button', { name: 'publish', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Dependencies', exact: true })).toHaveValue(
    'validate-invoice,reconcile',
  );

  await page.getByText('Advanced spec JSON', { exact: true }).click();
  const spec = parseJSON(await page.getByLabel('Definition spec JSON').inputValue()) as {
    tasks: { name: string; condition?: { rules: { task: string; number: unknown }[] } }[];
  };
  const condition = spec.tasks.find((task) => task.name === 'publish')!.condition!;
  expect(condition.rules[0].task).toBe('validate-invoice');
  expect(String(condition.rules[0].number)).toBe('9223372036854775807');
  await page.getByRole('button', { name: 'Check sample definition', exact: true }).click();
  await graph.getByRole('button', { name: 'validate-invoice', exact: true }).click();
  await taskName.fill('publish');
  await page.getByRole('button', { name: 'Save definition', exact: true }).click();
  await expect(taskName).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByRole('button', { name: 'Confirm save', exact: true })).toHaveCount(0);
  await taskName.fill('validate-invoice');
  await taskName.press('Enter');
  await page.getByRole('button', { name: 'Save definition', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm save', exact: true }).click();
  await expect(page.getByText('Saved for this session.', { exact: true })).toBeVisible();
});

test.describe('signed-in Workflow editor', () => {
  test.use({ baseURL: process.env.ORBITJOB_BROWSER_INSTALLED_URL || 'http://127.0.0.1:4174' });

  test('the Workflow review identifies shared Job references without predicting execution', async ({
    page,
  }) => {
    const namespace = 'workflow-review';
    const name = 'branch-audit';
    const spec = {
      schedule: '',
      timeoutSeconds: 120,
      tasks: [
        { name: 'prepare', jobRef: { name: 'prepare-job' } },
        ...['audit', 'verify'].map((task) => ({
          name: task,
          jobRef: { name: 'shared-check' },
          dependsOn: ['prepare'],
          condition: {
            type: 'all',
            rules: [{ task: 'prepare', field: 'phase', operator: 'eq', values: ['Succeeded'] }],
          },
        })),
      ],
    };
    await page.route(
      (url) => url.pathname === `/api/v1/definitions/workflows/${namespace}/${name}`,
      (route) =>
        route.fulfill({
          json: {
            kind: 'workflows',
            namespace,
            name,
            uid: 'review-uid',
            resource_version: '7',
            generation: 1,
            spec_json: JSON.stringify(spec),
            manifest_digest: 'review-version',
            last_request_id: '',
            last_manifest_digest: '',
          },
        }),
    );
    await page.goto(`/console/definitions/workflows?namespace=${namespace}&name=${name}`);
    await signIn(page);
    const summary = page.getByRole('region', { name: 'Jobs referenced by multiple tasks' });
    await expect(summary.getByRole('listitem')).toHaveText(/shared-check\s*audit, verify/);
    await expect(
      page.getByText('Starts after prepare, if its conditions are met', { exact: true }),
    ).toHaveCount(2);
    const graph = page.getByRole('region', { name: 'Workflow graph' });
    await graph.getByRole('button', { name: 'verify', exact: true }).click();
    await page.getByLabel('Referenced Job name', { exact: true }).fill('separate-check');
    await expect(summary).toHaveCount(0);
    await expect(
      page.getByText('Starts after prepare, if its conditions are met', { exact: true }),
    ).toHaveCount(2);
    await expect(page.getByRole('button', { name: 'Save definition', exact: true })).toBeDisabled();
  });

  test('a failed cluster check focuses the named task reference for correction', async ({
    page,
  }) => {
    const namespace = 'workflow-check';
    const name = 'author-review';
    const tasks = [
      { name: 'prepare', jobRef: { name: 'prepare-job' } },
      { name: 'deliver', jobRef: { name: 'missing-job' }, dependsOn: ['prepare'] },
    ];
    const checks: DefinitionInput[] = [];
    await page.route('**/api/v1/**', (route) => {
      const request = route.request();
      const { pathname } = new URL(request.url());
      if (pathname.startsWith('/api/v1/auth/')) return route.fallback();
      if (pathname === '/api/v1/identity')
        return route.fulfill({ json: { ...fixtureIdentity, workload_namespaces: [namespace] } });
      if (pathname !== `/api/v1/definitions/workflows/${namespace}/${name}`)
        return route.fulfill({ json: { items: [] } });
      const body = request.postDataJSON() as DefinitionInput;
      checks.push(body);
      if (checks.length === 1)
        return route.fulfill({
          status: 400,
          json: {
            error: {
              code: 'VALIDATION_ERROR',
              field: 'spec.tasks[1].jobRef.name',
              message: 'ScheduledJob is unavailable in the execution namespace.',
            },
          },
        });
      return route.fulfill({
        json: {
          kind: 'workflows',
          name,
          namespace,
          uid: '',
          resource_version: '',
          generation: 0,
          spec_json: body.spec_json,
          manifest_digest: 'checked-spec',
          last_request_id: '',
          last_manifest_digest: '',
          request_id: body.request_id,
          state: 'validated',
        },
      });
    });
    await page.goto('/console/manifests/workflow');
    await signIn(page);
    await page.getByRole('tab', { name: 'Advanced YAML', exact: true }).click();
    await page.getByLabel('Generated YAML', { exact: true }).fill(
      stringifyYAML({
        apiVersion: 'workloads.orbitjob.io/v1alpha1',
        kind: 'WorkflowJob',
        metadata: { name, namespace },
        spec: { schedule: '', concurrencyPolicy: 'Forbid', timeoutSeconds: 120, tasks },
      }),
    );
    await page.getByRole('button', { name: 'Import YAML into form', exact: true }).click();
    await expect(page.getByText('YAML imported.', { exact: true })).toBeVisible();
    const review = page.getByRole('button', { name: 'Review and save', exact: true });
    const check = page.getByRole('button', { name: 'Check against cluster', exact: true });
    await review.click();
    await check.click();
    await expect(page.getByRole('button', { name: 'Save definition', exact: true })).toBeDisabled();
    await page.getByRole('button', { name: 'Edit Job reference for deliver', exact: true }).click();
    await expect(page.getByRole('tab', { name: 'Tasks', exact: true })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.getByLabel('Task name', { exact: true })).toHaveValue('deliver');
    const reference = page.getByLabel('Referenced Job name', { exact: true });
    await expect(reference).toBeFocused();
    await expect(reference).toHaveValue('missing-job');
    await reference.fill('deliver-job');
    await review.click();
    await expect(
      page.getByRole('button', { name: 'Edit Job reference for deliver', exact: true }),
    ).toHaveCount(0);
    await check.click();
    await expect(
      page.getByText('Checked against the cluster. Your changes have not been saved.', {
        exact: true,
      }),
    ).toBeVisible();
    expect(checks.map((request) => request.dry_run)).toEqual([true, true]);
    expect(JSON.parse(checks[1].spec_json).tasks).toEqual([
      tasks[0],
      { ...tasks[1], jobRef: { name: 'deliver-job' } },
    ]);
  });

  test('a rejected name preserves the graph until a unique rename and saves both downstream references', async ({
    page,
  }) => {
    const namespace = 'lan-batch';
    const name = 'shift-dag-rename-1127';
    const source = 'inspect-delivery';
    const downstream = 'verify-delivery';
    const last = 'record-handoff';
    const renamed = 'validated-batch-input';
    const rule = (task: string) => ({
      type: 'all',
      rules: [{ task, field: 'phase', operator: 'eq', values: ['Succeeded'] }],
    });
    const tasks = [
      { name: source, jobRef: { name: 'shift-input-audit-1127' } },
      {
        name: downstream,
        jobRef: { name: 'shift-delivery-audit-1127' },
        dependsOn: [source],
        condition: rule(source),
      },
      {
        name: last,
        jobRef: { name: 'shift-delivery-audit-1127' },
        dependsOn: [source, downstream],
        condition: rule(downstream),
      },
    ];
    const spec = {
      schedule: '',
      timeZone: 'UTC',
      concurrencyPolicy: 'Forbid',
      failPolicy: 'Continue',
      timeoutSeconds: 120,
      tasks,
    };
    const endpoint = `/api/v1/definitions/workflows/${namespace}/${name}`;
    const requests: DefinitionInput[] = [];
    await page.route('**/api/v1/**', (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.pathname.startsWith('/api/v1/auth/')) return route.fallback();
      if (url.pathname === '/api/v1/identity')
        return route.fulfill({ json: { ...fixtureIdentity, workload_namespaces: [namespace] } });
      if (url.pathname === endpoint && request.method() === 'PUT') {
        const body = request.postDataJSON() as DefinitionInput;
        requests.push(body);
        return route.fulfill({
          json: {
            kind: 'workflows',
            name,
            namespace,
            uid: 'controlled-workflow-uid',
            resource_version: body.dry_run ? '7' : '8',
            generation: 1,
            spec_json: body.spec_json,
            manifest_digest: 'rename-reviewed-digest',
            last_request_id: body.dry_run ? '' : body.request_id,
            last_manifest_digest: body.dry_run ? '' : 'rename-reviewed-digest',
            request_id: body.request_id,
            state: body.dry_run ? 'validated' : 'accepted',
          },
        });
      }
      return route.fulfill({ json: { items: [] } });
    });
    await page.goto('/console/manifests/workflow');
    await signIn(page);
    const advanced = page.getByRole('tab', { name: 'Advanced YAML', exact: true });
    const tasksTab = page.getByRole('tab', { name: 'Tasks', exact: true });
    const yaml = page.getByLabel('Generated YAML', { exact: true });
    await advanced.click();
    await yaml.fill(
      stringifyYAML({
        apiVersion: 'workloads.orbitjob.io/v1alpha1',
        kind: 'WorkflowJob',
        metadata: { name, namespace },
        spec,
      }),
    );
    await page.getByRole('button', { name: 'Import YAML into form', exact: true }).click();
    await expect(page.getByText('YAML imported.', { exact: true })).toBeVisible();
    await tasksTab.click();
    const graph = page.getByRole('region', { name: 'Workflow graph' });
    const handoff = graph.getByRole('button', { name: last, exact: true });
    const position = (await handoff.boundingBox())!;
    await drag(
      page,
      { x: position.x + 40, y: position.y + 28 },
      { x: position.x + 40, y: position.y + 94 },
    );
    await graph.getByRole('button', { name: source, exact: true }).click();
    const field = page.getByLabel('Task name', { exact: true });
    const review = page.getByRole('button', { name: 'Review and save', exact: true });
    const checkDraft = page.getByRole('button', { name: 'Check draft', exact: true });
    await field.fill(downstream);
    await review.click();
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await expect(field).toHaveAccessibleDescription(
      `This name is already in use. Enter a unique task name. The graph still uses ${source}.`,
    );
    await expect(graph.locator('svg path[marker-end]')).toHaveCount(3);
    await advanced.click();
    expect(parseYAML(await yaml.inputValue()).spec.tasks).toEqual(tasks);
    await checkDraft.click();
    await expect(tasksTab).toHaveAttribute('aria-selected', 'true');
    expect(requests).toHaveLength(0);
    await page.screenshot({ path: test.info().outputPath('rejected-name-preserved-graph.png') });

    await page.reload();
    await expect(field).toHaveValue(downstream);
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await field.fill('');
    await field.press('Enter');
    await expect(field).toHaveAccessibleDescription(
      `Enter a task name. The graph still uses ${source}.`,
    );
    await field.fill('a'.repeat(129));
    await field.press('Enter');
    await expect(field).toHaveAccessibleDescription(
      `Use a task name of at most 128 characters. The graph still uses ${source}.`,
    );
    await field.fill(renamed);
    await field.press('Enter');
    await page.reload();
    await expect(graph.getByRole('button', { name: renamed, exact: true })).toBeVisible();
    await expect(graph.locator('svg path[marker-end]')).toHaveCount(3);
    await graph.getByRole('button', { name: downstream, exact: true }).click();
    await expect(page.getByLabel('Dependencies', { exact: true })).toHaveValue(renamed);
    await expect(page.getByRole('combobox', { name: 'Rule 1 task', exact: true })).toHaveText(
      renamed,
    );
    await page.screenshot({ path: test.info().outputPath('renamed-after-refresh.png') });
    await handoff.click();
    await expect(page.getByLabel('Dependencies', { exact: true })).toHaveValue(
      `${renamed},${downstream}`,
    );
    await expect(page.getByRole('combobox', { name: 'Rule 1 task', exact: true })).toHaveText(
      downstream,
    );
    await page.screenshot({ path: test.info().outputPath('second-downstream-after-refresh.png') });

    await review.click();
    await page.getByRole('button', { name: 'Check against cluster', exact: true }).click();
    await page.getByRole('button', { name: 'Save definition', exact: true }).click();
    await page.getByRole('button', { name: 'Confirm save', exact: true }).click();
    await expect(page.getByText('Saved configuration', { exact: true })).toBeVisible();
    expect(requests.map(({ dry_run }) => dry_run)).toEqual([true, false]);
    expect(requests[1]).toMatchObject({
      request_id: requests[0].request_id,
      spec_json: requests[0].spec_json,
      manifest_digest: 'rename-reviewed-digest',
    });
    expect(JSON.parse(requests[0].spec_json).tasks).toEqual([
      { ...tasks[0], name: renamed },
      { ...tasks[1], dependsOn: [renamed], condition: rule(renamed) },
      { ...tasks[2], dependsOn: [renamed, downstream] },
    ]);
  });
});
