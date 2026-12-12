/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

// Includes the active locale and the immediately rendered viral picker, not only entry.js.
export const INITIAL_JS_GZIP_BUDGET = 150 * 1024;

/** @param {Record<string, {file: string, name?: string, imports?: string[], isDynamicEntry?: boolean}>} manifest
 * @param {(file: string) => Uint8Array} readAsset
 */
export function checkBundleBudget(manifest, readAsset) {
  function graph(entry, seen = new Set()) {
    if (seen.has(entry)) return seen;
    const chunk = manifest[entry];
    if (!chunk) throw new Error(`Missing build manifest entry: ${entry}`);
    seen.add(entry);
    for (const imported of chunk.imports ?? []) graph(imported, seen);
    return seen;
  }
  const entry = graph('index.html');
  const deferred = [
    'components/StartScreen.tsx',
    'components/HomeFooter.tsx',
    'components/GenerateStartScreen.tsx',
    'components/SettingsModal.tsx',
    'components/HistoryPanel.tsx',
    'locales/en.ts',
    'locales/zh-TW.ts',
  ];
  for (const key of deferred) {
    if (!manifest[key]?.isDynamicEntry || entry.has(key)) {
      throw new Error(`Expected a deferred build boundary: ${key}`);
    }
  }
  const eagerNames = [...entry].map((key) => manifest[key].name ?? key);
  const forbidden = eagerNames.filter((name) =>
    /^(gemini-sdk|transformers|image-archive|share-qr|image-crop)$/.test(name),
  );
  if (forbidden.length)
    throw new Error(`Async-only code entered the initial graph: ${forbidden.join(', ')}`);

  const home = graph('components/ViralTemplatesSection.tsx', new Set(entry));
  graph('components/StartScreen.tsx', home);
  graph('components/HomeFooter.tsx', home);
  if ([...home].some((key) => isMaterialCatalog(manifest[key].name)))
    throw new Error('The full material catalog must remain deferred from home.');
  const gzipBytes = (keys) =>
    [...keys].reduce((total, key) => total + gzipSync(readAsset(manifest[key].file)).length, 0);
  const locales = Object.fromEntries(
    ['en', 'zh-TW'].map((language) => [
      language,
      gzipBytes(graph(`locales/${language}.ts`, new Set(home))),
    ]),
  );
  const largest = Math.max(...Object.values(locales));
  if (largest > INITIAL_JS_GZIP_BUDGET) {
    throw new Error(
      `Initial JavaScript gzip budget exceeded: ${largest} > ${INITIAL_JS_GZIP_BUDGET} bytes`,
    );
  }
  return {
    shellGzipBytes: gzipBytes(home),
    entryGzipBytes: gzipBytes(entry),
    homeGzipBytesByLanguage: locales,
    budgetBytes: INITIAL_JS_GZIP_BUDGET,
  };
}

// Retain the original full-dictionary fallback check, and count the real JSON
// bootstrap separately to prevent a smaller entry masking a larger translation.
export function checkHomeTransfer(manifest, readAsset) {
  const { shellGzipBytes } = checkBundleBudget(manifest, readAsset);
  const files = JSON.parse(new TextDecoder().decode(readAsset('locale-data-manifest.json')));
  const budgetBytes = 130 * 1024;
  const byLanguage = { en: 0, 'zh-TW': 0 };
  for (const lang of ['en', 'zh-TW']) {
    const file = files.home?.[lang];
    if (!file || !/^locale-messages-(?:en|zh-TW)-home-[a-f0-9]{16}\.json$/.test(file))
      throw Error('Missing homepage dictionary');
    byLanguage[lang] = shellGzipBytes + gzipSync(readAsset(file)).length;
    if (byLanguage[lang] >= budgetBytes)
      throw Error('Homepage transfer budget exceeded: ' + byLanguage[lang]);
  }
  return { byLanguage, budgetBytes };
}

/** Account for dictionaries as data as well as enforcing executable-JS limits.
 * @param {(file: string) => Uint8Array} readAsset
 */
export function checkLocaleDataBudget(readAsset) {
  const files = JSON.parse(new TextDecoder().decode(readAsset('locale-data-manifest.json')));
  return Object.fromEntries(
    ['en', 'zh-TW'].map((language) => {
      const file = files[language];
      if (
        typeof file !== 'string' ||
        !/^locale-messages-(?:en|zh-TW)-[a-f0-9]{16}\.json$/.test(file)
      )
        throw new Error('Invalid locale data manifest');
      const bytes = readAsset(file);
      if (bytes.byteLength > 150 * 1024) throw new Error('Locale data transfer budget exceeded');
      return [language, { bytes: bytes.byteLength, gzipBytes: gzipSync(bytes).length }];
    }),
  );
}

