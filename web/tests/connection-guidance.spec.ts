import { expect, test, signIn } from './support';
test.use({ baseURL: process.env.ORBITJOB_BROWSER_INSTALLED_URL || 'http://127.0.0.1:4174' });

test('regular account entry leads with sign-in and password recovery', async ({ page }) => {
  await page.goto('/console/connection');
  await expect(page.getByRole('heading', { name: 'Sign in to OrbitJob' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Have a workspace invitation?' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Forgot password?', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy request details' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Contact account support' })).toHaveCount(0);
  await page.getByText('Use a reset link', { exact: true }).click();
  const link = page.getByLabel('Password reset link', { exact: true });
  await link.fill('https://wrong-installation.invalid/console/connection#reset=test-capability');
  await page.getByRole('button', { name: 'Open reset link', exact: true }).click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'Paste a complete account link' }),
  ).toBeVisible();
  await link.fill(new URL('/console/connection#reset=test-capability', page.url()).href);
  await page.getByRole('button', { name: 'Open reset link', exact: true }).click();
  await expect(page.getByLabel('New password', { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/connection$/);
  await expect(page.getByLabel('API key', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /bootstrap|initial key/i })).toHaveCount(0);
});

test('a password setup link sets the password then returns to normal sign-in', async ({ page }) => {
  let submitted: unknown;
  await page.route('**/api/v1/auth/password/reset', (route) => {
    submitted = route.request().postDataJSON();
    return route.fulfill({ status: 204 });
  });
  const password = 'private-password-setup-fixture';
  await page.goto('/console/connection#password-setup=private-setup-token');
  await expect(page.getByRole('heading', { name: 'Set your password' })).toBeVisible();
  await expect(page).toHaveURL(/\/connection$/);
  await page.getByLabel('New password', { exact: true }).fill(password);
  await page.getByLabel('Confirm password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Set password', exact: true }).click();
  expect(submitted).toEqual({ token: 'private-setup-token', password });
  await expect(page.getByRole('heading', { name: 'Sign in to OrbitJob' })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('Password set.');
});

test('configured account support gets the sign-in details without a password', async ({ page }) => {
  await page.route('**/api/v1/auth/session', (route) =>
    route.fulfill({
      json: {
        authenticated: false,
        initialized: true,
        recovery_contact: 'mailto:help@example.test',
        workspaces: [],
      },
    }),
  );
  await page.goto('/console/connection');
  await page.getByLabel('Username', { exact: true }).fill('workspace-user');
  await page.getByLabel('Password', { exact: true }).fill('must-not-appear');
  await page.getByRole('link', { name: 'Forgot password?' }).click();
  const href = await page
    .getByRole('link', { name: 'Contact account support' })
    .getAttribute('href');
  const contact = new URL(href!);
  expect(contact.protocol).toBe('mailto:');
  expect(contact.pathname).toBe('help@example.test');
  expect(contact.searchParams.get('body')).toContain('workspace-user');
  expect(contact.searchParams.get('body')).toContain(new URL(page.url()).origin);
  expect(contact.searchParams.get('body')).not.toContain('must-not-appear');

  await page.getByRole('link', { name: 'Recover installation access' }).click();
  await expect(page.getByRole('heading', { name: 'Recover installation access' })).toBeVisible();
  await expect(page.getByText('Administrator recovery', { exact: true })).toBeVisible();
  await expect(page.getByText(/execute commands in the Admin Pod/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy command', exact: true })).toHaveCount(0);
  await expect(page.getByLabel('Release namespace', { exact: true })).toHaveCount(0);
  await page.getByText('Use a recovery link', { exact: true }).click();
  await page
    .getByLabel('Administrator recovery link')
    .fill(new URL('/console/connection#setup=test-capability', page.url()).href);
  await page.getByRole('button', { name: 'Open recovery link' }).click();
  await expect(page.getByRole('heading', { name: 'Recover administrator account' })).toBeVisible();
  await expect(page).toHaveURL(/\/connection$/);
});

test('first sign-in uses the kubectl command in the installation Helm output', async ({ page }) => {
  await page.goto('/console/connection');
  await page.getByRole('link', { name: 'First sign-in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'First sign-in', exact: true })).toBeVisible();
  await expect(page.getByLabel('Username', { exact: true })).toHaveValue('admin');
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
  await expect(page.getByText('admin', { exact: true })).toBeVisible();
  await expect(page.getByText(/run the kubectl command.*Helm output/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy command', exact: true })).toHaveCount(0);
  await page.getByText('Find the Helm output', { exact: true }).click();
  await expect(
    page.getByText('helm get notes RELEASE -n NAMESPACE', { exact: true }),
  ).toBeVisible();
  await expect(page.getByText('helm list --all-namespaces', { exact: true })).toBeVisible();
  await page.getByText('After the first sign-in', { exact: true }).click();
  await expect(
    page.getByText(/remove the Secret that delivered the initial password/),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Back to sign in', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
});

test('an uninitialized installation needs an installer-issued setup capability', async ({
  page,
}) => {
  await page.route('**/api/v1/auth/session', (route) =>
    route.fulfill({ json: { authenticated: false, initialized: false, workspaces: [] } }),
  );
  await page.goto('/console/connection');
  await expect(
    page.getByRole('heading', { name: 'Finish installation setup', level: 1 }),
  ).toBeVisible();
  await expect(page.getByLabel('Password', { exact: true })).toHaveCount(0);
  await expect(page.getByText('one-time setup link', { exact: false })).toBeVisible();
  await page.getByText('Create the first setup link', { exact: true }).click();
  await expect(page.getByText('Manual setup', { exact: true })).toBeVisible();
  await expect(page.getByText(/execute commands in the Admin Pod/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy command', exact: true })).toHaveCount(0);
});

test('failed password login clears the password and gives generic recovery', async ({ page }) => {
  await page.route('**/api/v1/auth/login', (route) =>
    route.fulfill({
      status: 401,
      json: { error: { code: 'unauthorized', message: 'Invalid credentials' } },
    }),
  );
  await page.goto('/console/connection');
  await signIn(page, 'private-invalid-password');
  await expect(page.getByRole('alert')).toContainText('Sign in failed.');
  await expect(page.getByLabel('Password', { exact: true })).toHaveValue('');
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain(
    'private-invalid-password',
  );
});

for (const width of [320, 390])
  test(`account guidance stays readable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/console/connection');
    await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  });
