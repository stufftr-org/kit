/**
 * The browser tests' fixtures (#729): each test gets its own local relay, every socket and every
 * request to another host stopped at the browser, the project's theme on the page, two
 * throwaway keys and a way to sign in with them, and `shot` for the screenshots page.
 */
import {
  type BrowserContext,
  test as base,
  expect,
  type Locator,
  type Page,
  type TestInfo,
} from '@playwright/test';
import { createLocalRelay, type LocalRelay } from './localRelay';
import { type TestKey, throwawayKey, useTestSigner } from './testSigner';

export { expect };

/** Requests that may leave the page: the local server only */
const LOCAL = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//;

export interface Fixtures {
  relay: LocalRelay;
  keys: { a: TestKey; b: TestKey };
  /** Sign the page's context in with a key (call before the first navigation) */
  signIn: (key: TestKey, context?: BrowserContext) => Promise<void>;
  /** A second browser (its own storage), for account B; same relay */
  secondPage: () => Promise<Page>;
  /** A screenshot for the screenshots page; the last one is the item's */
  shot: (name: string, target?: Page) => Promise<void>;
  dark: boolean;
}

const isolate = async (context: BrowserContext, relay: LocalRelay, dark: boolean) => {
  await relay.attach(context);
  await context.route(
    (url) =>
      !LOCAL.test(url.href) && !url.protocol.startsWith('data') && !url.protocol.startsWith('blob'),
    (route) => route.abort('blockedbyclient')
  );
  if (dark) {
    // Pages that don't follow the system still get the `dark` class (the tokens swap on it)
    await context.addInitScript(() => {
      const apply = () => document.documentElement.classList.add('dark');
      if (document.documentElement) apply();
      document.addEventListener('DOMContentLoaded', apply);
    });
  }
};

const shotPath = (info: TestInfo, name: string) =>
  info.outputPath(`${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`);

export const test = base.extend<Fixtures>({
  dark: async ({ colorScheme }, use) => {
    await use(colorScheme === 'dark');
  },
  // biome-ignore lint/correctness/noEmptyPattern: Playwright reads a fixture's dependencies from its destructuring
  relay: async ({}, use) => {
    await use(createLocalRelay());
  },
  // biome-ignore lint/correctness/noEmptyPattern: as above
  keys: async ({}, use) => {
    await use({ a: throwawayKey(), b: throwawayKey() });
  },
  context: async ({ context, relay, dark }, use) => {
    await isolate(context, relay, dark);
    await use(context);
  },
  signIn: async ({ context }, use) => {
    await use((key, target = context) => useTestSigner(target, key));
  },
  secondPage: async (
    {
      browser,
      relay,
      dark,
      viewport,
      colorScheme,
      hasTouch,
      isMobile,
      deviceScaleFactor,
      userAgent,
      baseURL,
    },
    use
  ) => {
    const opened: BrowserContext[] = [];
    await use(async () => {
      const context = await browser.newContext({
        viewport,
        colorScheme,
        hasTouch,
        isMobile,
        deviceScaleFactor,
        userAgent,
        baseURL,
        serviceWorkers: 'block',
      });
      opened.push(context);
      await isolate(context, relay, dark);
      return context.newPage();
    });
    for (const context of opened) await context.close();
  },
  shot: async ({ page }, use, info) => {
    await use(async (name, target = page) => {
      const path = shotPath(info, name);
      await target.screenshot({ path, fullPage: false, animations: 'disabled' });
      await info.attach(name, { path, contentType: 'image/png' });
    });
  },
});

/** Marks an item that can't be tested here, with the reason; the page shows it as not testable */
export const notTestable = (reason: string): void => {
  test.info().annotations.push({ type: 'not testable', description: reason });
  test.skip(true, reason);
};

/**
 * The innermost element in `scope` with `text` and a ⋯ menu (or another button): one item of a list
 * (document order puts ancestors first)
 */
export const itemOf = (scope: Locator, text: string, button = 'More'): Locator =>
  scope
    .locator('*')
    .filter({ hasText: text, has: scope.page().getByRole('button', { name: button, exact: true }) })
    .last();
