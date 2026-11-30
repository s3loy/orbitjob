import { test, expect, fixtureAccount, fixtureIdentity } from './support';
import { ulid } from 'ulid';
import { demoClient } from '../src/api/demo';

async function signIn(page: import('@playwright/test').Page) {
  await page.getByLabel('Username', { exact: true }).fill('fixture-user');
  await page.getByLabel('Password', { exact: true }).fill('private-password-fixture');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

test('login restores after refresh, sends remember preference, and signs out on the server', async ({
  page,
}) => {
  let signedIn = false;
  let login: unknown;
  let logoutCSRF = '';
  await page.route('**/api/v1/auth/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/login')) {
      signedIn = true;
      login = route.request().postDataJSON();
      return route.fulfill({ json: fixtureAccount });
    }
    if (path.endsWith('/logout')) {
      signedIn = false;
      logoutCSRF = route.request().headers()['x-csrf-token'];
      return route.fulfill({ status: 204 });
    }
    if (path.endsWith('/session'))
      return route.fulfill({
        json: signedIn
          ? fixtureAccount
          : { authenticated: false, initialized: true, workspaces: [] },
      });
    return route.fulfill({ json: { items: [] } });
  });
  await page.route('**/api/v1/jobs?*', (route) => route.fulfill({ json: { items: [] } }));
  await page.goto('/console/jobs');
  await expect(
    page.getByRole('checkbox', { name: 'Stay signed in on this device' }),
  ).not.toBeChecked();
  await signIn(page);
  expect(login).toEqual({
    username: 'fixture-user',
    password: 'private-password-fixture',
    remember: false,
  });
  await expect(page.getByRole('heading', { name: 'Jobs', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Jobs', exact: true })).toBeVisible();
  await expect(page.getByLabel('Password', { exact: true })).toHaveCount(0);
  await page.getByRole('link', { name: 'Account', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Open workspace', exact: true })).toHaveCount(1);
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  expect(logoutCSRF).toBe('fixture-csrf');
  await expect(page.getByRole('heading', { name: 'Sign in to OrbitJob' })).toBeVisible();
  const stored = await page.evaluate(() =>
    JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } }),
  );
  expect(stored).not.toContain('private-password-fixture');
  expect(stored).not.toContain('fixture-csrf');
});

test('temporary restore outage has retry and never claims the session expired', async ({
  page,
}) => {
  await page.route('**/api/v1/auth/session', (route) => route.fulfill({ status: 503, json: {} }));
  await page.goto('/console/connection');
  await expect(page.getByLabel('Session recovery')).toContainText('temporary connection failure');
  await expect(page.getByRole('button', { name: 'Try again', exact: true })).toBeVisible();
  await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: fixtureAccount }));
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Account' })).toBeVisible();
});

for (const kind of ['setup', 'invite', 'reset'] as const)
  test(`${kind} capability is stripped from the URL and submitted once`, async ({ page }) => {
    let submitted = '';
    await page.route('**/api/v1/auth/**', (route) => {
      const path = new URL(route.request().url()).pathname;
      if (route.request().method() === 'POST') {
        submitted = route.request().postDataJSON().token;
        return kind === 'reset'
          ? route.fulfill({ status: 204 })
          : route.fulfill({ json: fixtureAccount });
      }
      if (path.endsWith('/session'))
        return route.fulfill({
          json: { authenticated: false, initialized: kind !== 'setup', workspaces: [] },
        });
      return route.fulfill({ json: { items: [] } });
    });
    await page.route('**/api/v1/jobs?*', (route) => route.fulfill({ json: { items: [] } }));
    await page.goto(`/console/connection#${kind}=private-one-time-token`);
    await expect(page).toHaveURL(/\/connection$/);
    if (kind !== 'reset') await page.getByLabel('Username', { exact: true }).fill('new-user');
    await page.getByLabel('New password', { exact: true }).fill('new-private-password');
    await page.getByLabel('Confirm password', { exact: true }).fill('new-private-password');
    await page
      .getByRole('button', {
        name:
          kind === 'setup'
            ? 'Create administrator account'
            : kind === 'invite'
              ? 'Accept invitation'
              : 'Reset password',
        exact: true,
      })
      .click();
    await expect.poll(() => submitted).toBe('private-one-time-token');
    expect(
      await page.evaluate(() => JSON.stringify({ ...sessionStorage, ...localStorage })),
    ).not.toContain('private-one-time-token');
  });

