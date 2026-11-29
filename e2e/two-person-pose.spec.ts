import { openWorkspace } from './helpers/workspace';
import { readFileSync, mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { TryOnMaterial } from '../constants/tryOnMaterials';

const sample = readFileSync(new URL('./fixtures/sample.png', import.meta.url));
const catalog: TryOnMaterial[] = JSON.parse(
  readFileSync(new URL('../constants/tryOnMaterials.json', import.meta.url), 'utf8'),
);
const pair = catalog.find((item) => item.subjectCount === 2);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('bloom_language', 'en');
    localStorage.setItem('bloom_image_provider', 'openrouter');
    sessionStorage.setItem('bloom_openrouter_api_key', 'mock-pair-workflow-never-send');
  });
  await page.route(
    /https:\/\/(api\.openai\.com|openrouter\.ai|generativelanguage\.googleapis\.com)\//,
    (route) => route.abort(),
  );
});

test('invalid two-person pose links block generation and clearing preserves portraits on mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/multi-person?pose=missing-pose');
  await page.getByTestId('multi-person-file').setInputFiles([
    { name: 'one.png', mimeType: 'image/png', buffer: sample },
    { name: 'two.png', mimeType: 'image/png', buffer: sample },
  ]);
  await expect(page.getByTestId('multi-person-generate')).toBeDisabled();
  await expect(page.getByRole('alert')).toContainText('Choose another two-person pose');
  await page.getByLabel('Two-person pose (optional)').selectOption('');
  await expect(page.getByTestId('multi-person-generate')).toBeEnabled();
  await expect(page.locator('[data-testid="multi-person-upload"] img')).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

for (const width of [390, 1440]) {
  test(`reviewed paired reference routes to two portraits and sends exact bytes at ${width}px`, async ({
    page,
  }) => {
    expect(pair).toBeDefined();
    await page.setViewportSize({ width, height: 960 });
    await page.goto(`/materials/${pair!.id}`);
    await page.getByRole('button', { name: 'Use in two-person composition', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/multi-person\\?pose=${pair!.id}`));
    await page.reload();
    await expect(page.getByLabel('Two-person pose (optional)')).toHaveValue(pair!.id);
    const uploads = [
      { name: 'one.png', mimeType: 'image/png', buffer: sample },
      { name: 'two.png', mimeType: 'image/png', buffer: sample },
    ];
    await page.getByTestId('multi-person-file').setInputFiles(uploads.slice(0, 1));
    await expect(page.getByTestId('multi-person-generate')).toBeDisabled();
    await page.getByTestId('multi-person-file').setInputFiles(uploads.slice(1));
    await expect(page.locator('[data-testid=multi-person-pose] img')).toHaveJSProperty(
      'naturalWidth',
      1024,
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    mkdirSync('output/qa/neutral-128', { recursive: true });
    await page.screenshot({ path: `output/qa/neutral-128/pair-${width}.png`, fullPage: true });
    const calls: Array<{ prompt: string; input_references: unknown[] }> = [];
    await page.route('https://openrouter.ai/api/v1/images', async (route) => {
      calls.push(route.request().postDataJSON());
      await route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          data: [{ b64_json: sample.toString('base64'), media_type: 'image/png' }],
        }),
      });
    });
    await page.getByTestId('multi-person-generate').click();
    await expect.poll(() => calls.length).toBe(1);
    expect(calls[0].input_references).toHaveLength(3);
    expect(JSON.stringify(calls[0].input_references[2])).toContain(
      readFileSync(new URL(`../public/${pair!.image}`, import.meta.url)).toString('base64'),
    );
    expect(calls[0].prompt).toContain('Images 1 and 2 are the only identity portraits');
    await page.goto('/try-on');
    await openWorkspace(page, 'Reference library');
    await page.getByRole('searchbox', { name: 'Search references' }).fill('Two-person');
    await expect(page.getByTestId(`tryon-material-${pair!.id}`)).toHaveCount(0);
  });
}
