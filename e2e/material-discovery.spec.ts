import { expect, test } from '@playwright/test';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { openWorkspace } from './helpers/workspace';

const catalogCount = JSON.parse(
  readFileSync(new URL('../constants/tryOnMaterials.json', import.meta.url), 'utf8'),
).length;

const cards = 'article[data-material-group]';
test.beforeEach(async ({ page }) => {
  mkdirSync('output/qa/material-discovery', { recursive: true });
  await page.addInitScript(() => {
    localStorage.setItem('bloom_language', 'en');
  });
});

test('bounded pages retain basket and batch selection across pages', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/materials');
  await expect(page.locator(cards)).toHaveCount(24);
  writeFileSync(
    'output/qa/material-discovery/after.json',
    JSON.stringify(
      {
        viewport: '1440x900',
        route: '/materials',
        filters: 'all',
        totalCatalog: catalogCount,
        renderedCards: await page.locator(cards).count(),
        pageSize: 24,
        measurement: 'DOM articles after ready; no latency claim',
      },
      null,
      2,
    ),
  );
  await page.getByTestId('basket-add-white-oxford-shirt').click();
  await page.getByRole('button', { name: 'Batch selection', exact: true }).click();
  await page.getByTestId('material-batch-toggle-white-oxford-shirt').click();
  await page.getByRole('button', { name: 'Next page', exact: true }).first().focus();
  await page.keyboard.press('Enter');
  const second = page.locator('[data-testid^="material-batch-toggle-"]').first();
  const secondId = await second.getAttribute('data-testid');
  await second.click();
  await expect(page.getByTestId('material-batch-toolbar')).toContainText('2 selected');
  await page.getByRole('button', { name: 'Previous page', exact: true }).first().click();
  await expect(page.getByTestId('material-batch-toggle-white-oxford-shirt')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: 'Next page', exact: true }).first().click();
  await expect(page.getByTestId(secondId!)).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Done selecting', exact: true }).click();
  await page.getByRole('button', { name: 'Previous page', exact: true }).first().click();
  await expect(page.getByTestId('basket-add-white-oxford-shirt')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('compound facets restore page, filters and position after detail and reload', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/materials');
  await page.getByRole('combobox', { name: 'Material type', exact: true }).selectOption('clothing');
  await page
    .getByRole('combobox', { name: 'Clothing category', exact: true })
    .selectOption('outfit');
  await page.getByText('More filters', { exact: true }).click();
  await page.getByRole('combobox', { name: 'Season (source)', exact: true }).selectOption('winter');
  await page
    .getByRole('combobox', { name: 'Contains color (incl. accessories)', exact: true })
    .selectOption('black');
  await page.getByRole('button', { name: 'Next page', exact: true }).first().click();
  await expect(page.getByText(/Page 2 of/).first()).toBeVisible();
  const details = page.locator(cards).first().getByRole('link');
  const href = await details.getAttribute('href');
  await details.click();
  await expect(page).toHaveURL(new RegExp(href! + '$'));
  const savedY = await page.evaluate(
    () => JSON.parse(sessionStorage.getItem('bloom_material_browser')!).scrollY,
  );
  await page.goBack();
  await expect(page.getByText(/Page 2 of/).first()).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Season (source)', exact: true })).toHaveValue(
    'winter',
  );
  await expect(
    page.getByRole('combobox', { name: 'Contains color (incl. accessories)', exact: true }),
  ).toHaveValue('black');
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(savedY);
  await page.reload();
  await expect(page.getByText(/Page 2 of/).first()).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Season (source)', exact: true })).toHaveValue(
    'winter',
  );
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect
    .poll(() =>
      page.locator(`${cards} img`).evaluateAll((images) => {
        const visible = images.filter((image) => {
          const rect = image.getBoundingClientRect();
          return rect.bottom > 0 && rect.top < innerHeight;
        });
        return (
          visible.length > 0 &&
          visible.every(
            (image) =>
              (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0,
          )
        );
      }),
    )
    .toBe(true);
  await page.screenshot({ path: 'output/qa/material-discovery/1440.png' });
  writeFileSync(
    'output/qa/material-discovery/filtered-after.json',
    JSON.stringify(
      {
        viewport: '1440x900',
        route: '/materials',
        renderedCards: await page.locator(cards).count(),
        pageSize: 24,
        measurement: 'DOM articles after ready; no latency claim',
      },
      null,
      2,
    ),
  );
  await page
    .getByRole('combobox', { name: 'Contains color (incl. accessories)', exact: true })
    .selectOption('blue');
  await expect(page.getByText(/references · Showing 1–/).first()).toBeVisible();
});

