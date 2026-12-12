import { catalogChunk, materialCatalogPlugin } from './scripts/material-catalog-plugin.mjs';
import path from 'path';
import { minify } from 'terser';
import { homeMessages } from './scripts/home-messages.mjs';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
// `defineConfig` from 'vitest/config' (not plain 'vite') so the `test` field
// below type-checks — vitest augments Vite's UserConfig type for it.
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { visualizer } from 'rollup-plugin-visualizer';
import { enMessages } from './locales/en';
import { zhTWMessages } from './locales/zh-TW';
import { NETWORK_ONLY_PATTERN } from './constants/networkSources.mjs';

export default defineConfig(({ mode }) => {
  const isProduction = mode === 'production';
  const pagesBase = process.env.GITHUB_PAGES === 'true';
  const analyze = process.env.ANALYZE === 'true' || mode === 'analyze';
  const localeSources = {
    en: readFileSync(new URL('./locales/en.ts', import.meta.url), 'utf8'),
    'zh-TW': readFileSync(new URL('./locales/zh-TW.ts', import.meta.url), 'utf8'),
  };
  const languages = { en: enMessages, 'zh-TW': zhTWMessages };
  const home = { en: homeMessages(enMessages), 'zh-TW': homeMessages(zhTWMessages) };
  const localeVersion = createHash('sha256')
    .update(JSON.stringify(home))
    .update(localeSources.en)
    .update(localeSources['zh-TW'])
    .digest('hex')
    .slice(0, 16);

  return {
    base: pagesBase ? '/bloom-render/' : '/',
    define: {
      __LOCALE_CACHE_VERSION__: JSON.stringify(localeVersion),
      __HOME_MESSAGE_COUNTS__: JSON.stringify({
        en: Object.keys(home.en).length,
        'zh-TW': Object.keys(home['zh-TW']).length,
      }),
      __LOCALE_MESSAGE_COUNTS__: JSON.stringify({
        en: Object.keys(enMessages).length,
        'zh-TW': Object.keys(zhTWMessages).length,
      }),
    },
    server: {
      port: 3002,
      host: '0.0.0.0',
    },
    plugins: [
      react(),
      materialCatalogPlugin(),
      tailwindcss(),
      {
        name: 'compact-startup-code',
        apply: 'build',
        enforce: 'post',
        renderChunk: {
          order: 'post',
          async handler(code, chunk) {
            if (
              ![
                'vendor',
                'index',
                'MultiPersonPage',
                'StartScreen',
                'ViralTemplatesSection',
                'ToolHeader',
              ].includes(chunk.name)
            )
              return;
            const output = await minify(code, {
              module: true,
              ecma: 2020,
              compress: { passes: 2 },
              format: { comments: 'some' },
            });
            if (output.code) return { code: output.code, map: null };
          },
        },
      },
      {
        name: 'locale-retry-manifest',
        generateBundle(_options, bundle) {
          this.emitFile({
            type: 'asset',
            fileName: 'locale-data-manifest.json',
            source: JSON.stringify({
              home: {
                en: `locale-messages-en-home-${localeVersion}.json`,
                'zh-TW': `locale-messages-zh-TW-home-${localeVersion}.json`,
              },
              en: `locale-messages-en-${localeVersion}.json`,
              'zh-TW': `locale-messages-zh-TW-${localeVersion}.json`,
            }),
          });
          for (const [language, messages] of Object.entries(home)) {
            this.emitFile({
              type: 'asset',
              fileName: `locale-messages-${language}-home-${localeVersion}.json`,
              source: JSON.stringify(messages),
            });
          }
          for (const [language, messages] of Object.entries(languages)) {
            this.emitFile({
              type: 'asset',
              fileName: `locale-messages-${language}-${localeVersion}.json`,
              source: JSON.stringify(messages),
            });
          }
          const modules = Object.fromEntries(
            ['en', 'zh-TW'].map((language) => {
              const source = path.resolve(__dirname, `locales/${language}.ts`);
              const chunk = Object.values(bundle).find(
                (entry) => entry.type === 'chunk' && entry.moduleIds.includes(source),
              );
              if (!chunk) throw new Error(`Missing locale chunk: ${language}`);
              return [language, chunk.fileName];
            }),
          );
          this.emitFile({
            type: 'asset',
            fileName: `locale-modules-${localeVersion}.json`,
            source: JSON.stringify(modules),
          });
        },
      },
      ...(analyze
        ? [
            visualizer({
              filename: 'dist/stats.html',
              gzipSize: true,
              brotliSize: true,
              template: 'treemap',
              open: false,
            }),
          ]
        : []),
      VitePWA({
        registerType: 'prompt',
        includeAssets: ['logo/*.png', 'icons/*.png', 'og.png', 'favicon.ico'],
        manifest: {
          name: 'BloomRender',
          short_name: 'BloomRender',
          description:
            'Browser-based AI photo studio for ID photos, portraits, travel shots, try-on, and edits.',
          theme_color: '#1a1216',
          background_color: '#1a1216',
          display: 'standalone',
          // Relative to Vite `base` so GitHub Pages (`/bloom-render/`) stays correct.
          start_url: './',
          scope: './',
          lang: 'en',
          icons: [
            {
              src: 'icons/icon-192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'icons/icon-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'icons/icon-192-maskable.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'maskable',
            },
            {
              src: 'icons/icon-512-maskable.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          // App shell + icons + small demo examples. Skip travel scene assets and model runtimes.
          globPatterns: [
            '**/*.{js,css,html,ico,webmanifest,woff2}',
            'icons/*.png',
            'logo/*.png',
            'examples/*.webp',
            'licenses/*.txt',
            'og.png',
          ],
          globIgnores: [
            '**/ort-wasm*.wasm',
            '**/transformers-*.js',
            '**/heic-to-*.js',
            '**/libraw-*.js',
            '**/worker-*.js',
            '**/full.esm-*.js',
            '**/locale-*.js',
            '**/images/**',
          ],
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
          // SPA deep links: serve index.html for navigations (works with 404.html copy).
          navigateFallback: 'index.html',
          navigateFallbackDenylist: [/^\/api\//],
          runtimeCaching: [
            {
              // Never cache AI / model host traffic.
              urlPattern: NETWORK_ONLY_PATTERN,
              handler: 'NetworkOnly',
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    worker: { format: 'es' },
    optimizeDeps: {
      // transformers.js / onnxruntime-web ship their own WASM; pre-bundling breaks paths.
      exclude: ['@huggingface/transformers', 'libraw-wasm'],
    },
    build: {
      manifest: true,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (catalogChunk(id)) return catalogChunk(id);
            if (id.endsWith('/locales/en.ts')) return 'locale-en';
            if (id.endsWith('/locales/zh-TW.ts')) return 'locale-zh-TW';
            if (id.includes('node_modules')) {
              if (id.includes('@google/genai')) {
                return 'gemini-sdk';
              }
              if (
                id.includes('@huggingface/transformers') ||
                id.includes('onnxruntime-web') ||
                id.includes('onnxruntime-common')
              ) {
                return 'transformers';
              }
              if (
                /\/node_modules\/(?:react|react-dom|react-router|react-router-dom|scheduler)\//.test(
                  id,
                )
              )
                return 'vendor';
              if (id.includes('/node_modules/jszip/')) return 'image-archive';
              if (id.includes('/node_modules/qrcode/')) return 'share-qr';
              if (id.includes('/node_modules/react-image-crop/')) return 'image-crop';
            }
          },
        },
      },
      chunkSizeWarningLimit: 1000,
    },
    esbuild: {
      // Do not drop `console` entirely — logger.warn/error rely on it in production.
      // Dev-only noise uses utils/logger (debug/info are no-ops when import.meta.env.DEV is false).
      drop: isProduction ? ['debugger'] : [],
    },
    test: {
      // Default stays 'node': jsdom's Blob is missing arrayBuffer()/text(),
      // which utils/historyDb.test.ts relies on, and its File size handling
      // differs enough to break utils/imageValidation.test.ts. Hook tests that
      // need a DOM opt in per-file with a `// @vitest-environment jsdom`
      // docblock instead of forcing jsdom on every suite.
      setupFiles: ['./test-setup.ts'],
      // Playwright smoke lives under e2e/ and must not be collected by Vitest.
      exclude: ['**/node_modules/**', '**/dist/**', '**/e2e/**'],
    },
  };
});