test('membership selection targets each request and persists only a user-scoped workspace preference', async ({
  page,
}) => {
  const another = ulid();
  const first = fixtureIdentity.tenant_id;
  const tenantNames = new Map([
    [first, 'Fixture workspace'],
    [another, 'Another workspace'],
  ]);
  const tenantJobs = new Map([
    [first, 'job-in-workspace-a'],
    [another, 'job-in-workspace-b'],
  ]);
  const identityTargets: string[] = [];
  const jobsTargets: string[] = [];
  const demo = demoClient();
  const job = await demo.job('17');
  demo.dispose();
  const account = {
    ...fixtureAccount,
    workspaces: [
      ...fixtureAccount.workspaces,
      { id: another, name: 'Another workspace', slug: 'another', role: 'viewer' },
    ],
  };
  await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: account }));
  await page.route('**/api/v1/identity*', (route) => {
    const tenant = new URL(route.request().url()).searchParams.get('tenant_id') ?? '';
    identityTargets.push(tenant);
    return route.fulfill({
      json: {
        ...fixtureIdentity,
        tenant_id: tenant,
        target_tenant_id: tenant,
        tenant_name: tenantNames.get(tenant),
      },
    });
  });
  await page.route('**/api/v1/jobs?*', (route) => {
    const tenant = new URL(route.request().url()).searchParams.get('tenant_id') ?? '';
    jobsTargets.push(tenant);
    const name = tenantJobs.get(tenant);
    return route.fulfill({
      json: { items: name ? [{ ...job, name, source_kind: 'kubernetes' }] : [] },
    });
  });
  await page.route('**/api/v1/instances**', (route) =>
    route.fulfill({
      json: route.request().url().includes('/summary') ? { total: 0, phases: {} } : { items: [] },
    }),
  );
  await page.goto('/console/jobs');
  const jobA = page.getByRole('link', { name: tenantJobs.get(first), exact: true });
  const jobB = page.getByRole('link', { name: tenantJobs.get(another), exact: true });
  await expect(jobA).toBeVisible();
  await expect(jobB).toHaveCount(0);
  await page.getByRole('link', { name: 'Account', exact: true }).click();
  await page.getByLabel('Workspace', { exact: true }).selectOption(another);
  await page.getByRole('button', { name: 'Open workspace' }).click();
  await expect(jobB).toBeVisible();
  await expect(jobA).toHaveCount(0);
  expect(
    await page.evaluate(
      (userID) => sessionStorage.getItem(`orbitjob.workspace.${userID}`),
      fixtureAccount.user.id,
    ),
  ).toBe(another);
  await page.reload();
  await expect(jobB).toBeVisible();
  await expect(jobA).toHaveCount(0);
  expect(identityTargets).toEqual([first, another, another]);
  expect(jobsTargets).toEqual([first, another, another]);
});

