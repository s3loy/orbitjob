import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

const base = (process.env.SITE_BASE || '/orbitjob').replace(/\/$/, '');

test('archived benchmark downloads the complete JSON payload', async ({ page, request }) => {
  const archive = `${base}/dev/bench/`;
  const response = await request.get(archive);
  test.skip(response.status() === 404 && !process.env.BENCHMARK_ARCHIVE, 'No benchmark archive in this build');
  expect(response.ok(), `${archive} returned HTTP ${response.status()}`).toBe(true);

  // Exercise the shipped page and data without depending on the chart CDN.
  await page.route('https://cdn.jsdelivr.net/npm/chart.js@*/dist/Chart.min.js', route => route.fulfill({
    contentType: 'text/javascript',
    body: 'window.Chart = function () {};',
  }));
  await page.goto(`${base}/benchmarks/`);
  await page.getByRole('link', { name: 'Open the recorded benchmark history', exact: true }).click();
  await expect(page).toHaveURL(archive);
  const button = page.getByRole('button', { name: 'Download data as JSON', exact: true });
  const compareDownload = async () => {
    const expected = await page.evaluate(() => JSON.stringify(Reflect.get(window, 'BENCHMARK_DATA'), null, 2));
    expect(expected).toBeTruthy();
    const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
    expect(download.suggestedFilename()).toBe('benchmark_data.json');
    const payload = await readFile(await download.path());
    expect(payload.byteLength, 'download size in bytes').toBe(Buffer.byteLength(expected));
    expect(payload.equals(Buffer.from(expected)), 'downloaded JSON matches the archive data').toBe(true);
    return JSON.parse(payload.toString('utf8'));
  };

  await compareDownload();
  const marker = 'Commit #42, 25% and %25, +?&/ 中文\n';
  await page.evaluate(value => { Reflect.get(window, 'BENCHMARK_DATA').downloadFixture = value; }, marker);
  expect((await compareDownload()).downloadFixture).toBe(marker);
});
