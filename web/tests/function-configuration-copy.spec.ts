import { demoClient } from '../src/api/demo';
import { expect, fixtureIdentity, signIn, test } from './support';

test.use({ baseURL: process.env.ORBITJOB_BROWSER_INSTALLED_URL || 'http://127.0.0.1:4174' });

test('a Function reader copies reusable configuration without workspace or execution identity', async ({
  context,
  page,
}) => {
  const demo = demoClient();
  const item = {
    ...(await demo.functionDefinition('27')),
    tenant_id: fixtureIdentity.tenant_id,
    resource_group_id: '00000000000000000000000003',
    version: 7,
    active_revision_version: 6,
    command: ['python', '-c'],
    args: ['print("reviewed configuration")'],
    labels: { team: 'coverage' },
  };
  demo.dispose();
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.route('**/api/v1/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/v1/auth/')) return route.fallback();
    if (url.pathname.endsWith('/identity')) {
      const resource = url.searchParams.get('resource');
      const action = url.searchParams.get('action');
      return route.fulfill({
        json: {
          ...fixtureIdentity,
          capabilities: action && resource ? [{ action, resource, allowed: false }] : [],
        },
      });
    }
    if (url.pathname === '/api/v1/functions/27') return route.fulfill({ json: item });
    return route.fulfill({ json: { items: [] } });
  });
  await page.goto('/console/');
  await signIn(page);
  await page.goto('/console/functions/27?tab=configuration');
  await page.getByRole('button', { name: 'Copy configuration JSON', exact: true }).click();
  await expect(page.getByText('Configuration from version 7 copied.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Edit function', exact: true })).toHaveCount(0);
  const configuration = JSON.parse(await page.evaluate(() => navigator.clipboard.readText()));
  expect(configuration).toMatchObject({
    name: item.name,
    status: item.status,
    image: item.image,
    command: item.command,
    args: item.args,
    timeout_seconds: item.timeout_seconds,
    labels: item.labels,
  });
  for (const key of [
    'id',
    'tenant_id',
    'resource_group_id',
    'version',
    'active_revision_id',
    'active_revision_version',
    'created_at',
    'updated_at',
    'ready',
  ]) {
    expect(configuration).not.toHaveProperty(key);
  }
});