test('revoking the active workspace waits for an explicit new selection', async ({ page }) => {
  const first = fixtureAccount.workspaces[0];
  const second = { id: ulid(), name: 'Research workspace', slug: 'research', role: 'viewer' };
  const viewer = {
    ...fixtureAccount,
    user: { ...fixtureAccount.user, installation_admin: false },
  };
  let revoked = false;
  let deniedByPolicy = false;
  let accountReads = 0;
  const jobsTargets: string[] = [];
  await page.route('**/api/v1/auth/session', (route) => {
    accountReads++;
    return route.fulfill({ json: { ...viewer, workspaces: revoked ? [second] : [first, second] } });
  });
  await page.route('**/api/v1/identity*', (route) => {
    const tenant = new URL(route.request().url()).searchParams.get('tenant_id') ?? '';
    return route.fulfill({
      json: {
        ...fixtureIdentity,
        installation_admin: false,
        tenant_id: tenant,
        target_tenant_id: tenant,
        tenant_name: [first, second].find(({ id }) => id === tenant)?.name,
        workload_namespaces: [],
      },
    });
  });
  await page.route('**/api/v1/jobs?*', (route) => {
    const tenant = new URL(route.request().url()).searchParams.get('tenant_id') ?? '';
    jobsTargets.push(tenant);
    if (tenant === first.id && (deniedByPolicy || revoked))
      return route.fulfill({
        status: 403,
        json: { error: { code: 'FORBIDDEN', message: 'Workspace access denied' } },
      });
    return route.fulfill({ json: { items: [] } });
  });
  await page.goto('/console/jobs');
  await expect(page.getByLabel('Current workspace')).toContainText(first.name);
  await expect(page.getByRole('heading', { name: 'No jobs yet', exact: true })).toBeVisible();
  const refresh = page.getByRole('button', { name: 'Refresh', exact: true });

  deniedByPolicy = true;
  const readsBeforeDenial = accountReads;
  await refresh.click();
  await expect(page.getByRole('alert')).toContainText('Permission required');
  await expect.poll(() => accountReads).toBeGreaterThan(readsBeforeDenial);
  await expect(page.getByLabel('Current workspace')).toContainText(first.name);
  await expect(refresh).toBeEnabled();

  revoked = true;
  await refresh.click();
  await expect(page).toHaveURL(/\/console\/connection$/);
  await expect(page.getByRole('status')).toContainText(
    `Access to ${first.name} is no longer available`,
  );
  const workspace = page.getByLabel('Workspace', { exact: true });
  await expect(workspace).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Open workspace', exact: true })).toBeDisabled();
  await expect(page.getByLabel('Execution environment')).toHaveCount(0);
  expect(jobsTargets).not.toContain(second.id);

  await page.reload();
  await expect(workspace).toHaveValue('');
  expect(jobsTargets).not.toContain(second.id);
  await workspace.selectOption(second.id);
  await page.getByRole('button', { name: 'Open workspace', exact: true }).click();
  await expect(page.getByLabel('Current workspace')).toContainText(second.name);
  await expect.poll(() => jobsTargets.includes(second.id)).toBe(true);
});

test('server rejection clears protected records and redirects to sign in', async ({ page }) => {
  await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: fixtureAccount }));
  let rejected = false;
  await page.route('**/api/v1/jobs**', (route) =>
    route.fulfill(
      rejected
        ? { status: 401, json: { error: { code: 'unauthorized', message: 'Revoked session' } } }
        : { json: { items: [] } },
    ),
  );
  await page.goto('/console/jobs');
  await expect(page.getByRole('heading', { name: 'Jobs', exact: true })).toBeVisible();
  rejected = true;
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Sign in to OrbitJob' })).toBeVisible();
  await expect(page.locator('.sidebar')).toHaveCount(0);
});

test('failed server logout clears local data and reports the retained server session honestly', async ({
  page,
}) => {
  await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: fixtureAccount }));
  await page.route('**/api/v1/auth/logout', (route) => route.abort('connectionfailed'));
  await page.goto('/console/connection');
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Sign in to OrbitJob' })).toBeVisible();
  await expect(page.getByLabel('Session recovery')).toContainText(
    'server session may still be active',
  );
});

