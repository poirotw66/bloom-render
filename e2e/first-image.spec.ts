/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) {
  test(`first image setup at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.addInitScript(() => {
      localStorage.setItem('bloom_language', 'en');
      localStorage.setItem('bloom_image_provider', 'gemini');
    });
    await page.goto('/generate');

    const prompt = page.getByRole('textbox', { name: 'Image prompt' });
    const generate = page.getByRole('button', { name: 'Generate Image', exact: true });
    const settings = page.getByRole('button', { name: /^Image settings/ });
    const notice = page.getByTestId('api-key-notice');
    await expect(prompt).toBeInViewport({ ratio: 1 });
    await expect(generate).toBeInViewport({ ratio: 1 });
    await expect(notice.getByRole('button', { name: 'Open settings' })).toBeVisible();
    await expect(settings).toHaveAttribute('aria-expanded', 'false');
    await expect(settings).toContainText('1:1 · 1 image');
    await expect(page.getByRole('group', { name: 'Aspect Ratio' })).toBeHidden();
    await expect(generate).toBeDisabled();

    await prompt.fill('An orange balloon over a quiet lake');
    await prompt.press('Tab');
    await expect(generate).toBeFocused();
    await settings.click();
    await page.getByRole('button', { name: '3:4', exact: true }).click();
    await page.getByRole('button', { name: '2', exact: true }).click();
    await expect(page.getByLabel('Upload reference')).toBeEnabled();
    await expect(page.getByRole('checkbox', { name: 'Compare two models' })).toBeVisible();
    await settings.click();
    await expect(settings).toContainText('3:4 · 2 images');
    await expect(settings).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByTestId('cost-estimate')).toContainText('× 2');

    await notice.getByRole('button', { name: 'Try demo' }).click();
    await expect(notice).toHaveCount(0);
    await expect(page.getByTestId('cost-estimate')).toContainText('Free');
    await expect(prompt).toHaveValue('An orange balloon over a quiet lake');
    await generate.click();
    await expect(page.getByRole('heading', { name: 'Select an image to edit' })).toBeVisible();
  });
}

test('generation templates preview three choices and can browse by category', async ({ page }) => {
  await page.goto('/generate');
  const templates = page.getByTestId('viral-templates');
  const cards = templates.getByRole('listitem');
  const browse = templates.getByTestId('viral-show-more');
  await expect(cards).toHaveCount(3);
  await expect(browse).toHaveAttribute('aria-expanded', 'false');
  await browse.click();
  await expect(templates.getByTestId('viral-favorite-figurine-box')).toBeVisible();
  await expect(cards).not.toHaveCount(3);
  await expect(browse).toHaveAttribute('aria-expanded', 'true');
  await templates.getByRole('combobox', { name: 'Style category' }).selectOption('art');
  await expect(templates.getByTestId('viral-apply-watercolor-illustration')).toBeVisible();
  await expect(templates.getByTestId('viral-apply-figurine-box')).toHaveCount(0);
  await browse.click();
  await expect(browse).toHaveAttribute('aria-expanded', 'false');
  await expect(cards).toHaveCount(3);
  await expect(templates.getByTestId('viral-apply-claymation')).toBeVisible();
  await expect(templates.getByTestId('viral-favorite-claymation')).toHaveCount(0);
});
