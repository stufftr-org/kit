/** The user moves their storage to an Evolu relay of their own, and a new device finds it (#546) */
import type { Page } from '@playwright/test';
import { SECOND_EVOLU_PORT } from './support/evoluPorts';
import { expect, test } from './support/fixtures';
import { useTestSigner } from './support/testSigner';

test.describe.configure({ timeout: 90_000 });

const OWN = `127.0.0.1:${SECOND_EVOLU_PORT}`;

async function openSync(page: Page) {
  // In test mode sync doesn't start by itself
  await page.addInitScript(() => localStorage.setItem('pwa-share:test-mode', '0'));
  await page.goto('/examples/pwa-share/');
  const sync = page.locator('str-post-sync');
  await page.getByText('Sync between your devices').first().click();
  await sync.getByText('Details', { exact: true }).click({ timeout: 30_000 });
  return sync;
}

type Synced = HTMLElement & { sync: { settings: Record<'get' | 'set', CallableFunction> } };
/** A synced value (a post preset's name), before the relay changes */
const SETTING = 'stufftr:preset:moved';

const relaysOf = (sync: Awaited<ReturnType<typeof openSync>>) =>
  sync
    .locator('dd', { hasText: /127\.0\.0\.1:\d+/ })
    .filter({ hasNot: sync.page().locator('form') });

test('A relay is added and the old one removed; a new device uses the new one (#546)', async ({
  page,
  signIn,
  keys,
  secondPage,
  shot,
}) => {
  await signIn(keys.a);
  const laptop = await openSync(page);
  await expect(relaysOf(laptop)).toHaveCount(1);
  await laptop.evaluate(
    (el, name) => (el as Synced).sync.settings.set(name, 'from before'),
    SETTING
  );
  const code = await laptop.locator('code').innerText();
  await expect(laptop.getByRole('button', { name: /^Remove/ })).toHaveCount(0);

  await laptop.getByLabel('Add a relay (Evolu)').fill('https://evolu.example');
  await laptop.getByRole('button', { name: 'Add relay' }).click();
  await expect(laptop.getByRole('alert')).toContainText('The relays stay as they were');
  await laptop.getByLabel('Add a relay (Evolu)').fill(`ws://${OWN}`);
  await laptop.getByRole('button', { name: 'Add relay' }).click();
  await expect(relaysOf(laptop)).toHaveCount(2, { timeout: 20_000 });
  await expect(relaysOf(laptop).filter({ hasText: OWN })).toContainText('up to date', {
    timeout: 20_000,
  });
  await laptop.locator('form').scrollIntoViewIfNeeded();
  await shot('two relays');

  await laptop
    .getByRole('button', { name: /^Remove / })
    .and(laptop.locator(`button:not([aria-label="Remove ${OWN}"])`))
    .click();
  await expect(relaysOf(laptop)).toHaveCount(1, { timeout: 20_000 });
  await expect(relaysOf(laptop)).toContainText(OWN);

  const pageB = await secondPage();
  await useTestSigner(pageB.context(), keys.a);
  const tablet = await openSync(pageB);
  await expect(tablet.locator('code')).toHaveText(code);
  await expect(relaysOf(tablet)).toHaveCount(1);
  await expect(relaysOf(tablet)).toContainText(OWN);
  await expect(relaysOf(tablet)).toContainText('up to date', { timeout: 20_000 });
  await expect
    .poll(() => tablet.evaluate((el, name) => (el as Synced).sync.settings.get(name), SETTING))
    .toBe('from before');
});
