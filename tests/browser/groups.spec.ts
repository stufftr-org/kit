/**
 * #729 "Groups" (chat: /examples/chat-pwa/), account A and B in two browsers, on the local relay
 */
import type { Page } from '@playwright/test';
import {
  marmotChat,
  openChat,
  openPrivatePosts,
  privatePostsRow,
  writePrivatePost,
} from './support/chat';
import { menuItem, openMenu } from './support/demo';
import { expect, notTestable, test } from './support/fixtures';
import { useTestSigner } from './support/testSigner';

test.describe.configure({ timeout: 120_000 });

/** #729's small page with a `community` value, in the corner, for the first open group space */
async function addCommunityPage(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await import(`${location.origin}/split/dashboard.js`);
    const { spaces } = await import(`${location.origin}/split/base.js`);
    const [space] = spaces();
    if (!space) throw new Error('no open space');
    const { id, name } = space;
    const element = document.createElement('str-dashboard') as HTMLElement &
      Record<string, unknown>;
    element.style.cssText =
      'position:fixed;inset:auto 1rem 1rem auto;width:20rem;z-index:9999;background:var(--str-color-surface);padding:1rem;border:1px solid';
    element.host = { space: { id, name } };
    element.manifest = {
      $schema: 'stufftr:manifest@0.1.0',
      id: 'test-community',
      version: '0.1.0',
      metadata: { name: 'Test community' },
      persist: { '/plan': 'community' },
      body: [
        {
          format: 'json-render@0.24',
          spec: {
            root: 'plan',
            state: { plan: '' },
            elements: {
              plan: {
                type: 'StrCombo',
                props: {
                  label: 'Plan',
                  single: true,
                  options: ['Pub', 'Concert', 'Home'],
                  value: { $bindState: '/plan' },
                },
              },
            },
          },
        },
      ],
    };
    element.id = 'community-page';
    document.body.append(element);
  });
}

test("Private posts in a Marmot group: each sees the other's, delete only one's own", async ({
  page,
  signIn,
  keys,
  secondPage,
  shot,
}) => {
  await signIn(keys.a);
  const pageB = await secondPage();
  await useTestSigner(pageB.context(), keys.b);
  const chat = await marmotChat(page, pageB, keys, 'Test group');

  const postsA = await openPrivatePosts(page, chat.a.panel);
  await writePrivatePost(page, 'Post by A');
  const postsB = await openPrivatePosts(pageB, chat.b.panel);
  await writePrivatePost(pageB, 'Post by B');
  for (const [posts, who] of [
    [postsA, 'A'],
    [postsB, 'B'],
  ] as const) {
    await expect(posts.getByText('Post by A').first(), `${who} sees A's post`).toBeVisible({
      timeout: 20_000,
    });
    await expect(posts.getByText('Post by B').first(), `${who} sees B's post`).toBeVisible({
      timeout: 20_000,
    });
  }
  await shot('A sees both');
  await shot('B sees both', pageB);

  // "Where to" in the ▾ menu, now that a private space is open
  const split = postsA.locator('str-split-button').first();
  await split.getByRole('button', { name: 'More options' }).click();
  await expect(menuItem(split, /Test group/)).toBeVisible();
  await expect(menuItem(split, /Everyone/)).toBeVisible();
  await shot('where to');
  // Close the menu with its button: Escape would close the Private posts dialog too
  await split.getByRole('button', { name: 'More options' }).click();

  // Delete: A's own post has it, B's post doesn't
  // A view nests another <str-post>: take the one with the ⋯ button
  const postOf = (text: string) =>
    postsA
      .locator('str-post')
      .filter({ hasText: text, has: page.getByRole('button', { name: 'More', exact: true }) })
      .first();
  const own = postOf('Post by A');
  await openMenu(own);
  await expect(menuItem(own, 'Delete…')).toBeVisible();
  await menuItem(own, 'Delete…').click();
  await page
    .getByRole('button', { name: /^Delete/ })
    .last()
    .click();
  await expect(postsA.getByText('Post by A').filter({ visible: true })).toHaveCount(0);
  await expect
    .soft(
      postsB.getByText('Post by A').filter({ visible: true }),
      'B no longer sees it, without reopening'
    )
    .toHaveCount(0, { timeout: 20_000 });
  await shot('B after A deleted', pageB);
  // At least once B opens Private posts again
  await pageB.keyboard.press('Escape');
  const postsB2 = await openPrivatePosts(pageB, chat.b.panel);
  await expect
    .soft(
      postsB2.getByText('Post by A').filter({ visible: true }),
      'B no longer sees it after reopening'
    )
    .toHaveCount(0, { timeout: 10_000 });
  await shot('B reopened after A deleted', pageB);
  const theirs = postOf('Post by B');
  await openMenu(theirs);
  await expect(menuItem(theirs, 'Delete…')).toHaveCount(0);
  await shot('only own posts can be deleted');
});

