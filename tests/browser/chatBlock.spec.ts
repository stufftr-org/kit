/** Blocking a person (#551), in the chat example: it goes on the user's mute list */

import { wrapEvent } from 'nostr-tools/nip17';
import { openChat } from './support/chat';
import { expect, test } from './support/fixtures';
import type { RelayEvent } from './support/localRelay';
import { seedEvent } from './support/seed';

test('Block hides a person’s chat, also after a reload, until they are unblocked', async ({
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
    content: JSON.stringify({ name: 'Berta' }),
  });
  // Followed: a stranger's message would wait under "Requests" (#532)
  seedEvent(relay, keys.a, {
    kind: 3,
    created_at: Math.floor(Date.now() / 1000),
    tags: [['p', keys.b.pubkey]],
    content: '',
  });
  relay.seed(wrapEvent(keys.b.secret, { publicKey: keys.a.pubkey }, 'Buy my coins') as RelayEvent);
  await signIn(keys.a);
  const panel = await openChat(page, keys.a);
  const row = panel.getByRole('button', { name: /Berta/ }).first();
  await row.click();
  const chat = panel.locator('str-chat');
  await expect(chat).toContainText('Buy my coins');
  await chat.getByRole('button', { name: 'Message options' }).first().click();
  await shot('menu');
  await page.getByRole('menuitem', { name: 'Block Berta' }).click();
  await expect(chat).toContainText('You blocked them');
  await expect(chat).not.toContainText('Buy my coins');
  await shot('blocked');

  // The list comes from the relays: this browser forgot it
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage))
      if (key.endsWith(':blocked')) localStorage.removeItem(key);
  });
  await openChat(page, keys.a);
  await expect(panel.getByText('No chats yet')).toBeVisible();
  await expect(panel.getByText('Berta')).toHaveCount(0);
  // Found again as a person
  await panel.getByRole('button', { name: 'New chat', exact: true }).first().click();
  await page.getByRole('searchbox', { name: /paste an npub/ }).fill(keys.b.npub);
  await page.getByRole('option', { name: /Berta/ }).first().click();
  await page.getByRole('button', { name: 'Start' }).click();
  await chat.getByRole('button', { name: 'Unblock' }).click();
  await expect(chat).toContainText('Buy my coins');
  await expect(chat.locator('str-chat-input')).toBeVisible();
});
