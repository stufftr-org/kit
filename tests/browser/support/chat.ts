/**
 * Steps in the chat example (`/examples/chat-pwa/`), as #729's how-to describes them
 */
import { expect, type Locator, type Page } from '@playwright/test';
import type { TestKey } from './testSigner';

const CHAT = '/examples/chat-pwa/';

/**
 * Opens the chat signed in with the context's test signer: the app learns who from
 * `setKnownPublicKey` (an app's own sign-in; nostr-shard-signer's widget does it otherwise)
 */
export async function openChat(page: Page, key: TestKey): Promise<Locator> {
  await page.goto(CHAT);
  const panel = page.locator('#panel');
  await expect(page.locator('str-chat-panel:defined')).toBeAttached();
  await page.evaluate(async (pubkey) => {
    const base = await import(`${location.origin}/split/base.js`);
    base.setKnownPublicKey(pubkey);
  }, key.pubkey);
  await expect(panel.getByRole('button', { name: /^Accounts:/ })).toBeVisible();
  return panel;
}

export interface TwoInAChat {
  a: { page: Page; panel: Locator };
  b: { page: Page; panel: Locator };
  name: string;
}

/**
 * A Marmot chat with B, opened by A: a group with a title, or one-to-one without. B opens the chat
 * first, which publishes its key package (on the local relay). B doesn't know A, so the invitation
 * is a request: B has it open, to accept or decline.
 */
export async function marmotRequest(
  pageA: Page,
  pageB: Page,
  keys: { a: TestKey; b: TestKey },
  title?: string
): Promise<TwoInAChat> {
  const panelB = await openChat(pageB, keys.b);
  const panelA = await openChat(pageA, keys.a);
  await panelA.getByRole('button', { name: 'New chat' }).click();
  await pageA.getByRole('searchbox', { name: /paste an npub/ }).fill(keys.b.npub);
  await expect(pageA.locator('str-chat-people str-removable-chip')).toBeVisible();
  if (title) await pageA.getByRole('textbox', { name: 'Title (for groups)' }).fill(title);
  await pageA
    .getByRole('combobox', { name: 'New private chats use' })
    .selectOption({ label: 'Marmot (experimental)' });
  const start = pageA.getByRole('button', { name: 'Start' });
  await start.click();
  // B's key package may not be out yet: the dialog says so, and A tries again
  const opened = panelA.locator('str-chat').getByRole('button', { name: 'Chat options' });
  await expect(async () => {
    if (await start.isVisible()) await start.click();
    await expect(opened).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
  const name = title ?? '';
  // B doesn't know A: the invitation is a request
  await openRequest(panelB);
  return { a: { page: pageA, panel: panelA }, b: { page: pageB, panel: panelB }, name };
}

/** Opens the first chat under "Requests": of somebody the user doesn't know */
export async function openRequest(panel: Locator): Promise<void> {
  const requests = panel.getByRole('treeitem', { name: /Requests/ }).first();
  await expect(requests).toBeVisible({ timeout: 20_000 });
  await requests.click();
  await requests.getByRole('treeitem').first().click();
  await expect(
    panel.locator('str-chat').getByRole('button', { name: 'Chat options' })
  ).toBeVisible();
}

/** Accepts the open request */
export async function acceptRequest(panel: Locator): Promise<void> {
  const accept = panel.locator('str-chat').getByRole('button', { name: 'Accept' });
  await accept.click();
  await expect(accept).toBeHidden({ timeout: 20_000 });
}

/** `marmotRequest`, accepted by B */
export async function marmotChat(...args: Parameters<typeof marmotRequest>): Promise<TwoInAChat> {
  const two = await marmotRequest(...args);
  await acceptRequest(two.b.panel);
  return two;
}

/** The open chat's ⋯ → Details: its "Private posts" row (#737 moved it there from the menu) */
export async function privatePostsRow(page: Page, panel: Locator): Promise<Locator> {
  // The chat list has its own "Chat options": the open chat's
  await panel.locator('str-chat').getByRole('button', { name: 'Chat options' }).click();
  await page.getByRole('menuitem', { name: 'Details' }).click();
  return page.getByRole('button', { name: 'Private posts' }).filter({ visible: true }).first();
}

/** The open chat's Details → "Private posts": the posts element */
export async function openPrivatePosts(page: Page, panel: Locator): Promise<Locator> {
  await (await privatePostsRow(page, panel)).click();
  const posts = page.locator('str-chat-posts').filter({ visible: true }).first();
  await expect(posts).toBeVisible();
  return posts;
}

/** Writes a private post in the open "Private posts" */
export async function writePrivatePost(page: Page, text: string): Promise<void> {
  const box = page.locator('str-chat-posts').filter({ visible: true }).locator('textarea').first();
  await box.fill(text);
  await page.getByRole('button', { name: /^Publish to / }).click();
}
