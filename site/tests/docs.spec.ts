import { expect, test } from '@playwright/test';
import { documentationSourceBranch } from '../scripts/site-config.mjs';

const base = (process.env.SITE_BASE || '/orbitjob').replace(/\/$/, '');
const path = (route = '') => `${base}/${route}`;

for (const [locale, title] of [['', 'OrbitJob documentation'], ['zh-cn/', 'OrbitJob 文档']]) {
  test(`the ${locale || 'English'} documentation identifies its source and edits the selected branch`, async ({ page }) => {
    const branch = documentationSourceBranch();
    await page.goto(path(locale));
    const notice = page.locator('.version-notice');
    if (branch === 'dev') await expect(notice).toContainText('dev');
    else await expect(notice).not.toContainText(/\bmain\b|开发分支|development branch/i);
    const commits = await notice.locator('a[href*="/commit/"]').evaluateAll(links => links.map(link => link.getAttribute('href')));
    for (const commit of commits) expect(commit).toMatch(/^https:\/\/github\.com\/s3loy\/orbitjob\/commit\/[a-f0-9]{40}$/);

    await page.getByRole('link', { name: locale ? '安装 OrbitJob' : 'Install OrbitJob', exact: true }).click();
    const source = locale ? 'site/i18n/zh-CN/topics/getting-started.md' : 'docs/getting-started.md';
    await expect(page.locator(`a[href="https://github.com/s3loy/orbitjob/blob/${branch}/${source}"]`)).toBeVisible();
    if (branch === 'dev') await expect(page.locator('.sl-banner')).toContainText(locale ? 'dev 开发分支' : 'Development');
    else await expect(page.locator('.sl-banner')).toHaveCount(0);
    await page.goto(path(`${locale}docs/reference/http/`));
    await expect(page.locator(`a[href="https://github.com/s3loy/orbitjob/blob/${branch}/api/openapi.yaml"]`)).toBeVisible();
    if (branch === 'dev') await expect(page.locator('.sl-banner')).toContainText(locale ? 'dev 开发分支' : 'Development');
    else await expect(page.locator('.sl-banner')).toHaveCount(0);
  });

  test(`the ${locale || 'English'} docs entry opens the matching home without JavaScript`, async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    try {
      const page = await context.newPage();
      await page.goto(`http://127.0.0.1:18433${path(`${locale}docs/`)}`);
      await expect(page).toHaveURL(`http://127.0.0.1:18433${path(locale)}`);
      await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
      await expect(page.locator('main a[href="https://github.com/s3loy/orbitjob/releases"]')).toBeVisible();
    } finally {
      await context.close();
    }
  });

  test(`the ${locale || 'English'} reference index links to all four resource schemas`, async ({ page }) => {
    await page.goto(path(`${locale}docs/reference/`));
    const content = page.locator('main .sl-markdown-content');
    for (const [resource, kind] of [['scheduledjobs', 'ScheduledJob'], ['jobruns', 'JobRun'], ['workflowjobs', 'WorkflowJob'], ['workflowruns', 'WorkflowRun']]) {
      const url = path(`${locale}docs/reference/kubernetes/${resource}/`);
      await expect(content.locator(`a[href="${url}"]`)).toHaveText(new RegExp(`^${kind} `));
    }
  });

  test(`the ${locale || 'English'} Workflow guide opens the Workflow cancellation procedure`, async ({ page }) => {
    const cancellation = path(`${locale}docs/tasks/cancel-a-run/#workflow-run`);
    await page.goto(path(`${locale}docs/tasks/functions-and-workflows/`));
    await page.locator(`main a[href="${cancellation}"]`).first().click();
    await expect(page).toHaveURL(cancellation);
    await expect(page.locator('#workflow-run')).toBeInViewport();
    const commands = page.locator('main .expressive-code');
    await expect(commands.filter({ hasText: '/api/v1/workflows/$WORKFLOW_ID/runs/$PARENT_RUN_ID' })).toHaveCount(1);
    await expect(commands.filter({ hasText: '$RUN_URL/cancel' })).toHaveCount(1);
  });
}

