/**
 * Browser tests of #729 (#206): the built pages (`pnpm build:pages`, served locally) in
 * Chromium, Firefox and WebKit, at desktop and phone width, light and dark.
 * Run with `pnpm test:browser`; the screenshots page is tests/browser/results/index.html.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const port = 4173;
/** Evolu's own relay, for what a group shares: the pages served here name it, not the public one */
const evoluPort = 4174;
/** Where it keeps its database */
const evoluFolder = join(import.meta.dirname, 'results/evolu');
mkdirSync(evoluFolder, { recursive: true });
/**
 * Nothing leaves the machine: `routeWebSocket` doesn't see the sockets a worker opens, such as
 * Evolu's (#1075)
 */
const offline = ['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'];
const browsers = {
  chromium: { ...devices['Desktop Chrome'], launchOptions: { args: offline } },
  firefox: devices['Desktop Firefox'],
  webkit: devices['Desktop Safari'],
} as const;
const sizes = {
  desktop: { viewport: { width: 1280, height: 900 } },
  // 390 px: a phone; Firefox has no touch emulation in Playwright, the others tap
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 },
} as const;
const schemes = ['light', 'dark'] as const;

const projects = Object.entries(browsers).flatMap(([browser, device]) =>
  Object.entries(sizes).flatMap(([size, options]) =>
    schemes.map((colorScheme) => ({
      name: `${browser}-${size}-${colorScheme}`,
      use: {
        ...device,
        ...options,
        ...(size === 'phone' && browser !== 'firefox'
          ? { hasTouch: true, isMobile: browser === 'chromium' }
          : {}),
        colorScheme,
      },
    }))
  )
);

export default defineConfig({
  testDir: '.',
  testMatch: '**/*.spec.ts',
  outputDir: './results/artifacts',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  // One retry: under load a step can time out; the screenshots page marks a retried pass as flaky
  retries: 1,
  reporter: [['list'], ['./support/galleryReporter.ts']],
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: 'retain-on-failure',
    actionTimeout: 15_000,
    serviceWorkers: 'block',
  },
  projects,
  webServer: [
    {
      command: `node tests/browser/support/serve.mjs ${port} --evolu=ws://127.0.0.1:${evoluPort}`,
      cwd: '../..',
      url: `http://127.0.0.1:${port}/`,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: '../../../../node_modules/.bin/evolu-relay',
      cwd: evoluFolder,
      env: { PORT: String(evoluPort) },
      url: `http://127.0.0.1:${evoluPort}/health`,
      reuseExistingServer: !process.env.CI,
    },
  ],
});
