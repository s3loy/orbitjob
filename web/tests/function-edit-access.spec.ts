import { demoClient } from '../src/api/demo';
import { expect, fixtureIdentity, signIn, test } from './support';

test.use({ baseURL: process.env.ORBITJOB_BROWSER_INSTALLED_URL || 'http://127.0.0.1:4174' });

for (const decision of ['denied', 'allowed', 'unavailable'] as const) {
  test(`Function edit honors the exact persisted group when the update decision is ${decision}`, async ({
    page,
  }) => {
    const demo = demoClient();
    const definition = {
      ...(await demo.functionDefinition('27')),
      name: 'Intake readback',
      tenant_id: fixtureIdentity.tenant_id,
      resource_group_id: '00000000000000000000000003',
      status: 'paused',
    };
    demo.dispose();
    const resource = `orbitjob:${definition.tenant_id}:${definition.resource_group_id}:function/${definition.id}`;
    const detail = `/functions/${definition.id}`;
    const probes: string[] = [];
    let writes = 0;
    let failNextProbe = false;
    await page.route('**/api/v1/**', (route) => {
      const url = new URL(route.request().url());
      if (url.pathname.startsWith('/api/v1/auth/')) return route.fallback();
      if (url.pathname === '/api/v1/identity') {
        const target = url.searchParams.get('resource');
        if (url.searchParams.get('action') !== 'function:Update')
          return route.fulfill({ json: fixtureIdentity });
        probes.push(target ?? '');
        if (failNextProbe) {
          failNextProbe = false;
          return route.fulfill({ status: 503 });
        }
        return route.fulfill({
          json: {
            ...fixtureIdentity,
            capabilities:
              decision === 'unavailable'
                ? []
                : [
                    {
                      action: 'function:Update',
                      resource: target,
                      allowed: decision === 'allowed',
                    },
                  ],
          },
        });
      }
      if (url.pathname === `/api/v1${detail}`) {
        if (route.request().method() !== 'GET') writes++;
        return route.fulfill({ json: definition });
      }
      return route.fulfill({ json: { items: [] } });
    });

    await page.goto('/console/');
    await signIn(page);
    await page.goto(`/console${detail}?tab=configuration`);
    await expect(page.getByRole('heading', { name: 'Execution configuration' })).toBeVisible();
    await expect.poll(() => probes.length).toBeGreaterThan(0);
    const edit = page.getByRole('link', { name: 'Edit function' });
    const field = page.getByRole('textbox', { name: 'Function name' });
    if (decision === 'denied') {
      await expect(edit).toHaveCount(0);
      const refreshFailed = page.waitForResponse(
        (response) =>
          new URL(response.url()).searchParams.get('action') === 'function:Update' &&
          response.status() === 503,
      );
      failNextProbe = true;
      await page.getByRole('button', { name: 'Refresh definition' }).click();
      await refreshFailed;
      await expect(edit).toHaveCount(0);
      await page.goto(`/console${detail}/edit`);
      await expect(
        page.getByText('Function update access required', { exact: true }),
      ).toBeVisible();
      await expect(field).toHaveCount(0);
      await page.getByRole('link', { name: 'View saved configuration' }).click();
      await expect(page.getByRole('heading', { name: 'Execution configuration' })).toBeVisible();
    } else {
      await edit.click();
      await expect(field).toBeEnabled();
    }
    expect(probes.every((probe) => probe === resource)).toBe(true);
    expect(writes).toBe(0);
  });
}
