import { openWorkspace } from './helpers/workspace';
import { readFileSync, mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import type { TryOnMaterial } from '../constants/tryOnMaterials';

const sample = readFileSync(new URL('./fixtures/sample.png', import.meta.url));
const catalog: TryOnMaterial[] = JSON.parse(
  readFileSync(new URL('../constants/tryOnMaterials.json', import.meta.url), 'utf8'),
);
const pair = catalog.find((item) => item.subjectCount === 2);

test.beforeEach(async ({ page }, info) => {
  await page.addInitScript(
    ({ language, hasKey }) => {
      localStorage.setItem('bloom_language', language);
      localStorage.setItem('bloom_image_provider', 'openrouter');
      if (hasKey)
        sessionStorage.setItem('bloom_openrouter_api_key', 'mock-pair-workflow-never-send');
      else sessionStorage.removeItem('bloom_openrouter_api_key');
    },
    {
      language: info.title.includes('Chinese') ? 'zh-TW' : 'en',
      hasKey: !info.title.includes('missing key'),
    },
  );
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
  await page.getByRole('button', { name: 'Clear pose', exact: true }).click();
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
    await expect(
      page.getByRole('heading', { name: '2. Pose reference (optional)', exact: true }),
    ).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`pose=${pair!.id}`));
    const uploads = [
      { name: 'one.png', mimeType: 'image/png', buffer: sample },
      { name: 'two.png', mimeType: 'image/png', buffer: sample },
    ];
    await page.getByTestId('multi-person-file').setInputFiles(uploads.slice(0, 1));
    await expect(page.getByTestId('multi-person-generate')).toBeDisabled();
    await page.getByTestId('multi-person-file').setInputFiles(uploads.slice(1));
    await expect(page.locator('.multi-pose-preview')).toHaveJSProperty('naturalWidth', 256);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const workspace = await page.getByTestId('multi-person-page').boundingBox();
    const main = await page.locator('#main-content').boundingBox();
    expect(Math.abs(workspace!.x - main!.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(workspace!.width - main!.width)).toBeLessThanOrEqual(2);
    if (width >= 1024) {
      const upload = await page.getByTestId('multi-person-upload').boundingBox();
      const pose = await page.getByTestId('multi-person-pose').boundingBox();
      expect(pose!.x).toBeGreaterThan(upload!.x);
      expect(Math.abs(pose!.y - upload!.y)).toBeLessThanOrEqual(2);
      const generation = await page.getByTestId('multi-person-generate').evaluate((element) => ({
        bottom: element.getBoundingClientRect().bottom + scrollY,
        height: innerHeight,
      }));
      expect(generation.bottom).toBeLessThanOrEqual(generation.height);
    }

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

for (const width of [320, 390, 768, 1024, 1440]) {
  test(`visual pose selection and photo replacement preserve identity order at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 960 });
    await page.goto(`/multi-person?pose=${pair!.id}`);
    await expect(page.getByTestId('multi-person-readiness')).toContainText('Add 2 more portraits');
    await page.getByTestId('multi-person-file').setInputFiles([
      { name: 'one.png', mimeType: 'image/png', buffer: sample },
      { name: 'two.png', mimeType: 'image/png', buffer: sample },
    ]);
    await page.getByText('Browse poses (55)', { exact: true }).click();
    await page.getByLabel('Search two-person poses').fill('nothing-matches-this-pose');
    await expect(page.getByText('0 poses found', { exact: true })).toBeVisible();
    await page.getByLabel('Search two-person poses').fill('');
    await page.getByLabel('Posture type').selectOption('standing');
    const alternate = catalog.find(
      (item) =>
        item.subjectCount === 2 && item.pose?.posture === 'standing' && item.id !== pair!.id,
    )!;
    await page.getByRole('button', { name: `Use pose: ${alternate.title}`, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`pose=${alternate.id}`));
    await expect(page.locator('.multi-pose-browser summary')).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(page.locator('.multi-pose-browser summary')).toBeFocused();
    expect(
      await page
        .locator('.multi-pose-browser summary')
        .evaluate((element) => parseFloat(getComputedStyle(element).outlineWidth)),
    ).toBeGreaterThanOrEqual(2);
    await expect(page.locator('[data-testid=multi-person-upload] img')).toHaveCount(2);
    const replacement = Buffer.concat([sample, Buffer.from('replacement-photo')]);
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Replace photo 2', exact: true }).click();
    await (
      await chooser
    ).setFiles({ name: 'replacement.png', mimeType: 'image/png', buffer: replacement });
    const calls: Array<{ input_references: unknown[] }> = [];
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
    await expect(page.getByTestId('multi-person-result')).toBeVisible();
    expect(calls).toHaveLength(1);
    expect(JSON.stringify(calls[0].input_references[0])).toContain(sample.toString('base64'));
    expect(JSON.stringify(calls[0].input_references[1])).toContain(replacement.toString('base64'));
    expect(JSON.stringify(calls[0].input_references[2])).toContain(
      readFileSync(new URL(`../public/${alternate.image}`, import.meta.url)).toString('base64'),
    );
    await page.locator('.multi-style-browser summary').click();
    await page.getByTestId('multi-person-template-graduation-group').click();
    await expect(page.locator('.multi-style-browser')).toHaveJSProperty('open', false);
    await expect(page.locator('.multi-style-browser summary')).toBeFocused();
    await expect(page.getByTestId('multi-person-result')).toHaveCount(0);
    await expect(page.locator('[data-testid=multi-person-upload] img')).toHaveCount(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const workspace = await page.getByTestId('multi-person-page').boundingBox();
    const main = await page.locator('#main-content').boundingBox();
    expect(Math.abs(workspace!.x - main!.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(workspace!.width - main!.width)).toBeLessThanOrEqual(2);
    if (width >= 1024) {
      const upload = await page.getByTestId('multi-person-upload').boundingBox();
      const pose = await page.getByTestId('multi-person-pose').boundingBox();
      expect(pose!.x).toBeGreaterThan(upload!.x);
      expect(Math.abs(pose!.y - upload!.y)).toBeLessThanOrEqual(2);
      const generation = await page.getByTestId('multi-person-generate').evaluate((element) => ({
        bottom: element.getBoundingClientRect().bottom + scrollY,
        height: innerHeight,
      }));
      expect(generation.bottom).toBeLessThanOrEqual(generation.height);
    }

    const touchTargets = await page
      .getByTestId('multi-person-page')
      .locator('button:visible, summary:visible, a:visible')
      .evaluateAll((elements) =>
        elements.map((element) => {
          const rect = element.getBoundingClientRect();
          return { text: element.textContent, width: rect.width, height: rect.height };
        }),
      );
    expect(touchTargets.filter((target) => target.width < 44 || target.height < 44)).toEqual([]);
    mkdirSync('output/qa/duo-workflow', { recursive: true });
    await page.screenshot({ path: `output/qa/duo-workflow/workflow-${width}.png`, fullPage: true });
    if (width === 390 || width === 1440) {
      const accessibility = await new AxeBuilder({ page })
        .include('[data-testid=multi-person-page]')
        .analyze();
      expect(accessibility.violations).toEqual([]);
    }
  });
}

test('Chinese paired workflow searches neutral poses and names each portrait action', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/multi-person?pose=${pair!.id}`);
  await page.getByTestId('multi-person-file').setInputFiles([
    { name: 'one.png', mimeType: 'image/png', buffer: sample },
    { name: 'two.png', mimeType: 'image/png', buffer: sample },
  ]);
  await expect(page.getByRole('button', { name: '更換照片 2', exact: true })).toBeVisible();
  await page.getByText('看圖挑選姿勢（55 款）', { exact: true }).click();
  await page.getByLabel('搜尋雙人姿勢').fill('平衡');
  await expect(page.getByRole('button', { name: /^使用姿勢：/ }).first()).toBeVisible();
  await page
    .getByRole('button', { name: /^使用姿勢：/ })
    .first()
    .click();
  await expect(page.getByTestId('multi-person-readiness')).toContainText('人物照與風格已備妥');
  await expect(page.locator('[data-testid=multi-person-upload] img')).toHaveCount(2);
});

test('missing key blocks paid generation and explains the setup action', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/multi-person?pose=${pair!.id}`);
  await page.getByTestId('multi-person-file').setInputFiles([
    { name: 'one.png', mimeType: 'image/png', buffer: sample },
    { name: 'two.png', mimeType: 'image/png', buffer: sample },
  ]);
  await expect(page.getByTestId('multi-person-generate')).toBeDisabled();
  await expect(page.getByTestId('multi-person-readiness')).toContainText(/key/i);
  await expect(
    page.getByTestId('api-key-notice').getByRole('button', { name: 'Open settings', exact: true }),
  ).toBeVisible();
  const accessibility = await new AxeBuilder({ page })
    .include('[data-testid=multi-person-page]')
    .analyze();
  expect(accessibility.violations).toEqual([]);
});

test('a failed deferred result toolbar preserves the generated image and original download', async ({
  page,
}) => {
  await page.route('**/ResultActions-*.js', (route) => route.abort());
  await page.goto(`/multi-person?pose=${pair!.id}`);
  await page.getByTestId('multi-person-file').setInputFiles([
    { name: 'one.png', mimeType: 'image/png', buffer: sample },
    { name: 'two.png', mimeType: 'image/png', buffer: sample },
  ]);
  await page.route('https://openrouter.ai/api/v1/images', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        data: [{ b64_json: sample.toString('base64'), media_type: 'image/png' }],
      }),
    }),
  );
  await page.getByTestId('multi-person-generate').click();
  await expect(page.getByTestId('multi-person-result-img')).toBeVisible();
  const fallback = page.getByRole('link', { name: 'Download original', exact: true });
  await expect(fallback).toBeVisible();
  await expect(fallback).toHaveAttribute(
    'href',
    `data:image/png;base64,${sample.toString('base64')}`,
  );
  await expect(page.locator('[data-testid=multi-person-upload] img')).toHaveCount(2);
});

test('cancelling while deferred generation code loads sends no provider request', async ({
  page,
}) => {
  let release!: () => void;
  let moduleUrl = '';
  let providerCalls = 0;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/runImageGeneration-*.js', async (route) => {
    moduleUrl = route.request().url();
    await held;
    await route.continue();
  });
  await page.route('https://openrouter.ai/api/v1/images', (route) => {
    providerCalls++;
    return route.abort();
  });
  await page.goto(`/multi-person?pose=${pair!.id}`);
  await page.getByTestId('multi-person-file').setInputFiles([
    { name: 'one.png', mimeType: 'image/png', buffer: sample },
    { name: 'two.png', mimeType: 'image/png', buffer: sample },
  ]);
  await page.getByTestId('multi-person-generate').click();
  await expect.poll(() => moduleUrl).not.toBe('');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  release();
  await page.evaluate(async (url) => {
    await import(/* @vite-ignore */ url);
  }, moduleUrl);
  expect(providerCalls).toBe(0);
  await expect(page.getByText('Generation cancelled.', { exact: true })).toBeVisible();
  await expect(page.locator('[data-testid=multi-person-upload] img')).toHaveCount(2);
});