test('last administrator rejection stays actionable and one-time links are discarded explicitly', async ({
  page,
}) => {
  const policyID = ulid();
  const invitations: unknown[] = [];
  let disableAttempts = 0;
  await page.route('**/api/v1/auth/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/session')) return route.fulfill({ json: fixtureAccount });
    if (path.endsWith('/users') && route.request().method() === 'GET')
      return route.fulfill({ json: { items: [{ ...fixtureAccount.user, status: 'active' }] } });
    if (path.includes('/users/')) {
      disableAttempts++;
      return route.fulfill({
        status: 409,
        json: {
          error: {
            code: 'last_admin',
            message: 'The final active administrator cannot be disabled.',
          },
        },
      });
    }
    if (path.endsWith('/invitations')) {
      invitations.push(route.request().postDataJSON());
      return route.fulfill({
        json: { token: 'private-invitation-once', expires_at: '2099-01-01T00:00:00Z' },
      });
    }
    return route.fulfill({ json: { items: [] } });
  });
  await page.route('**/api/v1/**', (route) => {
    if (
      new URL(route.request().url()).pathname.startsWith('/api/v1/auth/') ||
      new URL(route.request().url()).pathname === '/api/v1/identity'
    )
      return route.fallback();
    if (new URL(route.request().url()).pathname.endsWith('/policies'))
      return route.fulfill({
        json: {
          items: [
            {
              id: policyID,
              name: 'Workflow reviewers',
              description: 'Read Workflow definitions and runs',
              platform: false,
              document: {
                version: '1',
                statement: [
                  {
                    effect: 'Allow',
                    action: ['workflow:Get'],
                    resource: ['orbitjob:self:*:workflow/*'],
                  },
                ],
              },
            },
          ],
        },
      });
    return route.fulfill({ json: { items: [], has_more: false } });
  });
  await page.goto('/console/administration');
  await expect(page.getByRole('tab', { name: 'Accounts', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.getByText('Installation accounts', { exact: true }).click();
  await expect(page.getByText('Password setup status unavailable', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Reset password for / })).toBeVisible();
  const disable = page.getByRole('button', { name: 'Disable account', exact: true });
  const confirmation = page.getByRole('alertdialog', { name: 'Disable installation account?' });
  await disable.click();
  await expect(confirmation).toContainText('across the installation');
  await confirmation.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(disable).toBeFocused();
  expect(disableAttempts).toBe(0);
  await disable.click();
  await confirmation.getByRole('button', { name: 'Disable account and revoke sessions' }).click();
  await expect(confirmation.getByRole('alert')).toContainText('final active administrator');
  expect(disableAttempts).toBe(1);
  await confirmation.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('button', { name: 'Invite by link', exact: true }).click();
  await page.getByRole('button', { name: 'Create invitation', exact: true }).click();
  await expect(
    page.getByLabel('One-time account link', { exact: true }).getByRole('textbox'),
  ).toHaveValue(/#invite=private-invitation-once/);
  await page.getByRole('tab', { name: 'Workspaces', exact: true }).click();
  await expect(page.getByRole('region', { name: 'One-time account link' })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Accounts', exact: true }).click();
  await expect(
    page.getByRole('region', { name: 'One-time account link' }).getByRole('textbox'),
  ).toHaveValue(/#invite=private-invitation-once/);
  await page.getByRole('button', { name: 'Discard link', exact: true }).click();
  await expect(page.getByRole('region', { name: 'One-time account link' })).toHaveCount(0);
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain(
    'private-invitation-once',
  );
  expect(invitations[0]).toMatchObject({
    role: 'viewer',
    policy_ids: ['00000000000000000000000015'],
  });
  const createInvitation = page.getByRole('button', { name: 'Create invitation', exact: true });
  await page.getByLabel('What will they do?', { exact: true }).selectOption('custom');
  await expect(createInvitation).toBeDisabled();
  await page.getByRole('checkbox', { name: /Workflow reviewers/ }).check();
  await page.getByText('Review selected actions and scope', { exact: true }).click();
  await expect(page.getByText('orbitjob:self:*:workflow/*', { exact: true })).toBeVisible();
  await createInvitation.click();
  await expect(page.getByRole('region', { name: 'One-time account link' })).toBeVisible();
  expect(invitations[1]).toMatchObject({ role: 'viewer', policy_ids: [policyID] });
});

test('a new account gets one password setup link and direct workspace access', async ({ page }) => {
  const user = {
    id: ulid(),
    username: 'new-operator',
    display_name: 'New Operator',
    status: 'active',
    installation_admin: false,
  };
  const workspace = fixtureAccount.workspaces[0];
  const setupToken = 'create-account-fixture-token';
  let created = false;
  let assigned = false;
  let invitationRequests = 0;
  const member = { user, tenant_id: workspace.id, role: 'viewer', status: 'active' };
  await page.route('**/api/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/v1/identity') return route.fallback();
    if (path.endsWith('/auth/session')) return route.fulfill({ json: fixtureAccount });
    if (path.endsWith('/auth/users') && route.request().method() === 'POST') {
      expect(route.request().postDataJSON()).toEqual({
        username: user.username,
        display_name: user.display_name,
      });
      created = true;
      return route.fulfill({
        status: 201,
        json: { user, password_setup: { token: setupToken, expires_at: '2099-01-01T00:00:00Z' } },
      });
    }
    if (path.endsWith('/auth/members')) {
      if (route.request().method() === 'POST') {
        expect(created).toBe(true);
        expect(route.request().postDataJSON()).toMatchObject({
          tenant_id: workspace.id,
          username: user.username,
          role: 'viewer',
        });
        assigned = true;
        return route.fulfill({ status: 201, json: member });
      }
      return route.fulfill({ json: { items: assigned ? [member] : [] } });
    }
    if (path.endsWith('/auth/invitations')) invitationRequests++;
    return route.fulfill({ json: { items: [], has_more: false } });
  });
  await page.goto('/console/administration');
  await expect(page.getByRole('button', { name: 'Add member', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Create account', exact: true });
  await dialog.getByLabel('Username', { exact: true }).fill(user.username);
  await dialog.getByLabel('Display name (optional)', { exact: true }).fill(user.display_name);
  await dialog.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Password setup for new-operator' }),
  ).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'One-time account link' })).toHaveValue(
    new RegExp(`#password-setup=${setupToken}$`),
  );
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain(
    setupToken,
  );
  await page.getByRole('button', { name: 'Discard link', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Username', exact: true })).toHaveValue(
    user.username,
  );
  await page.getByRole('button', { name: 'Add member', exact: true }).click();
  await expect(page.getByRole('row', { name: /New Operator/ })).toBeVisible();
  expect(invitationRequests).toBe(0);
});

test('changing a password revokes local access and requires a fresh sign in', async ({ page }) => {
  let changed: unknown;
  await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: fixtureAccount }));
  await page.route('**/api/v1/auth/password/change', (route) => {
    changed = {
      body: route.request().postDataJSON(),
      csrf: route.request().headers()['x-csrf-token'],
    };
    return route.fulfill({ status: 204 });
  });
  await page.goto('/console/connection');
  await page.getByText('Change password', { exact: true }).click();
  await page.getByLabel('Current password', { exact: true }).fill('old-private-password');
  await page.getByLabel('New password', { exact: true }).fill('new-private-password');
  await page.getByLabel('Confirm new password', { exact: true }).fill('new-private-password');
  await page.getByRole('button', { name: 'Change password and sign out' }).click();
  await expect(
    page.getByRole('heading', { name: 'Sign in to OrbitJob', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('status')).toContainText('All sessions were signed out');
  expect(changed).toEqual({
    body: { current_password: 'old-private-password', password: 'new-private-password' },
    csrf: 'fixture-csrf',
  });
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain(
    'private-password',
  );
});

