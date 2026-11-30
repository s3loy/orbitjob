import { expect, fixtureAccount, fixtureIdentity, test } from './support';
import type { Member } from '../src/api/accounts';
import { demoClient } from '../src/api/demo';
import { ulid } from 'ulid';

test.use({ baseURL: process.env.ORBITJOB_BROWSER_INSTALLED_URL || 'http://127.0.0.1:4174' });
const workspace = fixtureAccount.workspaces[0];
const teamMember: Member = {
  user: { id: '00000000000000000000000003', username: 'teammate', installation_admin: false },
  tenant_id: workspace.id,
  role: 'operator',
  status: 'active',
  policy_ids: ['00000000000000000000000017'],
};

test('workspace member search distinguishes accounts with the same display name', async ({
  page,
}) => {
  const another: Member = {
    ...teamMember,
    user: {
      ...teamMember.user,
      id: ulid(),
      username: 'approval-reviewer',
      display_name: 'Review Team',
    },
    role: 'viewer',
    policy_ids: [],
  };
  const original: Member = {
    ...teamMember,
    user: { ...teamMember.user, display_name: 'Review Team' },
    policy_ids: [],
  };
  const requests: string[] = [];
  await page.route('**/api/v1/**', (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.endsWith('/auth/session')) return route.fulfill({ json: fixtureAccount });
    if (path.endsWith('/auth/members')) {
      requests.push(request.method());
      return route.fulfill({ json: { items: [original, another] } });
    }
    if (path.endsWith('/identity')) return route.fallback();
    return route.fulfill({ json: { items: [] } });
  });

  await page.goto('/console/administration?panel=accounts');
  const search = page.getByRole('searchbox', { name: 'Find member' });
  await search.fill('  review TEAM  ');
  await expect(page.getByText('Showing 2 of 2 members')).toBeVisible();
  await expect(page.getByRole('row', { name: /Review Team.*teammate/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /Review Team.*approval-reviewer/ })).toBeVisible();

  await search.fill('APPROVAL-REVIEWER');
  await expect(page.getByText('Showing 1 of 2 members')).toBeVisible();
  await expect(page.getByRole('row', { name: /Review Team.*teammate/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Change access for approval-reviewer' }).click();
  const selected = page.getByRole('dialog', { name: 'Change approval-reviewer’s access' });
  await expect(selected).toBeVisible();
  await selected.getByRole('button', { name: 'Cancel', exact: true }).click();

  await search.fill('no-such-member');
  await expect(page.getByText('No members match this search.')).toBeVisible();
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(search).toHaveValue('');
  await expect(page.getByRole('row', { name: /Review Team.*teammate/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /Review Team.*approval-reviewer/ })).toBeVisible();
  expect(requests).toEqual(['GET']);
});

test('Accounts opens the exact assigned policy document without leaving the member', async ({
  page,
}) => {
  const policyID = teamMember.policy_ids![0];
  const unknownID = ulid();
  const policyName = 'Specific Job operator';
  const writes: string[] = [];
  const policyReads: string[] = [];
  await page.route('**/api/v1/**', (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() !== 'GET') writes.push(request.method());
    if (path.endsWith('/auth/session')) return route.fulfill({ json: fixtureAccount });
    if (path.endsWith('/auth/members'))
      return route.fulfill({
        json: { items: [{ ...teamMember, policy_ids: [policyID, unknownID] }] },
      });
    if (path.endsWith('/identity')) return route.fallback();
    if (path.endsWith('/policies')) {
      policyReads.push(path);
      return route.fulfill({
        json: {
          items: [
            {
              id: policyID,
              name: policyName,
              description: 'Execute the reviewed Job',
              platform: false,
              document: {
                version: '1',
                statement: [
                  {
                    effect: 'Allow',
                    action: ['job:Trigger'],
                    resource: ['orbitjob:self:*:job/42'],
                  },
                ],
              },
            },
          ],
        },
      });
    }
    return route.fulfill({ json: { items: [] } });
  });

  await page.goto('/console/administration?panel=accounts');
  const member = page.getByRole('row', { name: /teammate/ });
  const policy = member.getByRole('button', { name: policyName, exact: true });
  await expect(member.getByText('1 policy name unavailable', { exact: true })).toBeVisible();
  await policy.click();
  const dialog = page.getByRole('dialog', { name: policyName });
  await expect(dialog.getByText('Execute the reviewed Job', { exact: true })).toBeVisible();
  await expect(dialog.getByLabel('Saved policy JSON')).toContainText('orbitjob:self:*:job/42');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(policy).toBeFocused();
  await expect(page).toHaveURL(/\/console\/administration\?panel=accounts$/);
  expect(policyReads).toEqual([`/api/v1/tenants/${workspace.id}/policies`]);
  expect(writes).toEqual([]);
});

test('enabling a workspace member confirms exactly the saved access the administrator reviewed', async ({
  page,
}) => {
  const policyID = ulid();
  const replacementID = ulid();
  const policies = [
    { id: policyID, name: 'Temporary review' },
    { id: replacementID, name: 'Replacement review' },
  ];
  let record: Member = { ...teamMember, status: 'disabled', policy_ids: [policyID] };
  const patches: unknown[] = [];
  await page.route('**/api/v1/**', (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.endsWith('/auth/session')) return route.fulfill({ json: fixtureAccount });
    if (path.endsWith('/auth/members')) return route.fulfill({ json: { items: [record] } });
    if (path.endsWith('/identity')) return route.fallback();
    if (path.endsWith('/policies'))
      return route.fulfill({
        json: {
          items: policies.map((policy) => ({
            ...policy,
            description: '',
            platform: false,
            document: { version: '1', statement: [] },
          })),
        },
      });
    if (path.includes('/auth/members/') && request.method() === 'PATCH') {
      const input = request.postDataJSON();
      patches.push(input);
      if (input.expected_access?.policy_ids[0] !== record.policy_ids?.[0])
        return route.fulfill({
          status: 409,
          json: { error: { code: 'member_access_changed', message: 'Member access changed.' } },
        });
      record = { ...record, status: input.status };
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ json: { items: [] } });
  });

  await page.goto('/console/administration?panel=accounts');
  const row = page.getByRole('row', { name: /teammate/ });
  const open = row.getByRole('button', { name: 'Enable member', exact: true });
  const dialog = page.getByRole('alertdialog', { name: 'Enable workspace member?' });
  const confirm = dialog.getByRole('button', { name: 'Enable member and restore access' });
  await open.click();
  await expect(dialog).toContainText('Temporary review');
  await expect(dialog).toContainText('Change access');
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(open).toBeFocused();
  expect(patches).toEqual([]);

  await open.click();
  record = { ...record, policy_ids: [replacementID] };
  await confirm.click();
  await expect(dialog).toContainText('The saved access changed before confirmation.');
  await expect(confirm).toBeDisabled();
  expect(patches).toEqual([
    {
      tenant_id: workspace.id,
      status: 'active',
      expected_access: { role: 'operator', status: 'disabled', policy_ids: [policyID] },
    },
  ]);
  await dialog.getByRole('button', { name: 'Close and refresh', exact: true }).click();
  await expect(row).toContainText('Replacement review');
  await open.click();
  await expect(dialog).toContainText('Replacement review');
  await confirm.click();
  await expect(row.getByRole('cell', { name: 'Active', exact: true })).toBeVisible();
  expect(patches.at(-1)).toMatchObject({
    status: 'active',
    expected_access: { role: 'operator', status: 'disabled', policy_ids: [replacementID] },
  });
});

