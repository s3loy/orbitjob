import { expect, fixtureIdentity, signIn, test } from './support';

test.use({ baseURL: process.env.ORBITJOB_BROWSER_INSTALLED_URL || 'http://127.0.0.1:4174' });

test('API key connection details copy the API origin and selected workspace without a credential', async ({
  context,
  page,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.route('**/api/v1/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/v1/auth/') || url.pathname.endsWith('/identity'))
      return route.fallback();
    return route.fulfill({ json: { items: [] } });
  });
  await page.goto('/console/');
  await signIn(page);
  await page.goto('/console/administration?panel=keys');
  await page.getByText('API connection details', { exact: true }).click();
  await page.getByRole('button', { name: 'Copy connection details', exact: true }).click();
  await expect(page.getByText('API connection details copied.', { exact: true })).toBeVisible();
  const copied = JSON.parse(await page.evaluate(() => navigator.clipboard.readText()));
  expect(copied).toEqual({
    api_origin: new URL(page.url()).origin,
    tenant_id: fixtureIdentity.tenant_id,
  });
});