test('selected exact depth pose stays selected across picker pages', async ({ page }) => {
  await page.goto('/materials/standing-study-back-depth');
  await page.getByTestId('basket-add-standing-study-back-depth').click();
  await page.getByRole('button', { name: 'Continue to try-on', exact: true }).click();
  const library = await openWorkspace(page, 'Reference library');
  await library.getByRole('button', { name: 'Pose', exact: true }).click();
  await expect(library.getByTestId('tryon-material-standing-study-back-depth')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await library.getByRole('button', { name: 'Next page', exact: true }).first().click();
  await expect(library.locator(cards)).toHaveCount(24);
  await library.getByRole('button', { name: 'Previous page', exact: true }).first().click();
  await expect(library.getByTestId('tryon-material-standing-study-back-depth')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('mobile catalog shows search, type and the first add action before scrolling', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/materials');
  const first = page.locator(cards).first();
  const add = first.getByRole('button', { name: 'Add to basket', exact: true });
  await expect(page.getByRole('searchbox', { name: 'Search materials' })).toBeInViewport({
    ratio: 1,
  });
  await expect(page.getByRole('combobox', { name: 'Material type' })).toBeInViewport({ ratio: 1 });
  await expect(first.getByRole('heading', { name: 'Oxford shirt' })).toBeInViewport({ ratio: 1 });
  await expect(first.getByRole('img')).toBeInViewport({ ratio: 1 });
  await expect(add).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await add.click();
  await expect(first.getByRole('button', { name: 'Remove from basket' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  const tools = page.getByRole('button', { name: 'Material tools', exact: true });
  const batch = page.getByRole('button', { name: 'Batch selection', exact: true });
  await expect(tools).toHaveAttribute('aria-expanded', 'false');
  await expect(batch).toBeHidden();
  await tools.press('Enter');
  await expect(tools).toHaveAttribute('aria-expanded', 'true');
  await expect(batch).toBeVisible();
  await expect(page.getByRole('button', { name: 'Favorites only', exact: true })).toBeVisible();
  await tools.press('Enter');

  const next = page.getByRole('button', { name: 'Next page', exact: true });
  await expect(next).toHaveCount(1);
  await expect(next).not.toBeInViewport();
  await next.click();
  await expect(page.getByText(/Page 2 of/).filter({ visible: true })).toBeVisible();
  await expect(first.getByRole('heading')).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'Previous page', exact: true }).click();
  await expect(first.getByRole('button', { name: 'Remove from basket' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('mobile facets and page controls fit the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/materials');
  await page.getByRole('combobox', { name: 'Material type', exact: true }).selectOption('clothing');
  await expect(page.getByTestId('basket-add-white-oxford-shirt')).toBeInViewport({ ratio: 1 });
  await expect
    .poll(() =>
      page
        .locator(`${cards} img`)
        .first()
        .evaluate((image) => (image as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);
  await page.screenshot({ path: 'output/qa/material-discovery/390-default.png' });
  await page.getByText('More filters', { exact: true }).click();
  await page.getByRole('combobox', { name: 'Season (source)', exact: true }).selectOption('spring');
  await page.getByRole('combobox', { name: 'Style / details', exact: true }).selectOption('knit');
  await expect(page.getByRole('option', { name: 'Office', exact: true })).toHaveCount(0);
  await expect(page.locator(cards)).toHaveCount(24);
  for (const width of [390, 320, 768]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const controls = page.getByRole('button', { name: 'Next page', exact: true });
    expect((await controls.first().boundingBox())!.height).toBeGreaterThanOrEqual(44);
    if (width === 390) await page.screenshot({ path: 'output/qa/material-discovery/390.png' });
  }
});
