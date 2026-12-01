import { ulid } from 'ulid';
import { expect, fixtureAccount, fixtureIdentity, test } from './support';

test.use({ baseURL: process.env.ORBITJOB_BROWSER_INSTALLED_URL || 'http://127.0.0.1:4174' });

test('SLI review keeps deletion and objective creation independent of reading', async ({
  page,
}) => {
  const scope = ulid();
  const name = 'Readback indicator';
  const createScope = `orbitjob:${fixtureIdentity.tenant_id}:${scope}:slo/*`;
  let canCreate = false;
  let canDelete: boolean | undefined = undefined;
  const createProbes: string[] = [];
  const writes: string[] = [];
  await page.route('**/api/v1/**', (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() !== 'GET') writes.push(request.method());
    if (url.pathname.endsWith('/auth/session')) return route.fulfill({ json: fixtureAccount });
    if (url.pathname.endsWith('/identity')) {
      const action = url.searchParams.get('action');
      const resource = url.searchParams.get('resource');
      if (action === 'slo:Create' && resource) createProbes.push(resource);
      return route.fulfill({
        json: {
          ...fixtureIdentity,
          group_id: scope,
          capabilities: action && resource ? [{ action, resource, allowed: canCreate }] : [],
        },
      });
    }
    if (url.pathname.endsWith('/slis/7'))
      return route.fulfill({
        json: {
          id: 7,
          name,
          sli_type: 'availability',
          source_type: 'check',
          source_config: {},
          aggregation: 'ratio',
          good_event_criteria: {},
          version: 1,
          created_at: '2026-11-27T01:00:00Z',
          updated_at: '2026-11-27T01:00:00Z',
          ...(canDelete !== undefined && { can_delete: canDelete }),
        },
      });
    return route.fulfill({ json: { items: [] } });
  });

  await page.goto('/console/slis/7');
  const settings = page.getByRole('region', { name: 'Indicator settings', exact: true });
  const remove = page.getByRole('button', { name: 'Delete', exact: true });
  const create = page.getByRole('link', { name: 'Create objective', exact: true });
  await expect(settings).toBeVisible();
  await expect.poll(() => createProbes.at(-1)).toBe(createScope);
  await expect(create).toHaveCount(0);
  await expect(remove).toHaveCount(0);

  canCreate = true;
  await page.reload();
  await expect(create).toBeVisible();
  await expect(create).toHaveAttribute('href', '/console/slos?create=1&sli_id=7');
  await expect(remove).toHaveCount(0);

  canCreate = false;
  canDelete = true;
  await page.reload();
  await remove.click();
  const deletion = page.getByRole('dialog', { name: `Delete ${name}?`, exact: true });
  await expect(deletion).toBeVisible();
  await deletion.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(create).toHaveCount(0);
  expect(writes).toEqual([]);
});