test('a rejected current password keeps an independently valid account session', async ({
  page,
}) => {
  await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: fixtureAccount }));
  await page.route('**/api/v1/auth/password/change', (route) =>
    route.fulfill({
      status: 401,
      json: { error: { code: 'unauthorized', message: 'The current password was not accepted.' } },
    }),
  );
  await page.goto('/console/connection');
  await page.getByText('Change password', { exact: true }).click();
  await page.getByLabel('Current password', { exact: true }).fill('wrong-private-password');
  await page.getByLabel('New password', { exact: true }).fill('new-private-password');
  await page.getByLabel('Confirm new password', { exact: true }).fill('new-private-password');
  await page.getByRole('button', { name: 'Change password and sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Account', exact: true })).toBeVisible();
  await expect(page.getByLabel('Current password', { exact: true })).toHaveValue('');
  await expect(page.getByRole('alert')).toContainText('current password was not accepted');
});

test('a different account cannot recover an unknown write or another user’s editor draft', async ({
  page,
}) => {
  const { demoClient } = await import('../src/api/demo');
  const demo = demoClient();
  const original = await demo.functionDefinition('27');
  demo.dispose();
  let account = fixtureAccount;
  let rejected = false;
  let writes = 0;
  await page.route('**/api/v1/auth/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/login')) {
      account = {
        ...fixtureAccount,
        user: {
          ...fixtureAccount.user,
          id: '00000000000000000000000004',
          username: 'other-user',
          display_name: 'Other User',
        },
      };
      rejected = false;
      return route.fulfill({ json: account });
    }
    if (path.endsWith('/session'))
      return route.fulfill({
        json: rejected ? { authenticated: false, initialized: true, workspaces: [] } : account,
      });
    return route.fulfill({ json: { items: [] } });
  });
  await page.route('**/api/v1/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/v1/auth/')) return route.fallback();
    if (url.pathname === '/api/v1/identity')
      return route.fulfill({
        json: { ...fixtureIdentity, user_id: account.user.id, username: account.user.username },
      });
    if (url.pathname === '/api/v1/functions/27') {
      if (route.request().method() === 'PUT') {
        writes++;
        return route.abort('connectionreset');
      }
      return route.fulfill({ json: original });
    }
    if (url.pathname === '/api/v1/jobs' && rejected)
      return route.fulfill({
        status: 401,
        json: { error: { code: 'unauthorized', message: 'Session revoked' } },
      });
    return route.fulfill({ json: { items: [] } });
  });
  await page.goto('/console/functions/27/edit');
  await page.getByLabel('Function name', { exact: true }).fill('private-alice-unknown-edit');
  await page.getByRole('button', { name: 'Review function' }).click();
  await page.getByRole('button', { name: 'Confirm save' }).click();
  await expect(page.getByRole('heading', { name: 'Save outcome unknown' })).toBeVisible();
  rejected = true;
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'Jobs', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Sign in to OrbitJob', exact: true }),
  ).toBeVisible();
  await page.getByLabel('Username', { exact: true }).fill('other-user');
  await page.getByLabel('Password', { exact: true }).fill('other-private-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Jobs', exact: true })).toBeVisible();
  await page.goto('/console/functions/27/edit');
  await expect(page.getByLabel('Function name', { exact: true })).toHaveValue(original.name);
  await expect(page.getByRole('heading', { name: 'Save outcome unknown' })).toHaveCount(0);
  await expect(page.getByText('private-alice-unknown-edit', { exact: true })).toHaveCount(0);
  expect(writes).toBe(1);
});

