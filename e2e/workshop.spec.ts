import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
const sample = new URL('./fixtures/sample.png', import.meta.url);
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('bloom_language', 'en');
    localStorage.setItem(
      'bloom_image_provider',
      location.search.includes('tool=remove') ? 'openai' : 'openrouter',
    );
    sessionStorage.setItem('bloom_openrouter_api_key', 'mock-only');
  });
});
test('two local steps on two files, ZIP, named copy and resume', async ({ page }) => {
  await page.goto('/workshop');
  await page
    .getByLabel('Add photos')
    .setInputFiles([
      sample.pathname,
      new URL('../public/examples/editor-before.webp', import.meta.url).pathname,
    ]);
  await page.getByRole('button', { name: 'Add step' }).click();
  await page.locator('.ws-desktop select').first().selectOption('brand');
  await page.locator('.ws-desktop').getByLabel('Signature').fill('Bloom');
  await page.getByRole('button', { name: 'Run workflow (2)' }).click();
  await expect(page.locator('.ws-results article')).toHaveCount(2);
  const zip = page.waitForEvent('download');
  await page.getByText('Download ZIP').click();
  expect((await zip).suggestedFilename()).toBe('Bloom.zip');
  await page.locator('.workshop header a').click();
  page.once('dialog', (d) => d.accept('Test workflow'));
  await page.getByRole('button', { name: 'Save copy' }).click();
  await expect(page.getByText('Test workflow')).toBeVisible();
  await page.reload();
  await page.locator('article').filter({ hasText: 'Test workflow' }).getByText('Resume').click();
  await expect(page.getByRole('button', { name: 'Run workflow (2)' })).toBeEnabled();
  await page.getByRole('button', { name: '2. Brand kit' }).click();
  await expect(page.locator('.ws-desktop').getByLabel('Signature')).toHaveValue('Bloom');
});
test('mobile settings sheet, explicit AI dispatch, and privacy switch', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let calls = 0;
  await page.route('https://openrouter.ai/api/v1/images', async (route) => {
    calls++;
    await route.fulfill({
      json: {
        data: [{ b64_json: readFileSync(sample).toString('base64'), media_type: 'image/png' }],
      },
    });
  });
  await page.goto('/drafts');
  await page.getByLabel('Autosave drafts').uncheck();
  await page.goto('/workshop?tool=hair');
  await page.getByLabel('Add photos').setInputFiles(sample.pathname);
  await page.getByText('Configure step').click();
  await page.getByRole('dialog').getByLabel('Art direction').fill('short hair');
  await page.getByText('Done', { exact: true }).click();
  await expect(page.getByText(/Paid AI calls: 1/)).toBeVisible();
  expect(calls).toBe(0);
  await page.getByRole('button', { name: 'Run workflow (1)' }).click();
  await expect(page.locator('.ws-results article')).toHaveCount(1);
  expect(calls).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.locator('.workshop header a').click();
  await expect(page.getByText(/No drafts yet/)).toBeVisible();
});
test('object removal and outpainting use reference edits on providers without mask support', async ({
  page,
}) => {
  await page.addInitScript(() => sessionStorage.setItem('bloom_openai_api_key', 'mock-only'));
  let posts = 0;
  await page.route('https://api.openai.com/v1/images/edits', async (route) => {
    posts++;
    await route.fulfill({
      json: { data: [{ b64_json: readFileSync(sample).toString('base64') }] },
    });
  });
  await page.goto('/workshop?tool=remove');
  await page.getByLabel('Add photos').setInputFiles(sample.pathname);
  await page.getByRole('button', { name: 'Add step' }).click();
  await page.locator('.ws-desktop select').first().selectOption('extend');
  await expect(page.getByText(/Paid AI calls: 2 · openai/)).toBeVisible();
  await page.getByRole('button', { name: 'Run workflow (1)' }).click();
  await expect(page.locator('.ws-results article')).toHaveCount(1);
  expect(posts).toBe(2);
});
