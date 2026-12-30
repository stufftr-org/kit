/** #467: a post that waits in the outbox is sent from a page that only shows a post */
import type { Page } from '@playwright/test';
import { finalizeEvent } from 'nostr-tools/pure';
import { expect, test } from './support/fixtures';
import { seedEvent } from './support/seed';
import type { TestKey } from './support/testSigner';

const signed = (key: TestKey, content: string) =>
  finalizeEvent(
    { kind: 1, created_at: Math.floor(Date.now() / 1000), tags: [], content },
    key.secret
  );

/** A page with one post to read: no form, no queue */
const openPost = async (page: Page, event: object): Promise<void> => {
  await page.route('**/read', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><str-post mode="view"></str-post><script type="module" src="/stufftr.js"></script>',
    })
  );
  await page.goto('/read');
  await page.locator('str-post').evaluate((post, event) => Object.assign(post, { event }), event);
};

for (const [name, sendWaiting] of [
  ['is sent from a page that only shows a post', true],
  ['stays where the app sends itself', false],
] as const) {
  test(`A post that waits ${name}`, async ({ page, relay, signIn, keys }) => {
    await signIn(keys.a);
    const shown = seedEvent(relay, keys.b, {
      kind: 1,
      created_at: 1_790_000_000,
      tags: [],
      content: 'Something to read',
    });
    await openPost(page, shown);
    await expect(page.getByText('Something to read').first()).toBeVisible();

    // Queued for a time, and the page closed before it
    const later = signed(keys.a, 'Sent later');
    await page.evaluate(
      async ({ later, pubkey }) => {
        const kit = await import(`${location.origin}/stufftr.js`);
        await kit.browserOutbox().add(
          kit.signedItem({
            pubkey,
            events: [{ event: later, relays: ['wss://relay.example/'] }],
            sendAt: Math.floor(Date.now() / 1000) + 2,
          })
        );
      },
      { later, pubkey: keys.a.pubkey }
    );
    await page.waitForTimeout(3_000);
    expect(relay.events().some((e) => e.id === later.id)).toBe(false);

    if (!sendWaiting) {
      await page.addInitScript(() => {
        document.addEventListener('DOMContentLoaded', async () => {
          const kit = await import(`${location.origin}/stufftr.js`);
          kit.setComposerDefaults({ sendWaiting: false });
        });
      });
    }
    await openPost(page, shown);
    await expect(page.getByText('Something to read').first()).toBeVisible();
    const isSent = () => relay.events().some((e) => e.id === later.id);
    if (sendWaiting) await expect.poll(isSent, { timeout: 15_000 }).toBe(true);
    else {
      await page.waitForTimeout(4_000);
      expect(isSent()).toBe(false);
    }
  });
}
