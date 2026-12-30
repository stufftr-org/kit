/** Saving what the browser keeps in a file, and loading it in another one (#852, #499) */

import type { Page } from '@playwright/test';
import { marmotChat, openChat } from './support/chat';
import { expect, test } from './support/fixtures';
import { useTestSigner } from './support/testSigner';

const SAVE = 'Save a backup file';

/** Presses a button that saves the file; its name and path */
async function savedBy(page: Page, press: () => Promise<void>) {
  const download = page.waitForEvent('download');
  await press();
  const file = await download;
  return { name: file.suggestedFilename(), path: await file.path() };
}

test('Private chats in a backup file come back in another browser, to read', async ({
  page,
  signIn,
  keys,
  secondPage,
  shot,
}) => {
  await signIn(keys.a);
  const pageB = await secondPage();
  await useTestSigner(pageB.context(), keys.b);
  const { a, b } = await marmotChat(page, pageB, keys, 'Backup club');
  await a.panel.locator('str-chat-input').getByRole('textbox').fill('Kept in a file');
  await a.panel.locator('str-chat-input').getByRole('button', { name: 'Send' }).click();
  // At B: it isn't being sent anymore
  await expect(b.panel.locator('str-chat').getByText('Kept in a file').first()).toBeVisible({
    timeout: 20_000,
  });

  const panel = await openChat(page, keys.a);
  await panel.getByRole('button', { name: 'Settings', exact: true }).click();
  const backup = page.locator('str-post-backup');
  await expect(backup).toContainText('Private chats');
  const file = await savedBy(page, () => backup.getByRole('button', { name: SAVE }).click());
  expect(file.name).toMatch(/^stufftr-[0-9a-f]{8}-\d{4}-\d\d-\d\d\.backup$/);
  await expect(backup.getByText('The file is saved.')).toBeVisible();
  await backup.scrollIntoViewIfNeeded();
  await shot('saved');

  // Another browser of A, which isn't in the group
  const pageC = await secondPage();
  await useTestSigner(pageC.context(), keys.a);
  const panelC = await openChat(pageC, keys.a);
  await panelC.getByRole('button', { name: 'Settings', exact: true }).click();
  const load = pageC.locator('str-post-backup');
  await load.locator('input[type=file]').setInputFiles(file.path);
  await expect(load.getByText(/Private chats: \d+ added/)).toBeVisible();
  await load.scrollIntoViewIfNeeded();
  await shot('loaded', pageC);
  await pageC.keyboard.press('Escape');
  await panelC
    .getByRole('button', { name: /Backup club/ })
    .first()
    .click();
  await expect(panelC.locator('str-chat').getByText('Kept in a file').first()).toBeVisible();
  await expect(panelC.locator('str-chat').getByText("You're no longer in this chat")).toBeVisible();
  await shot('to read', pageC);

  // The question after signing out offers it too: the signer isn't needed for saving
  await page.evaluate(async () => {
    Reflect.deleteProperty(window, 'nostr');
    const base = await import(`${location.origin}/split/base.js`);
    base.setKnownPublicKey(undefined);
  });
  const ask = page.locator('str-chat-leave');
  const again = await savedBy(page, () => ask.getByRole('button', { name: SAVE }).click());
  expect(again.name).toBe(file.name);
  await expect(ask.getByText('The file is saved.')).toBeVisible();
  await shot('signed out');
});
