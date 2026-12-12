import { openWorkspace } from './helpers/workspace';
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
const sample = readFileSync(new URL('./fixtures/sample.png', import.meta.url));

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('bloom_language', 'en');
    localStorage.setItem('bloom_image_provider', 'openrouter');
    sessionStorage.setItem('bloom_openrouter_api_key', 'mock-key-not-used');
  });
});

test('restore rejects a corrupt image and accepts a subsequent valid file', async ({ page }) => {
  await page.goto('/restore');
  const input = page.locator('#restore-image-upload');
  await input.setInputFiles({
    name: 'bad.png',
    mimeType: 'image/png',
    buffer: Buffer.from('corrupt'),
  });
  await expect(page.getByText(/Could not read this image/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Restore photo' })).toHaveCount(0);
  await input.setInputFiles({ name: 'ok.png', mimeType: 'image/png', buffer: sample });
  await expect(page.getByRole('button', { name: 'Restore photo' })).toBeEnabled();
  await expect(page.getByText(/Could not read this image/)).toHaveCount(0);
});

test('presets, tool transfer and searchable favorites survive navigation', async ({ page }) => {
  await page.route('https://openrouter.ai/api/v1/images', (route) =>
    route.fulfill({
      json: { data: [{ b64_json: sample.toString('base64'), media_type: 'image/png' }] },
    }),
  );
  await page.goto('/generate');
  const prompt = page.getByTestId('generate-prompt');
  await prompt.fill('A silver moon');
  await page.getByRole('button', { name: /^Image settings/ }).click();
  await page.getByRole('button', { name: '3:4', exact: true }).click();
  await page.getByRole('button', { name: '2', exact: true }).click();
  await page.getByText(/^My presets/).click();
  await page.getByLabel('Preset name').fill('Moonlight');
  await page.getByRole('button', { name: 'Save preset' }).click();
  await page.reload();
  await page.getByText(/^My presets/).click();
  await page.getByRole('button', { name: /^Moonlight/ }).click();
  await expect(prompt).toHaveValue('A silver moon');
  await expect(page.getByRole('button', { name: /^Image settings/ })).toContainText(
    '3:4 · 2 images',
  );
  await page.getByRole('button', { name: 'Generate Image', exact: true }).click();
  const first = page.locator('main article').first();
  await first.getByText('Continue in another tool').click();
  await first.getByRole('button', { name: 'Local Enhance' }).click();
  await expect(page).toHaveURL(/\/enhance$/);
  await expect(page.getByRole('img', { name: 'Preview', exact: true })).toBeVisible();
  await page.goto('/try-on');
  await page
    .getByTestId('tryon-clothing-input')
    .setInputFiles({ name: 'shirt.png', mimeType: 'image/png', buffer: sample });
  await expect(page.locator('.tryon-clothing-thumb img')).toBeVisible();
  await openWorkspace(page, 'Draft');
  await expect(page.getByTestId('tryon-draft-status')).toContainText('saved');
  await page.keyboard.press('Escape');
  await page.goto('/history');
  await page.getByRole('button', { name: 'Favorite result 1', exact: true }).click();
  await page.getByLabel('Tags for result 1', { exact: true }).fill('night-sky');
  await page.reload();
  await page.getByRole('button', { name: 'Favorites', exact: true }).click();
  await page.getByRole('searchbox').fill('night-sky');
  await expect(page.locator('main article')).toHaveCount(1);
  await page.getByText('Continue in another tool').click();
  await first.getByRole('button', { name: 'Try-On', exact: true }).click();
  await expect(page.locator('.tryon-person-drop img').first()).toBeVisible();
  await expect(page.locator('.tryon-clothing-thumb img')).toBeVisible();
});

test('text generation can be cancelled before any image arrives', async ({ page }) => {
  let release!: () => void;
  const blocked = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('https://openrouter.ai/api/v1/images', async (route) => {
    await blocked;
    await route
      .fulfill({
        json: { data: [{ b64_json: sample.toString('base64'), media_type: 'image/png' }] },
      })
      .catch(() => {});
  });
  await page.goto('/generate');
  await page.getByTestId('generate-prompt').fill('Blue bird');
  const request = page.waitForRequest('https://openrouter.ai/api/v1/images');
  await page.getByRole('button', { name: 'Generate Image', exact: true }).click();
  await request;
  try {
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Generate Image', exact: true })).toBeEnabled();
  } finally {
    release();
  }
  await expect(page.getByTestId('generate-prompt')).toHaveValue('Blue bird');
});

test('session tasks retry the failed slot from the history panel', async ({ page }) => {
  let count = 0;
  await page.route('https://openrouter.ai/api/v1/images', (route) => {
    count++;
    return count === 2
      ? route.fulfill({ status: 400, json: { error: { message: 'Invalid request' } } })
      : route.fulfill({
          json: { data: [{ b64_json: sample.toString('base64'), media_type: 'image/png' }] },
        });
  });
  await page.goto('/generate');
  await page.getByTestId('generate-prompt').fill('Blue sky');
  await page.getByRole('button', { name: /^Image settings/ }).click();
  await page.getByRole('button', { name: '2', exact: true }).click();
  await page.getByRole('button', { name: 'Generate Image', exact: true }).click();
  await expect(page.getByText('Generated 1 of 2 images')).toBeVisible();
  await page.getByRole('button', { name: 'Generation History', exact: true }).click();
  const panel = page.getByRole('dialog', { name: 'Generation History' });
  await panel.getByText(/Session tasks.*Partial/).click();
  await panel.getByRole('button', { name: 'Retry 1 failed' }).click();
  await expect(panel.getByText(/Session tasks.*Complete/)).toBeVisible();
  expect(count).toBe(3);
  await expect(panel.locator('article')).toHaveCount(2);
});
