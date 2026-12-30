/** What a group shares beside the messages, in its Details (#1018), on the local relay */
import type { Page } from '@playwright/test';
import { marmotChat, openPrivatePosts, writePrivatePost } from './support/chat';
import { expect, test } from './support/fixtures';
import { useTestSigner } from './support/testSigner';

test.describe.configure({ timeout: 120_000 });

/** From the open "Private posts" back to the chat's Details, then to its shared storage */
async function openStorage(page: Page) {
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Shared storage' }).click();
  const storage = page.locator('str-chat-storage');
  await expect(storage.locator('code')).toBeVisible({ timeout: 20_000 });
  return storage;
}

test('Members of a group see the same code of their shared storage, and its relay', async ({
  page,
  signIn,
  keys,
  secondPage,
  shot,
}) => {
  await signIn(keys.a);
  const pageB = await secondPage();
  await useTestSigner(pageB.context(), keys.b);
  const { a, b } = await marmotChat(page, pageB, keys, 'Same storage');
  await openPrivatePosts(page, a.panel);
  await writePrivatePost(page, 'Post by A');
  await openPrivatePosts(pageB, b.panel);

  const [storageA, storageB] = [await openStorage(page), await openStorage(pageB)];
  await expect(storageA.locator('code')).toHaveText(/^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
  const code = await storageA.locator('code').innerText();
  await expect(storageB.locator('code')).toHaveText(code);
  // The tests' own Evolu relay stands in for free.evoluhq.com (`serve.mjs --evolu`)
  await expect(storageA).toContainText(/127\.0\.0\.1:\d+\s+up to date/);
  await shot('shared storage');
  await shot('shared storage of B', pageB);
});