/** Enforce the decoded JavaScript limit for the paired workflow, with locale dictionaries checked separately as data.
 * @param {Record<string, {file: string, name?: string, imports?: string[], dynamicImports?: string[], isDynamicEntry?: boolean, css?: string[]}>} manifest
 * @param {(file: string) => Uint8Array} readAsset
 */
export function checkMultiPersonBundle(manifest, readAsset) {
  const budgetBytes = 380 * 1024;
  const parsedBytesByLanguage = Object.fromEntries(
    ['en', 'zh-TW'].map((language) => {
      const seen = new Set();
      function visit(key) {
        if (seen.has(key)) return;
        const chunk = manifest[key];
        if (!chunk) throw new Error(`Missing multi-person build boundary: ${key}`);
        seen.add(key);
        for (const imported of chunk.imports ?? []) visit(imported);
      }
      visit('index.html');
      // Rollup can key the page by its hashed filename when it also exports
      // shared symbols. In that case require one exact dynamic route entry.
      const source = 'features/multi-person/MultiPersonPage.tsx';
      const routes = (manifest['index.html'].dynamicImports ?? []).filter(
        (key) => manifest[key]?.isDynamicEntry && manifest[key].name === 'MultiPersonPage',
      );
      visit(manifest[source] || routes.length !== 1 ? source : routes[0]);
      // The service-worker client is dynamically imported on window load.
      for (const [key, chunk] of Object.entries(manifest))
        if (chunk.name?.startsWith('workbox-window')) visit(key);
      const css = new Set([...seen].flatMap((key) => manifest[key].css ?? []));
      const cssBytes = [...css].reduce((total, file) => total + readAsset(file).byteLength, 0);
      if (cssBytes > 120 * 1024) throw new Error('Multi-person CSS budget exceeded');
      if ([...seen].some((key) => isMaterialCatalog(manifest[key].name)))
        throw new Error(
          'The full material catalog must remain deferred from multi-person composition.',
        );
      const bytes = [...seen].reduce(
        (total, key) => total + readAsset(manifest[key].file).byteLength,
        0,
      );
      if (bytes > budgetBytes)
        throw new Error(
          `Multi-person parsed JavaScript budget exceeded (${language}): ${bytes} > ${budgetBytes}`,
        );
      return [language, bytes];
    }),
  );
  return { parsedBytesByLanguage, budgetBytes };
}

function isMaterialCatalog(name) {
  return name === 'tryOnMaterials' || /^catalog-\d+$/.test(name ?? '');
}

export function checkCatalogBudget(manifest, readAsset) {
  const shards = Object.values(manifest).filter((entry) => /^catalog-\d+$/.test(entry.name ?? ''));
  if (shards.length < 2) throw Error('Missing material catalog shards');
  const sizes = shards.map((entry) => readAsset(entry.file).byteLength);
  const bytes = sizes.reduce((sum, size) => sum + size, 0);
  const largest = Math.max(...sizes);
  if (largest > 160 * 1024 || bytes > 400 * 1024) throw Error('Material catalog budget exceeded');
  return { shards: shards.length, bytes, largest };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const directory = resolve(process.argv[2] ?? 'dist');
    const manifest = JSON.parse(readFileSync(resolve(directory, '.vite/manifest.json'), 'utf8'));
    console.log(
      'Homepage transfer:',
      checkHomeTransfer(manifest, (file) => readFileSync(resolve(directory, file))),
    );
    console.log(
      'Material catalog budget passed:',
      checkCatalogBudget(manifest, (file) => readFileSync(resolve(directory, file))),
    );
    console.log(
      `Locale data budget passed: ${JSON.stringify(checkLocaleDataBudget((file) => readFileSync(resolve(directory, file))))}`,
    );
    console.log(
      `Multi-person bundle budget passed: ${JSON.stringify(checkMultiPersonBundle(manifest, (file) => readFileSync(resolve(directory, file))))}`,
    );
    console.log(
      `Bundle budget passed: ${JSON.stringify(checkBundleBudget(manifest, (file) => readFileSync(resolve(directory, file))))}`,
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
