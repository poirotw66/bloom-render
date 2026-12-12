/**
 * @license
 * SPDX-License-Identifier: MIT
 *
 * Chromium runs all workflows. Firefox and WebKit cover the shared smoke paths using a preview
 * of a production build (same shell CI ships).
 */

import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.PLAYWRIGHT_PORT ?? 4173);
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  throw new Error('PLAYWRIGHT_PORT must be an integer between 1 and 65535');
}
const BASE_URL = `http://127.0.0.1:${PORT}`;
const devServer = process.env.PLAYWRIGHT_DEV === 'true';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? 'github' : 'list',
  timeout: 30_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: BASE_URL,
    locale: 'en-US',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    ...(process.env.PLAYWRIGHT_CROSS_BROWSER === 'true'
      ? (['firefox', 'webkit'] as const)
      : []
    ).map((browserName) => ({
      name: browserName,
      testMatch: /\/(smoke|image-engine)\.spec\.ts$/,
      use: { ...devices[browserName === 'firefox' ? 'Desktop Firefox' : 'Desktop Safari'] },
    })),
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    // CI checks and serves the exact same root-base production build.
    command: devServer
      ? `npm run dev -- --host 127.0.0.1 --port ${PORT} --strictPort`
      : `${process.env.PLAYWRIGHT_PREBUILT === 'true' ? '' : 'npm run build && '}npx vite preview --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: {
      ...process.env,
      GITHUB_PAGES: 'false',
    },
  },
});
