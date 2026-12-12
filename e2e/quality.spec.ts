import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
const image = {
  name: 'sample.png',
  mimeType: 'image/png',
  buffer: readFileSync(new URL('./fixtures/sample.png', import.meta.url)),
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('bloom_language', 'en');
    localStorage.setItem('bloom_image_provider', 'openrouter');
    sessionStorage.setItem('bloom_openrouter_api_key', 'mock-only');
  });
});
test('local comparison ranks images without sending them and permits removal', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let posts = 0;
  await page.route('https://openrouter.ai/**', (route) => {
    posts++;
    return route.abort();
  });
  await page.goto('/quality');
  await page.getByLabel(/Results to compare/).setInputFiles([image, { ...image, name: 'two.png' }]);
  await expect(page.locator('main article')).toHaveCount(2);
  await expect(page.getByText('Recommended', { exact: true })).toHaveCount(1);
  await page.getByRole('button', { name: 'Remove', exact: true }).first().click();
  await expect(page.locator('main article')).toHaveCount(1);
  await page.getByRole('button', { name: 'Clear wall' }).click();
  await expect(page.locator('main article')).toHaveCount(0);
  expect(posts).toBe(0);
});
test('series keeps references ordered and restores saved exclusions without API calls', async ({
  page,
}) => {
  const calls: Array<{ prompt: string; input_references: unknown[] }> = [];
  await page.route('https://openrouter.ai/api/v1/images', (route) => {
    calls.push(route.request().postDataJSON());
    return route.fulfill({
      json: {
        data: [{ b64_json: image.buffer.toString('base64'), media_type: 'image/png' }],
        usage: { cost: 0.025 },
      },
    });
  });
  await page.goto('/quality');
  await page.getByRole('button', { name: 'Portrait series' }).click();
  await page.getByLabel(/Add up to 4 views/).setInputFiles(image);
  await page.getByLabel('Creative brief').fill('Green velvet coat');
  await page.getByLabel('Negative prompt').fill('watermarks');
  await page.getByText(/Local prompt versions/).click();
  await page.getByRole('button', { name: 'Save prompt and exclusions' }).click();
  await page.getByLabel('Negative prompt').fill('changed');
  await page.getByRole('button', { name: 'Restore version' }).click();
  await expect(page.getByLabel('Negative prompt')).toHaveValue('watermarks');
  await page.getByLabel(/Scenes ·/).fill('By the sea\nIn the studio');
  expect(calls).toHaveLength(0);
  await page.getByRole('button', { name: /Generate × 2/ }).click();
  await expect(page.locator('main article')).toHaveCount(2);
  expect(calls).toHaveLength(2);
  expect(calls[0].input_references).toHaveLength(1);
  expect(calls[0].prompt).toContain('By the sea');
  expect(calls[1].prompt).toContain('In the studio');
  expect(calls[1].prompt).toContain('Avoid: watermarks');
  await expect(page.getByText('Reported $0.0250')).toHaveCount(2);
});

test('explicit retry leaves a successful paid output untouched', async ({ page }) => {
  const prompts: string[] = [];
  await page.route('https://openrouter.ai/api/v1/images', (route) => {
    prompts.push(route.request().postDataJSON().prompt);
    if (prompts.length === 2)
      return route.fulfill({ status: 503, json: { error: { message: 'temporary' } } });
    return route.fulfill({
      json: { data: [{ b64_json: image.buffer.toString('base64'), media_type: 'image/png' }] },
    });
  });
  await page.goto('/quality');
  await page.getByRole('button', { name: 'Product scenes' }).click();
  await page.getByLabel(/Add up to 4 views/).setInputFiles(image);
  await page.getByLabel(/Scenes ·/).fill('First scene\nSecond scene');
  await page.getByRole('button', { name: /Generate × 2/ }).click();
  await expect(page.locator('main article')).toHaveCount(1);
  await page.getByRole('button', { name: /Retry remaining × 1/ }).click();
  await expect(page.locator('main article')).toHaveCount(2);
  expect(prompts).toHaveLength(3);
  expect(prompts[0]).not.toEqual(prompts[1]);
  expect(prompts[1]).toEqual(prompts[2]);
});

test('benchmarks require compatible settings and isolate provider keys', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('bloom_openai_api_key', 'mock-openai'));
  const calls: string[] = [];
  for (const endpoint of [
    'https://openrouter.ai/api/v1/images',
    'https://api.openai.com/v1/images/edits',
  ]) {
    await page.route(endpoint, (route) => {
      calls.push(route.request().headers().authorization);
      return route.fulfill({
        json: { data: [{ b64_json: image.buffer.toString('base64'), media_type: 'image/png' }] },
      });
    });
  }
  await page.goto('/quality');
  await page.getByRole('button', { name: 'Model benchmark' }).click();
  await page.getByLabel(/Add up to 4 views/).setInputFiles(image);
  await page.getByRole('checkbox', { name: /openrouter .*flash-lite-image/ }).check();
  await page.getByRole('checkbox', { name: /openai .*gpt-image-1.5/ }).check();
  await page.getByRole('combobox', { name: 'Size' }).selectOption('4K');
  await expect(page.getByRole('button', { name: /Generate × 2/ })).toBeDisabled();
  expect(calls).toHaveLength(0);
  await page.getByRole('combobox', { name: 'Size' }).selectOption('1K');
  await page.getByRole('button', { name: /Generate × 2/ }).click();
  await expect(page.locator('main article')).toHaveCount(2);
  expect(calls).toEqual(['Bearer mock-only', 'Bearer mock-openai']);
});
