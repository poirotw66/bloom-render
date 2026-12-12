import { writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test.use({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
test('material search uses one deferred worker and bounded thumbnail pages', async ({
  page,
}, testInfo) => {
  await page.addInitScript(() => localStorage.setItem('bloom_language', 'en'));
  const workers: string[] = [];
  page.on('worker', (worker) => workers.push(worker.url()));
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  await page.goto('/materials');
  const cards = page.locator('article[data-material-group]');
  await expect(cards).toHaveCount(24);
  const workerCount = () => workers.filter((url) => url.includes('materialSearch.worker')).length;
  expect(workerCount()).toBe(0);
  const search = page.getByRole('searchbox', { name: 'Search materials' });
  const start = performance.now();
  await search.fill('absent-query-123');
  await search.fill('ＯＸＦＯＲＤ 白色');
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText('Oxford shirt');
  const firstSearchMs = performance.now() - start;
  await search.fill('LNG-0144');
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText('LNG-0144');
  const img = cards.first().locator('img').first();
  await img.scrollIntoViewIfNeeded();
  await expect
    .poll(() => img.evaluate((node) => (node as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0);
  if (process.env.PLAYWRIGHT_DEV !== 'true') {
    await expect(img).toHaveAttribute('src', /previews\/materials\/outfit-lng-0144\.webp$/);
    expect(
      await img.evaluate((node) => (node as HTMLImageElement).naturalWidth),
    ).toBeLessThanOrEqual(320);
  }
  await search.clear();
  await expect(cards).toHaveCount(24);
  expect(workerCount()).toBe(1);
  const { metrics } = await cdp.send('Performance.getMetrics');
  const stats = {
    firstSearchMs,
    cards: await cards.count(),
    ...Object.fromEntries(
      metrics
        .filter(({ name }) => ['JSHeapUsedSize', 'Nodes', 'ScriptDuration'].includes(name))
        .map(({ name, value }) => [name, value]),
    ),
  };
  const path = testInfo.outputPath('mobile-material-search.json');
  await writeFile(path, JSON.stringify(stats));
  await testInfo.attach('mobile-material-search', { contentType: 'application/json', path });
});

test('a missing display preview falls back to the original without changing the selection', async ({
  page,
}) => {
  test.skip(
    process.env.PLAYWRIGHT_DEV === 'true',
    'Display derivatives are generated at build time.',
  );
  await page.addInitScript(() => localStorage.setItem('bloom_language', 'en'));
  await page.route('**/previews/materials/outfit-lng-0144.webp', (route) => route.abort());
  await page.goto('/materials');
  await page.getByRole('searchbox', { name: 'Search materials' }).fill('LNG-0144');
  const img = page.locator('article[data-material-group="outfit-lng-0144"] img').first();
  await img.scrollIntoViewIfNeeded();
  await expect(img).toHaveAttribute('src', /images\/tryon-materials\/outfit-lng-0144\.webp$/);
  await expect
    .poll(() => img.evaluate((node) => (node as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(320);
  await page.getByTestId('basket-add-outfit-lng-0144').click();
  await expect(page.getByTestId('basket-add-outfit-lng-0144')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});
