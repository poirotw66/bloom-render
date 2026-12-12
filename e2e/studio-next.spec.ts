import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
const sample = new URL('./fixtures/sample.png', import.meta.url);
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('bloom_language', 'en');
    localStorage.setItem('bloom_image_provider', 'openrouter');
    sessionStorage.setItem('bloom_openrouter_api_key', 'mock-only');
  });
});
test('retry after reload resumes at first unfinished paid step and clear removes draft', async ({
  page,
}) => {
  let posts = 0;
  await page.route('https://openrouter.ai/api/v1/images', async (route) => {
    posts++;
    if (posts === 2)
      return route.fulfill({ status: 400, json: { error: { message: 'interrupted' } } });
    await route.fulfill({
      json: {
        data: [{ b64_json: readFileSync(sample).toString('base64'), media_type: 'image/png' }],
      },
    });
  });
  await page.goto('/workshop?tool=hair');
  await page.getByLabel('Add photos').setInputFiles(sample.pathname);
  await page.getByRole('button', { name: 'Add step' }).click();
  await page.locator('.ws-desktop select').first().selectOption('makeup');
  await page.getByRole('button', { name: 'Run workflow (1)' }).click();
  await expect(page.getByText(/Retry unfinished only · 1 AI/)).toBeVisible();
  expect(posts).toBe(2);
  await page.reload();
  await page.getByText('Load interrupted batch').click();
  await page.getByText(/Retry unfinished only · 1 AI/).click();
  await expect(page.locator('.ws-results article')).toHaveCount(1);
  expect(posts).toBe(3);
  await page.getByText('Clear photos').click();
  await page.locator('.workshop header a').click();
  await expect(page.getByText(/No drafts yet/)).toBeVisible();
});
test('branched local workflow persists completed steps', async ({ page }) => {
  await page.goto('/flows');
  await page.getByLabel('Select image').first().setInputFiles(sample.pathname);
  await page.getByText('Run remaining').click();
  await expect(page.getByText('Download outputs ZIP')).toBeVisible();
  await expect(page.getByText(/0 remaining/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/0 remaining/)).toBeVisible();
  await page.getByText('Clear project').click();
  await expect(page.getByText('Run remaining')).toBeDisabled();
});
test('local converter creates a set of images', async ({ page }) => {
  await page.goto('/convert');
  await page.getByLabel('Select up to 12 photos').setInputFiles(sample.pathname);
  await page.getByRole('button', { name: '512', exact: true }).click();
  await page.getByText('Convert & strip EXIF').click();
  await expect(page.locator('.ws-results article')).toHaveCount(2);
  await expect(page.getByText('1-sample-512.webp')).toBeVisible();
});
test('encrypted local restore adds a copy, WebDAV precondition blocks overwrite', async ({
  page,
}) => {
  await page.goto('/workshop');
  await page.getByLabel('Add photos').setInputFiles(sample.pathname);
  await expect(page.getByText('Clear photos')).toBeVisible();
  await page.locator('.workshop header a').click();
  await expect(page.getByRole('button', { name: 'Save copy' })).toBeVisible();
  await page.goto('/vault');
  await expect(page.getByText(/1 drafts/)).toBeVisible();
  await page.getByLabel(/Password ·/).fill('local-test-password');
  const file = page.waitForEvent('download');
  await page.getByText('Export encrypted file').click();
  const encrypted = await (await file).path();
  expect(readFileSync(encrypted).includes(Buffer.from('sample.png'))).toBe(false);
  page.on('dialog', (d) => d.accept());
  await page.getByLabel('Restore file').setInputFiles(encrypted);
  await expect(page.getByText(/2 drafts/)).toBeVisible();
  let latest = '"one"',
    writes = 0;
  await page.route('**/dav/studio.bloom', (route) => {
    if (route.request().method() === 'PUT') {
      writes++;
      expect(route.request().headers()['if-match']).toBe('"one"');
      latest = '"two"';
      return route.fulfill({ status: 204, headers: { etag: latest } });
    }
    return route.fulfill({ headers: { etag: latest }, body: '' });
  });
  await page.getByLabel('Destination').selectOption('dav');
  await page.getByLabel(/Bearer token/).fill('test-token');
  await page.getByText('Check remote').click();
  await page.getByText('Upload backup').click();
  await expect(page.getByText('"two"')).toBeVisible();
  latest = '"three"';
  await page.getByText('Upload backup').click();
  await expect(page.getByText(/Remote changed/)).toBeVisible();
  expect(writes).toBe(1);
  await page.getByText('Delete all local data').click();
  await page.waitForURL('/');
  await page.goto('/vault');
  await expect(page.getByText(/0 drafts/)).toBeVisible();
});

// Small synthetic gradients encoded as HEVC still and uncompressed linear DNG.
test('decodes HEIC and DNG with local codecs and displays EXIF', async ({ page }) => {
  await page.goto('/convert');
  await page
    .getByLabel('Select up to 12 photos')
    .setInputFiles(
      ['heic', 'dng'].map((ext) => new URL('./fixtures/ramp.' + ext, import.meta.url).pathname),
    );
  await page.getByText(/ramp.dng ·/).click();
  await expect(page.getByText(/Make · Bloom/)).toBeVisible();
  await page.getByText('Convert & strip EXIF').click();
  await expect(page.getByText(/64 × 64 ·/)).toBeVisible();
  await expect(page.getByText(/128 × 128 ·/)).toBeVisible();
});
test('Drive auto upload on reconnect is opt-in, encrypted, and restorable as a copy', async ({
  page,
  context,
}) => {
  let encrypted: Buffer | undefined,
    uploads = 0;
  await page.route('https://www.googleapis.com/**', async (route) => {
    const request = route.request();
    expect(request.headers()['authorization']).toBe('Bearer mock-drive');
    if (request.method() === 'POST') {
      const body = request.postDataBuffer()!;
      expect(body.includes('sample.png')).toBe(false);
      expect(body.includes('appDataFolder')).toBe(true);
      encrypted = body.subarray(body.indexOf('BLM1'), body.lastIndexOf('\r\n--bloom-'));
      uploads++;
      return route.fulfill({ json: { id: 'abc' } });
    }
    if (request.url().includes('alt=media')) return route.fulfill({ body: encrypted });
    return route.fulfill({
      json: {
        files: encrypted
          ? [{ id: 'abc', modifiedTime: 'test-revision', size: encrypted.length }]
          : [],
      },
    });
  });
  await page.goto('/workshop');
  await page.getByLabel('Add photos').setInputFiles(sample.pathname);
  await expect(page.getByText('Clear photos')).toBeVisible();
  await page.locator('.workshop header a').click();
  await expect(page.getByRole('button', { name: 'Save copy' })).toBeVisible();
  await page.goto('/vault');
  page.on('dialog', (d) => d.accept());
  await page.getByLabel(/Password ·/).fill('local-test-password');
  await page.getByLabel('Destination').selectOption('drive');
  await page.getByLabel(/Bearer token/).fill('mock-drive');
  await page.getByText('Check remote').click();
  await expect(page.getByText('No remote backup')).toBeVisible();
  await page.getByLabel(/Auto-upload/).selectOption('15');
  await context.setOffline(true);
  expect(uploads).toBe(0);
  await context.setOffline(false);
  await expect(page.getByText(/test-revision/)).toBeVisible();
  await page.getByText('Import remote copy').click();
  await expect(page.getByText(/2 drafts/)).toBeVisible();
  expect(uploads).toBe(1);
});
