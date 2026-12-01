import { expect, fixtureAccount, fixtureIdentity, test } from './support';
import { demoClient } from '../src/api/demo';

test.use({ baseURL: process.env.ORBITJOB_BROWSER_INSTALLED_URL || 'http://127.0.0.1:4174' });

test('a read-only Job hands off the server-resolved permission without a write', async ({
  page,
}) => {
  const sample = demoClient();
  const job = await sample.job('17');
  sample.dispose();
  const workspace = fixtureAccount.workspaces[0];
  const action = 'job:ManageExecution';
  const resource = `orbitjob:${workspace.id}:test-group:job/${job.id}`;
  let permissionSupported = false;
  const policyChecks: string[] = [];
  const writes: string[] = [];
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.route('**/api/v1/**', (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() !== 'GET') writes.push(request.method());
    if (url.pathname.endsWith('/auth/session')) return route.fulfill({ json: fixtureAccount });
    if (url.pathname.endsWith('/identity')) {
      const checkedResource = url.searchParams.get('resource');
      const checkedAction = url.searchParams.get('action');
      if (checkedResource && checkedAction === action) policyChecks.push(checkedResource);
      return route.fulfill({
        json: {
          ...fixtureIdentity,
          subject_type: 'user',
          capabilities:
            checkedResource && checkedAction
              ? [{ action: checkedAction, resource: checkedResource, allowed: false }]
              : [],
        },
      });
    }
    if (url.pathname === `/api/v1/jobs/${job.id}`)
      return route.fulfill({ json: { ...job, tenant_id: workspace.id } });
    if (url.pathname.endsWith('/execution-controls'))
      return route.fulfill({
        json: {
          source_uid: job.source_uid,
          source_mode: 'kubernetes',
          version: 1,
          can_manage: false,
          schedule_paused: false,
          execution_paused: false,
          tombstoned: false,
          ...(permissionSupported && { manage_permission: { action, resource } }),
        },
      });
    return route.fulfill({ json: { items: [] } });
  });

  await page.goto(`/console/jobs/${job.id}?tab=definition`);
  const controls = page.getByRole('region', { name: 'Execution controls' });
  await expect(controls.getByText('Read access', { exact: true })).toBeVisible();
  const review = controls.getByRole('link', { name: 'Check change permission', exact: true });
  await expect(review).toHaveCount(0);
  permissionSupported = true;
  await controls.getByRole('button', { name: 'Refresh controls', exact: true }).click();
  await review.click();
  await expect(page.getByRole('textbox', { name: 'Capability resource', exact: true })).toHaveValue(
    resource,
  );
  await expect(page.getByRole('textbox', { name: 'Capability action', exact: true })).toHaveValue(
    action,
  );
  expect(policyChecks).toEqual([]);
  await page.getByRole('button', { name: 'Check policy grant', exact: true }).click();
  await expect(
    page.getByText('job:ManageExecution: Denied by policy', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Copy permission check', exact: true }).click();
  const copied = JSON.parse(await page.evaluate(() => navigator.clipboard.readText()));
  expect(copied).toEqual({ workspace_id: workspace.id, action, resource, decision: 'denied' });
  await page.getByRole('textbox', { name: 'Capability action', exact: true }).fill('job:Get');
  await expect(page.getByRole('button', { name: 'Copy permission check' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Return to previous page', exact: true }).click();
  await expect(page).toHaveURL(/\/jobs\/17\?tab=definition/);
  expect(policyChecks).toEqual([resource]);
  expect(writes).toEqual([]);
});