test('a shared Run confirms the workspace before reading the selected attempt', async ({
  page,
}) => {
  const source = { ...workspace, id: ulid(), name: 'Batch evidence', slug: 'batch-evidence' };
  const unavailable = ulid();
  const account = { ...fixtureAccount, workspaces: [workspace, source] };
  const sample = demoClient();
  const run = await sample.run('1042');
  sample.dispose();
  const reads: (string | null)[] = [];
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: account }));
  await page.route('**/api/v1/identity?*', (route) => {
    const tenant = new URL(route.request().url()).searchParams.get('tenant_id');
    const target = account.workspaces.find((entry) => entry.id === tenant) ?? workspace;
    return route.fulfill({
      json: {
        ...fixtureIdentity,
        tenant_id: target.id,
        target_tenant_id: target.id,
        tenant_name: target.name,
      },
    });
  });
  await page.route('**/api/v1/jobs**', (route) =>
    route.fulfill({
      status: 404,
      json: { error: { code: 'NOT_FOUND', message: 'Job unavailable' } },
    }),
  );
  await page.route('**/api/v1/instances/1042?*', (route) => {
    const target = new URL(route.request().url()).searchParams.get('tenant_id');
    reads.push(target);
    return route.fulfill({ json: { ...run, tenant_id: source.id } });
  });
  const attempt = run.attempts[0].attempt_number;
  await page.goto(`/console/runs/1042?attempt=${attempt}&workspace=${source.id}`);
  await expect(page.getByRole('heading', { name: 'Open shared Run' })).toBeVisible();
  expect(reads).toEqual([]);
  await page.getByRole('button', { name: 'Open Batch evidence', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Run #1042', exact: true })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: `Attempt ${attempt}`, exact: true }),
  ).toBeVisible();
  expect(reads).toEqual([source.id]);
  await page.getByRole('button', { name: 'Copy Run link', exact: true }).click();
  await expect(page.getByText('Run link copied.', { exact: true })).toBeVisible();
  const link = new URL(await page.evaluate(() => navigator.clipboard.readText()));
  expect(link.searchParams.get('workspace')).toBe(source.id);
  expect(link.searchParams.get('attempt')).toBe(String(attempt));
  await page.goto(`/console/runs/1042?attempt=${attempt}&workspace=${unavailable}`);
  await expect(
    page.getByRole('heading', { name: 'Run link unavailable', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /^Open / })).toHaveCount(0);
  expect(reads).toEqual([source.id]);
});

