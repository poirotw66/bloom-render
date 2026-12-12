import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';

const photo = {
  name: 'view.png',
  mimeType: 'image/png',
  buffer: readFileSync(new URL('./fixtures/sample.png', import.meta.url)),
};
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('bloom_language', 'en');
    localStorage.setItem('bloom_image_provider', 'openrouter');
  });
});

test('character photos survive reload and attach as one sheet with identity guidance', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => sessionStorage.setItem('bloom_openrouter_api_key', 'mock-local'));
  let request = '';
  await page.route('https://openrouter.ai/api/v1/images', (route) => {
    request = route.request().postData() ?? '';
    return route.fulfill({
      json: { data: [{ b64_json: photo.buffer.toString('base64'), media_type: 'image/png' }] },
    });
  });
  await page.goto('/generate');
  const openProfiles = async () => {
    await page.getByText('Prompt, photography & characters', { exact: true }).click();
    await page.getByText(/^Character profiles/).click();
  };
  await openProfiles();
  await page.getByLabel('Profile name (local only)').fill('Local secret');
  await page.getByLabel('Appearance and outfit').fill('A green velvet coat');
  await page.getByLabel('Front', { exact: true }).setInputFiles(photo);
  await expect(page.getByLabel('Include Front')).toBeChecked();
  await page.getByLabel('Left', { exact: true }).setInputFiles(photo);
  await expect(page.getByLabel('Include Left')).toBeChecked();
  await page.getByRole('button', { name: 'Save all views' }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await page.reload();
  await openProfiles();
  await page.getByLabel('Choose profile').selectOption({ label: 'Local secret' });
  await page.getByRole('button', { name: 'Attach reference × 2' }).click();
  await expect(page.getByTestId('generate-prompt')).toHaveValue('A green velvet coat');
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Delete profile' }).click();
  await expect(page.getByText(/^Character profiles · 0/)).toBeVisible();
  expect(request).toBe('');
  await page.getByRole('button', { name: 'Generate Image', exact: true }).click();
  await expect.poll(() => request).toContain('Character sheet');
  expect(request).not.toContain('Local secret');
  expect(request).toContain('image/jpeg');
});

test('image budget persists across reload and blocks an over-limit request before dispatch', async ({
  page,
}) => {
  let calls = 0;
  await page.route('https://openrouter.ai/api/v1/images', (route) => {
    calls++;
    return route.abort();
  });
  await page.goto('/generate');
  await page.getByTestId('api-key-notice').getByRole('button', { name: 'Open settings' }).click();
  await page.getByLabel('Monthly image budget').fill('0.01');
  await page.getByRole('button', { name: 'Save budget' }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await page.addInitScript(() => sessionStorage.setItem('bloom_openrouter_api_key', 'mock-local'));
  await page.reload();
  await page.getByTestId('generate-prompt').fill('A green coat');
  await page.getByRole('button', { name: 'Generate Image', exact: true }).click();
  await expect(page.getByText(/Monthly image budget reached/).first()).toBeVisible();
  expect(calls).toBe(0);
});
