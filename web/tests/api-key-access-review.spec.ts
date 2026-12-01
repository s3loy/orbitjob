import { expect, signIn, test } from './support';

test.use({ baseURL: process.env.ORBITJOB_BROWSER_INSTALLED_URL || 'http://127.0.0.1:4174' });

test('the key inventory distinguishes saved bindings from unavailable access details', async ({
  page,
}) => {
  const policyName = 'Nightly configuration check';
  const active = {
    id: 'nightly',
    key_prefix: 'fixture-nightly-prefix',
    name: 'Nightly check',
    created_at: '2026-11-26T00:00:00Z',
  };
  let policyDirectoryAllowed = true;
  await page.route('**/api/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.startsWith('/api/v1/auth/') || path.endsWith('/identity')) return route.fallback();
    if (path.endsWith('/api_keys'))
      return route.fulfill({
        json: {
          items: [
            {
              ...active,
              access: { policy_ids: ['read-one'], boundary_policy_id: 'missing' },
            },
            { ...active, id: 'legacy', name: 'Older key' },
          ],
        },
      });
    if (path.endsWith('/policies')) {
      return policyDirectoryAllowed
        ? route.fulfill({
            json: {
              items: [
                {
                  id: 'read-one',
                  name: policyName,
                  description: '',
                  platform: false,
                  document: {
                    version: '1',
                    statement: [
                      {
                        effect: 'Allow',
                        action: ['check:Get'],
                        resource: ['orbitjob:self:*:check/42'],
                      },
                    ],
                  },
                },
              ],
            },
          })
        : route.fulfill({ status: 403, json: { error: { message: 'Policy list is restricted' } } });
    }
    return route.fulfill({ json: { items: [] } });
  });

  await page.goto('/console/');
  await signIn(page);
  await page.goto('/console/administration?panel=keys');
  const opener = page.getByRole('button', { name: 'Review access for Nightly check' });
  await opener.click();
  const review = page.getByRole('dialog', { name: 'Access for Nightly check' });
  await review.getByText(policyName, { exact: true }).click();
  await expect(review.getByLabel('Saved policy JSON')).toContainText('orbitjob:self:*:check/42');
  await expect(review.getByText('Policy name unavailable', { exact: true })).toHaveCount(1);
  await expect(review.getByText('No resource group', { exact: true })).toBeVisible();
  await review.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(opener).toBeFocused();
  await expect(page.getByRole('row', { name: /Older key/ })).toContainText(
    'Saved access details unavailable',
  );

  policyDirectoryAllowed = false;
  await page.reload();
  await opener.click();
  await expect(review.getByText('Policy name unavailable', { exact: true })).toHaveCount(2);
  await expect(review.getByText(policyName, { exact: true })).toHaveCount(0);
});
