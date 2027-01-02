/** A link that opens a chat with a person (#712), in the chat example */

import { nip19 } from 'nostr-tools';
import { openChat } from './support/chat';
import { expect, test } from './support/fixtures';
import { seedEvent } from './support/seed';
import type { TestKey } from './support/testSigner';

/** Somebody whose app has NIP-17 only */
function seedBerta(relay: Parameters<typeof seedEvent>[0], key: TestKey) {
  const created_at = Math.floor(Date.now() / 1000);
  const content = JSON.stringify({ name: 'Berta', about: 'Prints zines in Brno' });
  seedEvent(relay, key, { kind: 0, created_at, tags: [], content });
  const tags = [['relay', 'wss://inbox.example']];
  seedEvent(relay, key, { kind: 10050, created_at, tags, content: '' });
}

test('A link to a person shows who it is, and opens the chat once signed in', async ({
  page,
  relay,
  signIn,
  keys,
  shot,
}) => {
  seedBerta(relay, keys.b);
  await signIn(keys.a);
  // Signed out at first: the signer comes only when the user signs in
  await page.addInitScript(() => {
    const signer = Object.getOwnPropertyDescriptor(window, 'nostr');
    Reflect.deleteProperty(window, 'nostr');
    Object.assign(window, {
      signInNow: () => signer && Object.defineProperty(window, 'nostr', signer),
    });
  });
  const link = `/examples/chat-pwa/#chat=${nip19.npubEncode(keys.b.pubkey)}`;
  await page.goto(link);
  const panel = page.locator('#panel');
  await expect(panel).toContainText('Sign in to write to Berta.');
  await expect(panel).toContainText('Prints zines in Brno');
  await shot('signed-out');

  await page.evaluate(async (pubkey) => {
    (window as unknown as { signInNow: () => void }).signInNow();
    const base = await import(`${location.origin}/split/base.js`);
    base.setKnownPublicKey(pubkey);
  }, keys.a.pubkey);
  // Berta's app has no Marmot: the app asks, as for any new chat
  await panel.getByRole('button', { name: /NIP-17/ }).click();
  await expect(panel.locator('str-chat-input')).toBeVisible();
  await expect(panel.locator('str-chat')).toContainText('Berta');
  await expect(page).not.toHaveURL(/npub1/);
  await shot('chat');
});

test('The user’s own link is in "New chat", with a QR code', async ({
  page,
  signIn,
  keys,
  shot,
}) => {
  await signIn(keys.a);
  await page.goto('/examples/chat-pwa/');
  await page.evaluate(async (pubkey) => {
    const base = await import(`${location.origin}/split/base.js`);
    base.setKnownPublicKey(pubkey);
  }, keys.a.pubkey);
  const panel = page.locator('#panel');
  await panel.getByRole('button', { name: 'New chat', exact: true }).first().click();
  await panel.locator('summary', { hasText: 'QR code' }).click();
  await expect(panel.locator('str-qr')).toHaveAttribute(
    'text',
    new RegExp(`/examples/chat-pwa/#chat=${nip19.npubEncode(keys.a.pubkey)}$`)
  );
  await expect(panel.locator('str-qr').getByRole('button').first()).toBeVisible();
  await shot('own-link');
});

test('An invitation to the secure chat is sent only on a press, and stands in the chat (#1039)', async ({
  page,
  relay,
  signIn,
  keys,
  shot,
}) => {
  seedBerta(relay, keys.b);
  await signIn(keys.a);
  const panel = await openChat(page, keys.a);
  await page.evaluate(
    (hash) => {
      location.hash = hash;
    },
    `#chat=${nip19.npubEncode(keys.b.pubkey)}`
  );
  const invitation = panel.locator('str-chat-invitation');
  const text = invitation.getByRole('textbox', { name: 'Invitation' });
  await expect(text).toHaveValue(new RegExp(`#chat=${nip19.npubEncode(keys.a.pubkey)}`));
  await expect(invitation).toContainText('Goes to Berta as a private message');
  await shot('invitation');
  await text.fill('Hi Berta, get an app with Marmot');
  await invitation.getByRole('button', { name: 'Send invitation' }).click();
  await expect(panel.locator('str-chat-input')).toBeVisible();
  await expect(panel.locator('str-chat').getByText('Hi Berta, get an app').first()).toBeVisible();
  await shot('sent');
});

test('In an app that has only `str-chat-new invites`, the link opens "New chat" with the person', async ({
  page,
  relay,
  signIn,
  keys,
  shot,
}) => {
  seedBerta(relay, keys.b);
  await signIn(keys.a);
  await page.goto(`/examples/#chat=${nip19.npubEncode(keys.b.pubkey)}`);
  await page.evaluate(async (pubkey) => {
    await import(`${location.origin}/split/chat.js`);
    const base = await import(`${location.origin}/split/base.js`);
    base.setKnownPublicKey(pubkey);
    const element = document.createElement('str-chat-new');
    element.toggleAttribute('no-button', true);
    element.toggleAttribute('invites', true);
    element.addEventListener('chat-select', (e) => {
      element.dataset.selected = (e as CustomEvent<{ id: string }>).detail.id;
    });
    document.body.append(element);
  }, keys.a.pubkey);
  const dialog = page.locator('str-chat-new');
  await expect(dialog.locator('str-chat-people str-removable-chip')).toContainText('Berta');
  await expect(page).not.toHaveURL(/npub1/);
  await shot('new-chat-in-an-app');
  await dialog.getByRole('button', { name: 'Start' }).click();
  await page.getByRole('button', { name: /NIP-17/ }).click();
  await expect(dialog).toHaveAttribute('data-selected', /^nip17:/);
});