test('a shared Check result confirms the receiving workspace before any result read', async ({
  page,
}) => {
  const source = { ...workspace, id: ulid(), name: 'Check evidence', slug: 'check-evidence' };
  const account = { ...fixtureAccount, workspaces: [workspace, source] };
  const reads: (string | null)[] = [];
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: account }));
  await page.route('**/api/v1/identity?*', (route) => {
    const id = new URL(route.request().url()).searchParams.get('tenant_id');
    const active = account.workspaces.find((entry) => entry.id === id) ?? workspace;
    return route.fulfill({
      json: {
        ...fixtureIdentity,
        tenant_id: active.id,
        target_tenant_id: active.id,
        tenant_name: active.name,
      },
    });
  });
  await page.route('**/api/v1/check-runs/7?*', (route) => {
    reads.push(new URL(route.request().url()).searchParams.get('tenant_id'));
    return route.fulfill({
      json: {
        id: 7,
        check_id: 4,
        run_id: '',
        tenant_id: source.id,
        scheduled_at: '2026-11-27T01:05:00Z',
        created_at: '2026-11-27T01:05:30Z',
        status: 'failed',
        version: 1,
        output: {},
        evaluation_result: {},
      },
    });
  });

  await page.goto(`/console/check-results/7?workspace=${source.id}&context=inspection`);
  await expect(page.getByRole('heading', { name: 'Open shared Check result' })).toBeVisible();
  expect(reads).toEqual([]);
  await page.getByRole('button', { name: 'Open Check evidence', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Result #7', exact: true })).toBeVisible();
  expect(reads).toEqual([source.id]);
  await page.getByRole('button', { name: 'Copy Check result link', exact: true }).click();
  await expect(page.getByText('Check result link copied.', { exact: true })).toBeVisible();
  const address = new URL(await page.evaluate(() => navigator.clipboard.readText()));
  expect(address.pathname).toBe('/console/check-results/7');
  expect(address.searchParams.get('workspace')).toBe(source.id);
  expect(address.searchParams.get('context')).toBe('inspection');

  await page.goto(`/console/check-results/7?workspace=${ulid()}`);
  await expect(page.getByRole('heading', { name: 'Check result link unavailable' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Open / })).toHaveCount(0);
  expect(reads).toEqual([source.id]);
});

test('a workload permission check stays explicit when switching to its workspace', async ({
  page,
}) => {
  const source = { ...workspace, id: ulid(), name: 'Workflow source', slug: 'workflow-source' };
  const account = { ...fixtureAccount, workspaces: [workspace, source] };
  const probeRequests: { tenant: string | null; action: string | null; resource: string | null }[] =
    [];
  const resource = `orbitjob:${source.id}:*:workflow/31`;
  await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: account }));
  await page.route('**/api/v1/identity?*', (route) => {
    const params = new URL(route.request().url()).searchParams;
    const tenant = params.get('tenant_id');
    const current = account.workspaces.find((entry) => entry.id === tenant) ?? workspace;
    const action = params.get('action');
    const resource = params.get('resource');
    if (action) probeRequests.push({ tenant, action, resource });
    return route.fulfill({
      json: {
        ...fixtureIdentity,
        subject_type: 'user',
        tenant_id: current.id,
        target_tenant_id: current.id,
        tenant_name: current.name,
        capabilities: action && resource ? [{ action, resource, allowed: true }] : [],
      },
    });
  });
  await page.goto('/console/connection');
  const check = page.getByText('Check a permission', { exact: true });
  await check.click();
  const actionInput = page.getByRole('textbox', { name: 'Capability action', exact: true });
  const resourceInput = page.getByRole('textbox', { name: 'Capability resource', exact: true });
  const submit = page.getByRole('button', { name: 'Check policy grant', exact: true });
  await actionInput.fill('workflow:Get');
  await resourceInput.fill(resource);
  await expect(submit).toBeDisabled();
  expect(probeRequests).toEqual([]);
  const select = page.getByRole('button', { name: 'Switch to Workflow source', exact: true });
  await select.click();
  await expect(page.locator('.sidebar .workspace')).toContainText(source.name);
  await expect(page).toHaveURL(/\/console\/connection$/);
  await expect(actionInput).toHaveValue('workflow:Get');
  await expect(resourceInput).toHaveValue(resource);
  expect(probeRequests).toEqual([]);
  await submit.click();
  await expect(page.getByText('workflow:Get: Allowed by policy', { exact: true })).toBeVisible();
  expect(probeRequests).toEqual([{ tenant: source.id, action: 'workflow:Get', resource }]);

  await resourceInput.fill(`orbitjob:${ulid()}:*:workflow/31`);
  await expect(
    page.getByText('The workspace in this resource ARN is unavailable to your account.'),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /^Switch to / })).toHaveCount(0);
  await expect(submit).toBeDisabled();
  expect(probeRequests).toHaveLength(1);

  const managementResource = `orbitjob:${workspace.id}:*:policy/*`;
  await actionInput.fill('policy:List');
  await resourceInput.fill(managementResource);
  await submit.click();
  await expect(page.getByText('policy:List: Allowed by policy', { exact: true })).toBeVisible();
  expect(probeRequests.at(-1)).toEqual({
    tenant: source.id,
    action: 'policy:List',
    resource: managementResource,
  });
});

