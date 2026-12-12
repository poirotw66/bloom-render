import { test, expect } from '@playwright/test';
import { fileURLToPath } from 'node:url';

test.use({ serviceWorkers: 'block' });
for (const fallback of [false, true]) {
  test(
    'local conversion preserves PNG output ' +
      (fallback ? 'without workers' : 'with browser acceleration'),
    async ({ page, browserName }) => {
      await page.addInitScript((disable) => {
        localStorage.setItem('bloom_language', 'en');
        if (disable) Object.defineProperty(window, 'Worker', { value: undefined });
      }, fallback);
      const requests: string[] = [];
      page.on('request', (request) => requests.push(request.url()));
      await page.goto('/convert');
      await page
        .locator('input[type=file]')
        .first()
        .setInputFiles(fileURLToPath(new URL('./fixtures/sample.png', import.meta.url)));
      await page.getByRole('combobox', { name: 'Format' }).selectOption('png');
      await page.getByRole('button', { name: /Convert .*strip EXIF/i }).click();
      const output = page.locator('.ws-results article').first();
      const image = output.locator('img').first();
      await expect
        .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
        .toBeGreaterThan(0);
      await expect(output).toContainText('.png');
      if (fallback) await expect(output).toContainText('canvas');
      else if (browserName === 'chromium') await expect(output).toContainText('worker');
      expect(
        requests.some((url) =>
          /libraw\.wasm|heic-to|openrouter\.ai|api\.openai\.com|generativelanguage/.test(url),
        ),
      ).toBe(false);
    },
  );
}

test('a zero saturation adjustment converts opaque red to the same luminance on every backend', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('bloom_language', 'en'));
  await page.goto('/convert');
  const source = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ff0000';
    ctx.fillRect(0, 0, 640, 512);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles({
      name: 'color.png',
      mimeType: 'image/png',
      buffer: Buffer.from(source, 'base64'),
    });
  await page.getByRole('combobox', { name: 'Format' }).selectOption('png');
  const slider = page.getByRole('slider', { name: /Saturation/ });
  await slider.press('Home');
  await expect(slider).toHaveValue('0');
  await page.getByRole('button', { name: /Convert .*strip EXIF/i }).click();
  const pixel = await page
    .locator('.ws-results article img')
    .first()
    .evaluate(async (image: HTMLImageElement) => {
      await image.decode();
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(image, 0, 0);
      return Array.from(ctx.getImageData(1, 1, 1, 1).data);
    });
  expect(pixel).toEqual([54, 54, 54, 255]);
});