test('sensitive writes request recent authentication and retry only after a deliberate second action', async ({
  page,
}) => {
  let attempts = 0;
  let verified = false;
  await page.route('**/api/v1/auth/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/session')) return route.fulfill({ json: fixtureAccount });
    if (path.endsWith('/reauth')) {
      verified = true;
      return route.fulfill({ json: fixtureAccount });
    }
    if (path.endsWith('/invitations')) {
      attempts++;
      expect(route.request().headers()['x-csrf-token']).toBe('fixture-csrf');
      return verified
        ? route.fulfill({
            json: { token: 'one-time-invitation', expires_at: '2099-01-01T00:00:00Z' },
          })
        : route.fulfill({
            status: 403,
            json: {
              error: {
                code: 'recent_auth_required',
                message: 'Confirm your password before managing access.',
              },
            },
          });
    }
    return route.fulfill({ json: { items: [] } });
  });
  await page.route('**/api/v1/**', (route) => {
    if (
      new URL(route.request().url()).pathname.startsWith('/api/v1/auth/') ||
      new URL(route.request().url()).pathname === '/api/v1/identity'
    )
      return route.fallback();
    return route.fulfill({ json: { items: [], has_more: false } });
  });
  await page.goto('/console/administration');
  await page.getByRole('button', { name: 'Invite by link', exact: true }).click();
  const invite = page.getByRole('button', { name: 'Create invitation', exact: true });
  await invite.click();
  const dialog = page.getByRole('dialog', { name: 'Confirm your password' });
  await expect(dialog).toBeVisible();
  expect(attempts).toBe(1);
  await dialog.getByLabel('Password', { exact: true }).fill('private-password');
  await dialog.getByRole('button', { name: 'Confirm password', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(invite).toBeFocused();
  expect(attempts).toBe(1);
  await invite.click();
  await expect(
    page.getByRole('region', { name: 'One-time account link', exact: true }),
  ).toBeVisible();
  expect(attempts).toBe(2);
});