test('an administrator invites a workload author directly and later changes their access', async ({
  page,
}) => {
  let member = teamMember;
  const invitations: unknown[] = [];
  const changes: unknown[] = [];
  const policyReads: string[] = [];
  await page.route('**/api/v1/**', (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.endsWith('/auth/session')) return route.fulfill({ json: fixtureAccount });
    if (path.endsWith('/auth/invitations')) {
      invitations.push(request.postDataJSON());
      return route.fulfill({
        json: { token: 'example-token', expires_at: '2099-01-01T00:00:00Z' },
      });
    }
    if (path.endsWith('/auth/members')) return route.fulfill({ json: { items: [member] } });
    if (path.includes('/auth/members/') && request.method() === 'PATCH') {
      const input = request.postDataJSON();
      changes.push(input);
      member = { ...member, ...input };
      return route.fulfill({ status: 204 });
    }
    if (path.endsWith('/identity')) return route.fallback();
    if (path.endsWith('/policies')) {
      policyReads.push(path);
      return route.fulfill({
        status: 403,
        json: { error: { code: 'FORBIDDEN', message: 'Policy catalog is not granted' } },
      });
    }
    return route.fulfill({ json: { items: [] } });
  });

  await page.goto('/console/administration?panel=accounts');
  await page.getByLabel('What will they do?', { exact: true }).selectOption('build');
  await page.getByRole('button', { name: 'Invite by link', exact: true }).click();
  await page.getByLabel('Username (optional)').fill('colleague');
  await page.getByRole('button', { name: 'Create invitation', exact: true }).click();
  await expect(page.getByRole('region', { name: 'One-time account link' })).toBeVisible();
  expect(invitations).toEqual([
    {
      tenant_id: workspace.id,
      role: 'operator',
      username: 'colleague',
      policy_ids: ['00000000000000000000000017'],
    },
  ]);
  await page.getByRole('button', { name: 'Discard link', exact: true }).click();
  await page.getByRole('button', { name: 'Change access for teammate', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Workspace access', { exact: true })).toHaveValue('build');
  await dialog.getByLabel('Workspace access', { exact: true }).selectOption('review');
  await dialog.getByRole('button', { name: 'Save access', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('row', { name: /teammate/ })).toContainText('Review runs');
  expect(changes).toEqual([
    {
      tenant_id: workspace.id,
      role: 'viewer',
      policy_ids: ['00000000000000000000000015'],
      expected_access: {
        role: 'operator',
        status: 'active',
        policy_ids: ['00000000000000000000000017'],
      },
    },
  ]);
  expect(policyReads.length).toBeGreaterThan(0);
  expect(policyReads.every((path) => path === `/api/v1/tenants/${workspace.id}/policies`)).toBe(
    true,
  );
});

test('installation administration alone does not grant workspace invitations', async ({ page }) => {
  let memberReads = 0;
  await page.route('**/api/v1/auth/session', (route) =>
    route.fulfill({ json: { ...fixtureAccount, workspaces: [{ ...workspace, role: 'viewer' }] } }),
  );
  await page.route('**/api/v1/auth/members?*', (route) => {
    memberReads++;
    return route.fulfill({ status: 403 });
  });
  await page.goto('/console/administration?panel=accounts');
  await expect(page.getByRole('heading', { name: /Members of/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create invitation', exact: true })).toHaveCount(0);
  expect(memberReads).toBe(0);
});

test('same-name workspaces retain distinct chooser and member management targets', async ({
  page,
}) => {
  const other = { ...workspace, id: ulid(), slug: 'nightly-batch' };
  const members: string[] = [];
  let invitation: unknown;
  await page.route('**/api/v1/auth/session', (route) =>
    route.fulfill({ json: { ...fixtureAccount, workspaces: [workspace, other] } }),
  );
  await page.route('**/api/v1/workspaces?*', (route) =>
    route.fulfill({
      json: {
        items: [workspace, other].map((row) => ({ ...row, status: 'active' })),
        has_more: false,
      },
    }),
  );
  await page.route('**/api/v1/auth/members?*', (route) => {
    members.push(new URL(route.request().url()).searchParams.get('tenant_id') ?? '');
    return route.fulfill({ json: { items: [] } });
  });
  await page.route('**/api/v1/auth/invitations', (route) => {
    invitation = route.request().postDataJSON();
    return route.fulfill({ json: { token: 'example-token', expires_at: '2099-01-01T00:00:00Z' } });
  });
  await page.route('**/api/v1/identity*', (route) =>
    route.fulfill({ json: { ...fixtureIdentity, tenant_name: workspace.name } }),
  );

  await page.goto('/console/connection');
  const picker = page.getByRole('combobox', { name: 'Workspace', exact: true });
  for (const target of [workspace, other]) {
    await expect(
      picker.getByRole('option', { name: `${target.name} (${target.slug})`, exact: true }),
    ).toHaveAttribute('value', target.id);
  }

  await page.goto('/console/administration?panel=tenants');
  await page
    .getByRole('row', { name: /nightly-batch/ })
    .getByRole('button', { name: 'Manage members', exact: true })
    .click();
  await expect(page.getByRole('heading', { name: `Members of ${other.name}` })).toBeVisible();
  await expect(page.getByText(`Workspace slug ${other.slug}`, { exact: true })).toBeVisible();
  await expect.poll(() => members.at(-1)).toBe(other.id);
  members.length = 0;
  await page.reload();
  await expect(page.getByText(`Workspace slug ${other.slug}`, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Invite by link', exact: true }).click();
  await page.getByRole('button', { name: 'Create invitation', exact: true }).click();
  await expect(page.getByRole('region', { name: 'One-time account link' })).toBeVisible();
  expect(invitation).toMatchObject({ tenant_id: other.id });
  expect(members).not.toHaveLength(0);
  expect(members.every((id) => id === other.id)).toBe(true);
  await expect(page.locator('.sidebar .workspace')).toContainText(workspace.name);
});

test('an unavailable member workspace link does not open another workspace’s invitation form', async ({
  page,
}) => {
  let memberReads = 0;
  await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: fixtureAccount }));
  await page.route('**/api/v1/auth/members?*', (route) => {
    memberReads++;
    return route.fulfill({ json: { items: [] } });
  });
  await page.goto(`/console/administration?panel=accounts&members=${ulid()}`);
  await expect(
    page.getByText('You do not have an active membership in this workspace.', { exact: false }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create invitation', exact: true })).toHaveCount(0);
  expect(memberReads).toBe(0);
});

test('execution setup confirms the reported mapping without treating membership as readiness', async ({
  page,
}) => {
  let namespaces: string[] = [];
  await page.route('**/api/v1/auth/session', (route) => route.fulfill({ json: fixtureAccount }));
  await page.route('**/api/v1/identity*', (route) =>
    route.fulfill({
      json: {
        ...fixtureIdentity,
        namespace_metadata_available: true,
        workload_namespaces: namespaces,
      },
    }),
  );
  await page.route('**/api/v1/workspaces?*', (route) =>
    route.fulfill({ json: { items: [{ ...workspace, status: 'active' }], has_more: false } }),
  );
  await page.goto('/console/administration?panel=tenants');
  const setup = page.getByRole('region', { name: 'Workspace execution setup' });
  await expect(setup).toContainText('No execution namespace assigned.');
  await expect(setup).toContainText(workspace.id);
  namespaces = ['team-execution'];
  await setup.getByRole('button', { name: 'Recheck execution setup', exact: true }).click();
  await expect(setup).toContainText('Configured execution namespaces team-execution');
  await expect(setup.getByRole('button', { name: 'Copy workspace ID', exact: true })).toHaveCount(
    0,
  );
});