test('A `community` value changed by one member shows for the other', async ({
  page,
  relay,
  signIn,
  keys,
  secondPage,
  shot,
}) => {
  await signIn(keys.a);
  const pageB = await secondPage();
  await useTestSigner(pageB.context(), keys.b);
  const chat = await marmotChat(page, pageB, keys, 'Test group');
  // Both open "Private posts" once (it opens the group's space) and close it
  for (const side of [chat.a, chat.b]) {
    await openPrivatePosts(side.page, side.panel);
    await side.page.keyboard.press('Escape');
    await addCommunityPage(side.page);
  }

  // A picks Concert and keeps it in the group
  // The page's "Shared with" is a <select> that also answers to the name "Plan": take the combo's input
  const plan = (p: Page) => p.locator('#community-page input[role="combobox"]');
  await plan(page).click();
  await page.getByRole('option', { name: 'Concert', exact: true }).click();
  await expect(plan(page)).toHaveValue('Concert');
  const before = relay.events().filter((e) => e.kind === 445).length;
  await page.keyboard.press('Tab');
  const keepThere = page
    .locator('str-keep-prompt')
    .getByRole('button', { name: /Keep it there|Keep as chosen/ });
  if (await keepThere.isVisible({ timeout: 3_000 }).catch(() => false)) await keepThere.click();
  await shot('A chose Concert');
  // Kept in the group's space: a new group event (kind 445) on the relay
  await expect
    .configure({ soft: true })
    .poll(() => relay.events().filter((e) => e.kind === 445).length, {
      message: 'A’s pick is sent to the group (a new kind 445 event)',
      timeout: 10_000,
    })
    .toBeGreaterThan(before);

  // B: live, without a reload (#691)
  const planB = plan(pageB);
  await expect
    .soft(planB, 'B sees it without a reload')
    .toHaveValue('Concert', { timeout: 20_000 });
  await shot('B, live', pageB);
  if ((await planB.inputValue()) !== 'Concert') {
    // At least after a reload, as at 941781cb
    await openChat(pageB, keys.b);
    await chat.b.panel
      .getByRole('button', { name: /Test group/ })
      .first()
      .click();
    await openPrivatePosts(pageB, chat.b.panel);
    await pageB.keyboard.press('Escape');
    await addCommunityPage(pageB);
    await expect(planB).toHaveValue('Concert', { timeout: 20_000 });
    await shot('B, after a reload', pageB);
  }
});

