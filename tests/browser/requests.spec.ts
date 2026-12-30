/** Requests of people the user doesn't know (#532), in the chat app on the local relay */
import { marmotRequest } from './support/chat';
import { expect, test } from './support/fixtures';
import { useTestSigner } from './support/testSigner';

test('An invitation by a stranger waits under Requests, and goes when declined', async ({
  page,
  signIn,
  keys,
  secondPage,
  shot,
}) => {
  test.setTimeout(90_000);
  await signIn(keys.a);
  const pageB = await secondPage();
  await useTestSigner(pageB.context(), keys.b);
  const { b } = await marmotRequest(page, pageB, keys, 'Book club');
  const open = b.panel.locator('str-chat');
  await expect(open.getByText('invites you to this chat')).toBeVisible();
  await shot('request open', pageB);
  const back = open.getByRole('button', { name: 'Back' });
  if (await back.isVisible()) {
    await back.click();
    await shot('requests in the list', pageB);
    await b.panel
      .getByRole('treeitem', { name: /Book club/ })
      .last()
      .click();
  }
  await open.getByRole('button', { name: 'Decline' }).click();
  await expect(b.panel.getByRole('treeitem', { name: /Requests/ })).toHaveCount(0);
  await expect(open.getByText('invites you to this chat')).toHaveCount(0);
  await shot('declined', pageB);
});
