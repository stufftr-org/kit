/** A link that opens a chat with a person (#712), in the chat example */

import { nip19 } from 'nostr-tools';
import { expect, test } from './support/fixtures';
import { seedEvent } from './support/seed';

test('A link to a person shows who it is, and opens the chat once signed in', async ({
  page,
  relay,
  signIn,
  keys,
  shot,
}) => {
  seedEvent(relay, keys.b, {
    kind: 0,
    created_at: Math.floor(Date.now() / 1000),
    tags: [],
    content: JSON.stringify({ name: 'Berta', about: 'Prints zines in Brno' }),
  });
  // Where Berta gets private messages
  seedEvent(relay, keys.b, {
    kind: 10050,
    created_at: Math.floor(Date.now() / 1000),
    tags: [['relay', 'wss://inbox.example']],
    content: '',
  });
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
