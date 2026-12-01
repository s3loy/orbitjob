import { expect, fixtureAccount, fixtureIdentity, test } from './support';

test.use({ baseURL: process.env.ORBITJOB_BROWSER_INSTALLED_URL || 'http://127.0.0.1:4174' });

test('Account returns to the original workspace page until the user switches workspaces', async ({
  page,
}) => {
  const otherWorkspace = {
    id: '00000000000000000000000003',
    name: 'Next shift',
    slug: 'next-shift',
    role: 'viewer',
  };
  await page.route('**/api/v1/auth/session', (route) =>
    route.fulfill({
      json: {
        ...fixtureAccount,
        workspaces: [...fixtureAccount.workspaces, otherWorkspace],
      },
    }),
  );
  await page.route('**/api/v1/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/v1/auth/')) return route.fallback();
    if (url.pathname === '/api/v1/identity') {
      const workspace =
        url.searchParams.get('tenant_id') === otherWorkspace.id
          ? otherWorkspace
          : fixtureAccount.workspaces[0];
      return route.fulfill({
        json: {
          ...fixtureIdentity,
          tenant_id: workspace.id,
          target_tenant_id: workspace.id,
          tenant_name: workspace.name,
          tenant_slug: workspace.slug,
          membership_role: workspace.role,
        },
      });
    }
    return route.fulfill({
      json: url.pathname.endsWith('/summary') ? { total: 0, phases: {} } : { items: [] },
    });
  });

  await page.goto('/console/checks?search=handoff');
  await expect(page.getByRole('heading', { name: 'Checks', exact: true })).toBeVisible();
  const account = page.getByRole('link', { name: 'Account', exact: true });
  const resume = page.getByRole('link', { name: 'Return to previous page', exact: true });
  await account.click();
  await expect(resume).toHaveAttribute('href', '/console/checks?search=handoff');
  await resume.click();
  await expect(page).toHaveURL(/\/checks\?search=handoff$/);

  await account.click();
  await expect(resume).toBeVisible();
  await page
    .getByRole('combobox', { name: 'Workspace', exact: true })
    .selectOption(otherWorkspace.id);
  await page.getByRole('button', { name: 'Open workspace', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Review Next shift workspace' })).toBeVisible();
  await account.click();
  await expect(resume).toHaveCount(0);
  await page.goto('/console/connection');
  await expect(page.getByRole('heading', { name: 'Account', exact: true })).toBeVisible();
  await expect(resume).toHaveCount(0);
});