test('documentation entry leads to installation and architecture without a demo route', async ({ page }, testInfo) => {
  await page.goto(path());
  await expect(page.getByRole('heading', { name: 'OrbitJob documentation', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Search', exact: true })).toBeEnabled();
  await expect(page.locator('a[href*="/demo/"]')).toHaveCount(0);
  await expect(page.locator('.start-paths article').first().getByRole('link')).toHaveText('Install OrbitJob');
  await expect(page.getByRole('link', { name: 'Run your first job', exact: true })).toHaveAttribute('href', path('docs/tutorials/first-job/'));
  await page.screenshot({ path: testInfo.outputPath('documentation-desktop.png') });
  await page.getByRole('link', { name: 'Install OrbitJob', exact: true }).click();
  await expect(page).toHaveURL(path('docs/getting-started/'));
  await expect(page.getByRole('heading', { level: 1, name: 'Getting started', exact: true })).toBeVisible();
  const setup = page.locator('main .sl-markdown-content');
  await expect(setup).toContainText('bash scripts/quickstart.sh');
  await expect(setup).toContainText('kind-orbitjob-dev');
  await expect(setup).toContainText('http://localhost:18080/console/');
  await expect(setup).toContainText('hello from OrbitJob');
  await page.screenshot({ path: testInfo.outputPath('getting-started-desktop.png') });
  await page.goto(path('docs/concepts/architecture/'));
  await expect(page.getByRole('heading', { level: 1, name: 'Architecture' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('architecture-desktop.png') });
});

test('complete API index leads through request, responses and a linked schema', async ({ page }, testInfo) => {
  await page.goto(path('docs/reference/http/'));
  await expect(page.getByRole('heading', { level: 1, name: 'API reference', exact: true })).toBeVisible();
  await page.locator('main').getByRole('link', { name: 'POST /api/v1/jobs/{id}/trigger', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Trigger a manual run', exact: true })).toBeVisible();
  const content = page.locator('.sl-markdown-content');
  await expect(content).toContainText('job:Trigger');
  await expect(content).toContainText('X-OrbitJob-Idempotency-Key');
  await expect(content.getByRole('heading', { name: 'Request', exact: true })).toBeVisible();
  await expect(content.getByRole('heading', { name: 'Responses', exact: true })).toBeVisible();
  await expect(content.getByRole('heading', { name: /401.*Unauthorized/ })).toHaveCount(1);
  await page.screenshot({ path: testInfo.outputPath('api-operation-desktop.png') });
  await content.getByRole('link', { name: 'TriggerResult', exact: true }).first().click();
  await expect(page).toHaveURL(new RegExp(`${base}/docs/reference/http/schemas/triggerresult/`));
  await expect(page.getByRole('heading', { level: 1, name: 'TriggerResult', exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'occurrence_key', exact: true })).toBeVisible();
  await expect(content.getByRole('heading', { name: 'Complete schema', exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('api-schema-desktop.png') });
  await content.getByRole('link', { name: 'POST /api/v1/jobs/{id}/trigger', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Trigger a manual run', exact: true })).toBeVisible();
});

for (const locale of ['', 'zh-cn/']) {
  test(`the ${locale || 'English'} execution templates copy an installation-local request with a stable key`, async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    for (const [operation, endpoint] of [
      ['triggerjob', 'jobs/$ID/trigger'],
      ['triggerworkflow', 'workflows/$ID/runs'],
      ['invokefunction', 'functions/$ID/invoke'],
    ]) {
      await page.goto(path(`${locale}docs/reference/http/operations/${operation}/`));
      const example = page.locator('.expressive-code').filter({ hasText: 'curl --request POST' });
      await example.getByRole('button', { name: locale ? '复制到剪贴板' : /copy/i }).click();
      const clipboard = await page.evaluate(() => navigator.clipboard.readText());
      expect(clipboard).toContain('curl --request POST');
      expect(clipboard).toContain(`$ORBITJOB_API_URL/api/v1/${endpoint}`);
      expect(clipboard).toContain('Authorization: Bearer $ORBITJOB_API_KEY');
      expect(clipboard).toContain('X-OrbitJob-Idempotency-Key: ${REQUEST_KEY:?}');
    }
  });
}

test('keyboard search finds a complete API operation and opens its documentation', async ({ page }, testInfo) => {
  await page.goto(path());
  await expect(page.getByRole('button', { name: 'Search', exact: true })).toBeEnabled();
  await page.keyboard.press('ControlOrMeta+k');
  const dialog = page.getByRole('dialog', { name: 'Search', exact: true });
  await expect(dialog).toBeVisible();
  const input = dialog.getByRole('textbox', { name: 'Search', exact: true });
  await expect(input).toBeFocused();
  await input.fill('Trigger a manual run');
  const result = dialog.locator(`a[href*="/docs/reference/http/operations/triggerjob/"]`).first();
  await expect(result).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('api-search-desktop.png') });
  await result.click();
  await expect(page).toHaveURL(new RegExp(`${base}/docs/reference/http/operations/triggerjob/`));
  await expect(page.getByRole('heading', { level: 1, name: 'Trigger a manual run', exact: true })).toBeVisible();
});

test('320px navigation and theme remain usable with keyboard focus', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto(path());
  await expect(page.getByRole('heading', { name: 'OrbitJob documentation', exact: true })).toBeVisible();
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to content', exact: true });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press('Enter');
  const menu = page.getByRole('button', { name: /Menu/ });
  await menu.click();
  const sidebar = page.locator('#starlight__sidebar');
  await expect(sidebar).toBeVisible();
  const theme = sidebar.getByRole('combobox', { name: /theme/i });
  await theme.selectOption('dark');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.screenshot({ path: testInfo.outputPath('mobile-navigation-dark.png') });
  await theme.selectOption('light');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await sidebar.locator('summary').filter({ hasText: /^Reference$/ }).click();
  await sidebar.getByRole('link', { name: 'HTTP API', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'API reference', exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('api-index-mobile320.png') });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('static API documentation and spec remain available without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  try {
    await page.goto(`http://127.0.0.1:18433${path('docs/reference/http/operations/triggerjob/')}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Trigger a manual run', exact: true })).toBeVisible();
    await expect(page.locator('.sl-markdown-content')).toContainText('Authorization: Bearer $ORBITJOB_API_KEY');
    await page.goto(`http://127.0.0.1:18433${path('api/')}`);
    await page.getByRole('link', { name: 'Searchable API documentation', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'API reference', exact: true })).toBeVisible();
    const spec = await context.request.get(`http://127.0.0.1:18433${path('openapi.json')}`);
    expect(spec.ok()).toBe(true);
    expect((await spec.json()).paths['/api/v1/jobs/{id}/trigger'].post.operationId).toBe('triggerJob');
  } finally {
    await context.close();
  }
});