test('password confirmation resumes a challenged directory without retrying an unrelated denial', async ({
  page,
}) => {
  let verified = false;
  let memberReads = 0;
  let userReads = 0;
  let releaseMemberChallenge!: () => void;
  const memberChallenge = new Promise<void>((resolve) => {
    releaseMemberChallenge = resolve;
  });
  await page.route('**/api/v1/auth/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/session')) return route.fulfill({ json: fixtureAccount });
    if (path.endsWith('/reauth')) {
      verified = true;
      return route.fulfill({ json: fixtureAccount });
    }
    if (path.endsWith('/members')) {
      memberReads++;
      if (!verified) {
        await memberChallenge;
        return route.fulfill({
          status: 403,
          json: {
            error: {
              code: 'recent_auth_required',
              message: 'recent password authentication required',
            },
          },
        });
      }
      return route.fulfill({
        json: {
          items: [
            {
              user: { ...fixtureAccount.user, username: 'reviewer', display_name: 'Reviewer' },
              tenant_id: fixtureIdentity.tenant_id,
              role: 'viewer',
              status: 'active',
            },
          ],
        },
      });
    }
    if (path.endsWith('/users')) {
      userReads++;
      return route.fulfill({
        status: 403,
        json: { error: { code: 'forbidden', message: 'Installation account access denied' } },
      });
    }
    return route.fulfill({ json: { items: [] } });
  });
  await page.goto('/console/administration?panel=accounts');
  await page.getByText('Installation accounts', { exact: true }).click();
  const unrelatedDenial = page.getByText('Installation account access denied', { exact: false });
  await expect(unrelatedDenial).toBeVisible();
  releaseMemberChallenge();

  const dialog = page.getByRole('dialog', { name: 'Confirm your password' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(memberReads).toBe(1);
  await page.getByRole('button', { name: 'Confirm password', exact: true }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Password', { exact: true }).fill('private-password');
  await dialog.getByRole('button', { name: 'Confirm password', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('row').filter({ hasText: 'Reviewer' })).toBeVisible();
  await expect(unrelatedDenial).toBeVisible();
  expect(memberReads).toBe(2);
  expect(userReads).toBe(1);
});

test('revoking the current browser session clears protected data after server invalidation', async ({
  page,
}) => {
  let valid = true;
  let revoked = '';
  await page.route('**/api/v1/auth/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/session'))
      return route.fulfill({
        json: valid ? fixtureAccount : { authenticated: false, initialized: true, workspaces: [] },
      });
    if (path.endsWith('/sessions/current') && route.request().method() === 'DELETE') {
      valid = false;
      revoked = route.request().headers()['x-csrf-token'];
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({
      json: {
        items: [
          {
            id: 'current',
            created_at: '2026-11-15T00:00:00Z',
            expires_at: '2099-01-01T00:00:00Z',
            current: true,
          },
        ],
      },
    });
  });
  await page.goto('/console/connection');
  await page.getByText('Signed-in sessions', { exact: true }).click();
  await page.getByRole('button', { name: 'Sign out this browser', exact: true }).click();
  const confirmation = page.getByRole('alertdialog', { name: 'Sign out this browser?' });
  await expect(confirmation).toBeVisible();
  expect(revoked).toBe('');
  await confirmation.getByRole('button', { name: 'Confirm sign out', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Sign in to OrbitJob', exact: true }),
  ).toBeVisible();
  await expect(page.locator('.sidebar')).toHaveCount(0);
  expect(revoked).toBe('fixture-csrf');
});

for (const priorWorkspaceLost of [false, true])
  test(`an installation administrator without a workspace creates one using only global management probes (prior access lost=${priorWorkspaceLost})`, async ({
    page,
  }) => {
    const id = '00000000000000000000000009';
    const row = { id, name: 'First workspace', slug: 'first-workspace', status: 'active' };
    let created = false;
    const probes: { action: string; resource: string }[] = [];
    const writes: string[] = [];
    if (priorWorkspaceLost) {
      await page.addInitScript(
        ({ userID, workspaceID }) => {
          sessionStorage.setItem(`orbitjob.workspace.${userID}`, workspaceID);
        },
        { userID: fixtureAccount.user.id, workspaceID: fixtureIdentity.tenant_id },
      );
    }
    await page.route('**/api/v1/auth/**', (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith('/session'))
        return route.fulfill({
          json: { ...fixtureAccount, workspaces: created ? [{ ...row, role: 'admin' }] : [] },
        });
      return route.fulfill({ json: { items: [] } });
    });
    await page.route('**/api/v1/**', (route) => {
      const url = new URL(route.request().url());
      if (url.pathname.startsWith('/api/v1/auth/')) return route.fallback();
      if (url.pathname === '/api/v1/identity') {
        const actions = url.searchParams.getAll('action');
        const resources = url.searchParams.getAll('resource');
        const capabilities = actions.map((action, index) => {
          const probe = { action, resource: resources[index] };
          probes.push(probe);
          return { ...probe, allowed: action === 'tenant:Create' };
        });
        const target = url.searchParams.get('tenant_id') || '';
        return route.fulfill({
          json: { ...fixtureIdentity, tenant_id: target, target_tenant_id: target, capabilities },
        });
      }
      if (route.request().method() !== 'GET') {
        writes.push(url.pathname);
        if (url.pathname === '/api/v1/tenants') {
          created = true;
          return route.fulfill({ status: 201, json: row });
        }
        return route.fulfill({
          status: 403,
          json: { error: { code: 'forbidden', message: 'No scoped operation was granted.' } },
        });
      }
      return route.fulfill({
        json: {
          items: url.pathname === '/api/v1/workspaces' && created ? [row] : [],
          has_more: false,
        },
      });
    });
    await page.goto('/console/connection');
    await page
      .getByRole('link', { name: 'Create a workspace in Administration', exact: true })
      .click();
    await expect(page.getByRole('heading', { name: 'Administration', exact: true })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Workspaces', exact: true })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(
      page.getByRole('button', { name: 'Management workspace', exact: true }),
    ).toHaveCount(0);
    await page.getByLabel('Name', { exact: true }).fill(row.name);
    await page.getByLabel('Slug', { exact: true }).fill(row.slug);
    await page.getByRole('button', { name: 'Create workspace', exact: true }).click();
    await expect(
      page.getByRole('rowheader', { name: `${row.name} ${row.slug}`, exact: true }),
    ).toBeVisible();
    expect(probes.length).toBeGreaterThan(0);
    expect(
      probes.every(
        (probe) => probe.action === 'tenant:Create' && probe.resource === 'orbitjob:*:*:tenant/*',
      ),
    ).toBe(true);
    expect(writes).toEqual(['/api/v1/tenants']);
    await page.getByRole('link', { name: 'OrbitJob', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Account', exact: true })).toBeVisible();
    await page.getByLabel('Workspace', { exact: true }).selectOption(id);
    await page.getByRole('button', { name: 'Open workspace', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Jobs', exact: true })).toBeVisible();
    expect(writes).toEqual(['/api/v1/tenants']);
  });

for (const allowed of [true, false, 'forbidden'] as const)
  test(`Administration uses workspace B metadata with grant=${allowed} while business requests stay in A`, async ({
    page,
  }) => {
    const other = '00000000000000000000000008';
    const targetedProbes: string[] = [];
    const businessTargets: string[] = [];
    await page.route('**/api/v1/auth/**', (route) => {
      if (new URL(route.request().url()).pathname.endsWith('/session'))
        return route.fulfill({
          json: {
            ...fixtureAccount,
            user: { ...fixtureAccount.user, installation_admin: false },
            workspaces: [
              ...fixtureAccount.workspaces,
              ...(allowed === 'forbidden'
                ? []
                : [{ id: other, name: 'Other workspace', slug: 'other-workspace', role: 'admin' }]),
            ],
          },
        });
      return route.fulfill({ json: { items: [] } });
    });
    await page.route('**/api/v1/**', (route) => {
      const url = new URL(route.request().url());
      if (url.pathname.startsWith('/api/v1/auth/')) return route.fallback();
      if (url.pathname === '/api/v1/identity') {
        const target = url.searchParams.get('tenant_id') || '';
        const actions = url.searchParams.getAll('action');
        const resources = url.searchParams.getAll('resource');
        if (actions.length) targetedProbes.push(target);
        if (target === other && allowed === 'forbidden')
          return route.fulfill({
            status: 403,
            json: {
              error: {
                code: 'forbidden',
                message: 'This account is not a member of this workspace.',
              },
            },
          });
        return route.fulfill({
          json: {
            ...fixtureIdentity,
            installation_admin: false,
            tenant_id: target,
            target_tenant_id: target,
            capabilities: actions.map((action, index) => ({
              action,
              resource: resources[index],
              allowed: target === other ? allowed === true : true,
            })),
          },
        });
      }
      if (url.pathname === '/api/v1/jobs')
        businessTargets.push(url.searchParams.get('tenant_id') || '');
      return route.fulfill({ json: { items: [], has_more: false } });
    });
    await page.goto(`/console/administration?panel=keys&workspace=${other}`);
    if (allowed === true)
      await expect(
        page.getByRole('heading', { name: 'Create API key', exact: true }),
      ).toBeVisible();
    else {
      await expect(page.getByRole('region', { name: 'Management access required' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Create API key', exact: true })).toHaveCount(
        0,
      );
    }
    expect(targetedProbes).toContain(other);
    expect(targetedProbes.every((id) => id === other)).toBe(true);
    await page
      .getByRole('navigation', { name: 'Main navigation' })
      .getByRole('link', { name: 'Jobs', exact: true })
      .click();
    await expect(page.getByRole('heading', { name: 'Jobs', exact: true })).toBeVisible();
    expect(businessTargets).toEqual([fixtureIdentity.tenant_id]);
  });
