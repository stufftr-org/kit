/**
 * Steps in the chat example (`/examples/chat-pwa/`), as #729's how-to describes them
 */
import { expect, type Locator, type Page } from '@playwright/test';
import type { TestKey } from './testSigner';

export const CHAT = '/examples/chat-pwa/';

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
 * A Marmot chat of A and B, opened by A: a group with a title, or one-to-one without. B opens
 * the chat first, which publishes its key package (on the local relay).
 */
export async function marmotChat(
  pageA: Page,
  pageB: Page,
  keys: { a: TestKey; b: TestKey },
  title?: string
): Promise<TwoInAChat> {
  const panelB = await openChat(pageB, keys.b);
  const panelA = await openChat(pageA, keys.a);
  await panelA.getByRole('button', { name: 'New chat' }).click();
  await pageA.getByRole('searchbox', { name: /paste an npub/ }).fill(keys.b.npub);
  await pageA.keyboard.press('Escape');
  if (title) await pageA.getByRole('textbox', { name: 'Title (for groups)' }).fill(title);
  await pageA
    .getByRole('combobox', { name: 'New private chats use' })
    .selectOption({ label: 'Marmot (experimental)' });
  await pageA.getByRole('button', { name: 'Start' }).click();
  await expect(panelA.getByRole('button', { name: 'Chat options' })).toBeVisible();
  const name = title ?? '';
  // B gets the invitation
  const rowB = panelB.getByRole('button', { name: /Marmot/ }).first();
  await expect(rowB).toBeVisible({ timeout: 20_000 });
  await rowB.click();
  await expect(panelB.getByRole('button', { name: 'Chat options' })).toBeVisible();
  return { a: { page: pageA, panel: panelA }, b: { page: pageB, panel: panelB }, name };
}

/** The open chat's ⋯ → "Private posts": the dialog */
export async function openPrivatePosts(page: Page, panel: Locator): Promise<Locator> {
  await panel.getByRole('button', { name: 'Chat options' }).click();
  await page.getByRole('menuitem', { name: 'Private posts' }).click();
  const dialog = page.getByRole('dialog', { name: 'Private posts' });
  await expect(dialog).toBeVisible();
  // Its content is slotted: the posts element itself
  return page.locator('str-chat-posts').filter({ visible: true }).first();
}

/** Writes a private post in the open "Private posts" */
export async function writePrivatePost(page: Page, text: string): Promise<void> {
  const box = page.locator('str-chat-posts').filter({ visible: true }).locator('textarea').first();
  await box.fill(text);
  await page.getByRole('button', { name: /^Publish to / }).click();
}
