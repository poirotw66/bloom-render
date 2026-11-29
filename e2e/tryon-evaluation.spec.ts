import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { TRYON_EVALUATION_REGISTRY } from '../constants/tryOnEvaluationRegistry.mjs';
import type { TryOnEvaluationManifest } from '../types/tryOnEvaluation';
import { openWorkspace } from './helpers/workspace';

type PublishedManifest = Omit<TryOnEvaluationManifest, 'cases'> & {
  cases: (TryOnEvaluationManifest['cases'][number] & {
    references: { id: string; image: string; sha256: string }[];
  })[];
};

const records = TRYON_EVALUATION_REGISTRY.map((entry) => ({
  ...entry,
  value: JSON.parse(
    readFileSync(new URL(`../public/${entry.manifest}`, import.meta.url), 'utf8'),
  ) as PublishedManifest,
}));
const manifest = records[0]?.value;
const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

async function seed(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('bloom_language', 'en');
    localStorage.setItem('bloom_image_provider', 'openrouter');
    sessionStorage.setItem('bloom_openrouter_api_key', 'mock-case-browser-never-send');
  });
  let providerCalls = 0;
  await page.route(
    /https:\/\/(?:api\.openai\.com|openrouter\.ai|generativelanguage\.googleapis\.com)\//,
    async (route) => {
      providerCalls++;
      await route.abort();
    },
  );
  return () => providerCalls;
}

test.describe('published synthetic try-on evaluation', () => {
  test.skip(records.length === 0, 'No real reviewed case manifest has been published yet.');

  test('ships the exact reviewed synthetic input, outputs and source references', async ({
    request,
  }) => {
    test.setTimeout(90_000);
    for (const record of records) {
      const response = await request.get(`/${record.manifest}`);
      expect(response.ok()).toBe(true);
      expect(sha(await response.body())).toBe(record.sha256);
      expect(record.value.person.synthetic).toBe(true);
      const images = new Map<string, string>([
        [record.value.person.image, record.value.person.sha256],
      ]);
      for (const item of record.value.cases) {
        expect(item.review.status).toBe('passed');
        expect(item.review.publication).toBe('approved');
        images.set(item.output.image, item.output.sha256);
        expect(item.references.map((reference) => reference.id)).toEqual(item.materialIds);
        for (const reference of item.references) images.set(reference.image, reference.sha256);
      }
      for (const [image, digest] of images) {
        const response = await request.get(`/${image}`);
        expect(response.ok(), image).toBe(true);
        const bytes = await response.body();
        expect(sha(bytes), image).toBe(digest);
        expect(bytes).toEqual(readFileSync(new URL(`../public/${image}`, import.meta.url)));
      }
    }
  });

  for (const width of [390, 1440]) {
    test(`shows actual reviewed cases and retains the uploaded person at ${width}px`, async ({
      page,
    }) => {
      test.setTimeout(60_000);
      const providerCalls = await seed(page);
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/try-on');
      await page.getByTestId('tryon-person-input').setInputFiles({
        name: 'retained-synthetic-person.png',
        mimeType: 'image/png',
        buffer: readFileSync(new URL(`../public/${manifest.person.image}`, import.meta.url)),
      });
      const person = page.locator('.tryon-person-drop img');
      await expect(person).toBeVisible();
      const beforePerson = await person.getAttribute('src');
      const dialog = await openWorkspace(page, 'Synthetic try-on cases');
      await expect(
        dialog.getByRole('heading', { name: 'Synthetic-person try-on tests' }),
      ).toBeVisible();
      await expect(dialog.getByText(/The person is AI-generated/)).toBeVisible();
      await expect(dialog.locator('.tryon-evaluation-model')).toContainText(manifest.model);
      const select = dialog.getByRole('combobox', { name: 'Test case', exact: true });
      await expect(select.locator('option')).toHaveCount(manifest.cases.length);
      for (const item of manifest.cases) {
        await select.selectOption(item.id);
        const result = dialog.getByRole('img', {
          name: `${item.title}, actual try-on test output`,
          exact: true,
        });
        await expect(result).toHaveAttribute('src', `/${item.output.image}`);
        await result.scrollIntoViewIfNeeded();
        await expect
          .poll(() =>
            result.evaluate(
              (image: HTMLImageElement) => image.complete && image.naturalWidth === 1024,
            ),
          )
          .toBe(true);
      }
      for (const image of await dialog.locator('.tryon-evaluation-images img').all()) {
        await image.scrollIntoViewIfNeeded();
        await expect
          .poll(() =>
            image.evaluate(
              (element: HTMLImageElement) => element.complete && element.naturalWidth > 0,
            ),
          )
          .toBe(true);
      }
      mkdirSync('output/qa/tryon-evaluation', { recursive: true });
      await dialog.locator('.tryon-evaluation-heading').scrollIntoViewIfNeeded();
      await page.screenshot({ path: `output/qa/tryon-evaluation/cases-${width}.png` });
      await dialog
        .getByRole('img', {
          name: `${manifest.cases.at(-1)!.title}, actual try-on test output`,
          exact: true,
        })
        .scrollIntoViewIfNeeded();
      await page.screenshot({ path: `output/qa/tryon-evaluation/cases-${width}-output.png` });
      const selected = manifest.cases.at(-1)!;
      await dialog.getByRole('button', { name: 'Use these references', exact: true }).click();
      await expect(dialog).toBeHidden();
      await expect(person).toHaveAttribute('src', beforePerson!);
      const prompt = await openWorkspace(page, 'Prompt');
      await expect(prompt.getByTestId('tryon-reference-map')).toContainText(
        'retained-synthetic-person.png',
      );
      await page.keyboard.press('Escape');
      const library = await openWorkspace(page, 'Reference library');
      for (const id of selected.materialIds)
        await expect(library.getByTestId(`tryon-material-${id}`)).toHaveAttribute(
          'aria-pressed',
          'true',
        );
      await page.keyboard.press('Escape');
      expect(providerCalls()).toBe(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    });
  }
});
