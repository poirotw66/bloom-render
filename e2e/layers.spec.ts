import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

const sample = new URL('./fixtures/sample.png', import.meta.url);
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('bloom_language', 'en');
    localStorage.setItem('bloom_image_provider', 'openrouter');
    sessionStorage.setItem('bloom_openrouter_api_key', 'mock-layer-test');
  });
});
async function rectangle(page: Page) {
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  const canvas = page.locator('.layer-stage canvas');
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.8, { steps: 4 });
  await page.mouse.up();
}
test('transfer into layers, mask, edit text, undo and reopen an editable file', async ({
  page,
}) => {
  await page.goto('/');
  await page.locator('#image-upload-start').setInputFiles(sample.pathname);
  await page.getByRole('button', { name: 'Open in layer editor' }).click();
  await expect(page).toHaveURL(/\/layers$/);
  await expect(page.locator('.layer-stack li')).toHaveCount(1);
  await rectangle(page);
  await page.getByRole('button', { name: 'Feather', exact: true }).click();
  await page.getByRole('button', { name: 'Reveal selection' }).click();
  await page.getByRole('button', { name: 'Add text', exact: true }).click();
  await page.getByRole('textbox', { name: 'Text', exact: true }).fill('Summer');
  await page.getByRole('button', { name: 'Duplicate', exact: true }).click();
  await expect(page.locator('.layer-stack li')).toHaveCount(3);
  await page.keyboard.press('Control+z');
  await expect(page.locator('.layer-stack li')).toHaveCount(2);
  const exportProject = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save project' }).click();
  const file = await exportProject;
  const data = JSON.parse(readFileSync((await file.path())!, 'utf8'));
  expect(data.layers[1].text).toBe('Summer');
  expect(data.layers[0].mask).toBe(1);
  expect(data.files).toHaveLength(2);
  await page.reload();
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Open project', exact: true }).click();
  await (
    await picker
  ).setFiles({
    name: file.suggestedFilename(),
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(data)),
  });
  await expect(page.locator('.layer-stack li')).toHaveCount(2);
  await expect(page.getByRole('textbox', { name: 'Text', exact: true })).toHaveValue('Summer');
  const image = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export image', exact: true }).click();
  expect((await image).suggestedFilename()).toBe('Bloom.png');
});
test('regional repaint makes one explicit request and inserts a masked layer on a phone', async ({
  page,
}) => {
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
  await page.goto('/layers');
  await page.locator('.layer-stack input[type=file]').setInputFiles(sample.pathname);
  await expect(page.locator('.layer-stack li')).toHaveCount(1);
  await rectangle(page);
  await page.getByRole('button', { name: 'AI', exact: true }).click();
  await page.getByLabel('Edit instructions').fill('Add a yellow flower');
  expect(calls).toBe(0);
  await page.getByRole('button', { name: 'Repaint selection' }).click();
  await expect(page.locator('.layer-stack li')).toHaveCount(2);
  await expect(page.locator('.layer-stack li').first()).toContainText('◐');
  expect(calls).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
