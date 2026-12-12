/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, it } from 'vitest';
import {
  checkBundleBudget,
  checkHomeTransfer,
  checkMultiPersonBundle,
  checkLocaleDataBudget,
} from './check-bundle-budget.mjs';

function manifest() {
  return Object.fromEntries([
    ['index.html', { file: 'entry.js', imports: ['vendor'] }],
    ['vendor', { file: 'vendor.js', name: 'vendor', imports: ['index.html'] }],
    ...[
      'components/StartScreen.tsx',
      'components/HomeFooter.tsx',
      'components/GenerateStartScreen.tsx',
      'components/SettingsModal.tsx',
      'components/HistoryPanel.tsx',
      'components/ViralTemplatesSection.tsx',
      'locales/en.ts',
      'locales/zh-TW.ts',
    ].map((key) => [key, { file: key, isDynamicEntry: true }]),
  ]) as Parameters<typeof checkBundleBudget>[0];
}

describe('production bundle budget', () => {
  it('checks both active-language boot graphs without double-counting shared cycles', () => {
    const result = checkBundleBudget(manifest(), () => new TextEncoder().encode('small chunk'));
    expect(result.homeGzipBytesByLanguage.en).toBeGreaterThan(result.entryGzipBytes);
    expect(result.homeGzipBytesByLanguage.en).toBe(result.homeGzipBytesByLanguage['zh-TW']);
  });

  it('counts the homepage JSON and requires it alongside the existing full locale fallback', () => {
    const home = {
      en: 'locale-messages-en-home-0123456789abcdef.json',
      'zh-TW': 'locale-messages-zh-TW-home-0123456789abcdef.json',
    };
    const result = checkHomeTransfer(manifest(), (file: string) =>
      new TextEncoder().encode(
        file === 'locale-data-manifest.json' ? JSON.stringify({ home }) : 'chunk',
      ),
    );
    expect(result.byLanguage.en).toBeGreaterThan(0);
    expect(() => checkHomeTransfer(manifest(), () => new TextEncoder().encode('{}'))).toThrow(
      'Missing homepage dictionary',
    );
  });

  it('rejects an eager locale or generator even when it fits under the byte limit', () => {
    const build = manifest();
    build['index.html'].imports?.push('locales/zh-TW.ts');
    expect(() => checkBundleBudget(build, () => new Uint8Array())).toThrow(
      'deferred build boundary',
    );
  });

  it('rejects async-only vendor code in the initial graph', () => {
    const build = manifest();
    build.vendor.name = 'image-archive';
    expect(() => checkBundleBudget(build, () => new Uint8Array())).toThrow('Async-only code');
  });

  it('fails when transitive initial JavaScript exceeds the gzip budget', () => {
    const bytes = new Uint8Array(200_000);
    let seed = 123;
    for (let index = 0; index < bytes.length; index++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      bytes[index] = seed >>> 24;
    }
    expect(() => checkBundleBudget(manifest(), () => bytes)).toThrow('budget exceeded');
  });
});

describe('multi-person parsed JavaScript boundary', () => {
  it('accounts for startup worker-client imports and associated CSS', () => {
    const build = pairedManifest();
    build.worker = { file: 'worker.js', name: 'workbox-window.prod', css: ['worker.css'] };
    const sizes = { 'worker.js': new Uint8Array(500_000), 'worker.css': new Uint8Array(1) };
    expect(() =>
      checkMultiPersonBundle(
        build,
        (file) => sizes[file as keyof typeof sizes] ?? new Uint8Array(1),
      ),
    ).toThrow('parsed JavaScript budget exceeded');
    expect(() =>
      checkMultiPersonBundle(
        build,
        (file) => new Uint8Array(file === 'worker.css' ? 125 * 1024 : 1),
      ),
    ).toThrow('CSS budget exceeded');
  });

  function pairedManifest(): Parameters<typeof checkMultiPersonBundle>[0] {
    return {
      ...manifest(),
      'features/multi-person/MultiPersonPage.tsx': { file: 'paired.js', imports: ['vendor'] },
    };
  }
  it('includes the active locale and deduplicates shared transitive imports', () => {
    const result = checkMultiPersonBundle(pairedManifest(), () => new Uint8Array(10));
    expect(result.parsedBytesByLanguage).toEqual({ en: 30, 'zh-TW': 30 });
  });
  it('requires a unique dynamic page and counts its transitive dependencies for hashed route keys', () => {
    const build = pairedManifest();
    delete build['features/multi-person/MultiPersonPage.tsx'];
    const route = '_MultiPersonPage-abc.js';
    build[route] = {
      file: 'paired.js',
      name: 'MultiPersonPage',
      isDynamicEntry: true,
      imports: ['extra'],
    };
    build.extra = { file: 'extra.js' };
    expect(() => checkMultiPersonBundle(build, () => new Uint8Array(10))).toThrow(
      'Missing multi-person',
    );
    build['index.html'].dynamicImports = [route];
    expect(checkMultiPersonBundle(build, () => new Uint8Array(10)).parsedBytesByLanguage.en).toBe(
      40,
    );
    build.extra.name = 'catalog-2';
    expect(() => checkMultiPersonBundle(build, () => new Uint8Array(10))).toThrow(
      'full material catalog',
    );
  });
  it('rejects a full-catalog dependency even if compressed bytes would fit', () => {
    const build = pairedManifest();
    build.vendor.name = 'tryOnMaterials';
    expect(() => checkMultiPersonBundle(build, () => new Uint8Array(1))).toThrow(
      'full material catalog',
    );
  });
  it('rejects an oversized deferred workflow in the decoded graph', () => {
    expect(() =>
      checkMultiPersonBundle(
        pairedManifest(),
        (file) => new Uint8Array(file === 'paired.js' ? 500_000 : 1),
      ),
    ).toThrow('Multi-person parsed JavaScript budget exceeded (en)');
  });
});

describe('locale JSON transfer budget', () => {
  it('does not hide dictionary transfer when moving data out of executable code', () => {
    const assets = {
      'locale-data-manifest.json': JSON.stringify({
        en: 'locale-messages-en-0123456789abcdef.json',
        'zh-TW': 'locale-messages-zh-TW-0123456789abcdef.json',
      }),
    };
    const result = checkLocaleDataBudget((file) =>
      new TextEncoder().encode(assets[file as keyof typeof assets] ?? '{}'),
    );
    expect(result.en.bytes).toBe(2);
    expect(() =>
      checkLocaleDataBudget((file) =>
        file === 'locale-data-manifest.json'
          ? new TextEncoder().encode(assets[file])
          : new Uint8Array(160 * 1024),
      ),
    ).toThrow('Locale data transfer budget exceeded');
  });
});