test('Marmot one-to-one: messages and private posts both ways', async ({
  page,
  signIn,
  keys,
  secondPage,
  shot,
}) => {
  await signIn(keys.a);
  const pageB = await secondPage();
  await useTestSigner(pageB.context(), keys.b);
  const chat = await marmotChat(page, pageB, keys);

  // Messages
  for (const [from, to, text] of [
    [chat.a, chat.b, 'Hello from A'],
    [chat.b, chat.a, 'Hello from B'],
  ] as const) {
    // Typed, as a person would: WebKit's message box doesn't take fill()
    const box = from.panel.getByRole('textbox', { name: 'Message' });
    await box.click();
    await box.pressSequentially(text);
    await from.panel.getByRole('button', { name: 'Send' }).click();
    // On a phone the chat list (with its hidden last-message line) sits beside the open chat
    await expect(to.panel.getByText(text).filter({ visible: true }).first()).toBeVisible({
      timeout: 20_000,
    });
  }
  await shot('messages');

  // Private posts, if a one-to-one chat offers them
  const posts = await privatePostsRow(page, chat.a.panel);
  await expect.soft(posts, 'a one-to-one Marmot chat offers Private posts').toBeVisible();
  if (!(await posts.isVisible())) return;
  await posts.click();
  const postsA = page.locator('str-chat-posts').filter({ visible: true }).first();
  await writePrivatePost(page, 'Just us, from A');
  const postsB = await openPrivatePosts(pageB, chat.b.panel);
  await expect(postsB.getByText('Just us, from A').first()).toBeVisible({ timeout: 20_000 });
  await writePrivatePost(pageB, 'Just us, from B');
  await expect(postsA.getByText('Just us, from B').first()).toBeVisible({ timeout: 20_000 });
  await shot('private posts', pageB);
});

test("After removing a member, they don't see new values and their writes are ignored (#719)", () => {
  notTestable(
    'The chat has no way to remove a member from a group: not in Person details or the ⋯ menu, ' +
      'and not in its API (Marmot removes only a leaving device of the same user)'
  );
});

test('NIP-17 groups: private posts and removing someone (#720)', () => {
  notTestable('Not testable yet: NIP-17 private posts come with 7976588375 on #691 (#720)');
});

test('Marmot chats open in two tabs: the second one takes over, with its messages', async ({
  page,
  context,
  signIn,
  keys,
  secondPage,
  shot,
}) => {
  await signIn(keys.a);
  const pageB = await secondPage();
  await useTestSigner(pageB.context(), keys.b);
  const { a, b } = await marmotChat(page, pageB, keys, 'Two tabs');
  const write = async (from: Page, text: string) => {
    await from.locator('str-chat-input').getByRole('textbox').fill(text);
    await from.locator('str-chat-input').getByRole('button', { name: 'Send' }).click();
  };
  const other = await context.newPage();
  const second = await openChat(other, keys.a);
  await expect(second.getByText(/in use in another tab/)).toBeVisible();
  await write(pageB, 'While two are open');
  await expect(a.panel.locator('str-chat').getByText('While two are open').first()).toBeVisible({
    timeout: 20_000,
  });
  await shot('second tab', other);

  await second
    .getByRole('button', { name: /Two tabs/ })
    .first()
    .click();
  await expect(other.locator('str-chat').getByText(/in use in another tab/)).toBeVisible();
  await expect(other.locator('str-chat-input')).toHaveCount(0);
  await shot('its chat', other);
  await other.locator('str-chat').getByRole('button', { name: 'Use here' }).click();
  await expect(other.locator('str-chat-input')).toBeVisible({ timeout: 20_000 });
  await expect(other.locator('str-chat').getByText('While two are open').first()).toBeVisible();
  await expect(page.locator('str-chat').getByText(/in use in another tab/)).toBeVisible();
  await write(other, 'From the second tab');
  await expect(b.panel.locator('str-chat').getByText('From the second tab').first()).toBeVisible({
    timeout: 20_000,
  });
  await shot('first tab let go');

  // The tab in use closes: the other one goes on by itself
  await other.close();
  await expect(page.locator('str-chat-input')).toBeVisible({ timeout: 20_000 });
  await expect(a.panel.locator('str-chat').getByText('From the second tab').first()).toBeVisible();
});
