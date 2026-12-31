/**
 * #729 "Groups" (chat: /examples/chat-pwa/), account A and B in two browsers, on the local relay
 */
import type { Page } from '@playwright/test';
import {
  acceptRequest,
  marmotChat,
  openChat,
  openPrivatePosts,
  openRequest,
  privatePostsRow,
  writePrivatePost,
} from './support/chat';
import { menuItem, openMenu } from './support/demo';
import { expect, notTestable, test } from './support/fixtures';
import { seedEvent } from './support/seed';
import { throwawayKey, useTestSigner } from './support/testSigner';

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
  await page.keyboard.press('Tab');
  // Asked once before the first value leaves the device; it comes a moment after the change
  await page
    .locator('str-keep-prompt')
    .getByRole('button', { name: /Keep it there|Keep as chosen/ })
    .click();
  await shot('A chose Concert');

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

test('NIP-17 groups: private posts and removing someone (#720, #728)', async ({
  page,
  relay,
  signIn,
  keys,
  secondPage,
  shot,
}) => {
  const carol = throwawayKey();
  const created_at = Math.floor(Date.now() / 1000);
  seedEvent(relay, carol, {
    ...{ kind: 0, created_at, tags: [] },
    content: JSON.stringify({ name: 'Carol' }),
  });
  // Where they get private messages
  const inbox = [['relay', 'wss://inbox.example']];
  for (const key of [keys.b, carol])
    seedEvent(relay, key, { kind: 10050, created_at, tags: inbox, content: '' });
  await signIn(keys.a);
  const pageB = await secondPage();
  await useTestSigner(pageB.context(), keys.b);
  const panelB = await openChat(pageB, keys.b);
  const panelA = await openChat(page, keys.a);
  await panelA.getByRole('button', { name: 'New chat' }).click();
  const search = page.locator('str-chat-people input[type=search]');
  const picked = page.locator('str-chat-people str-removable-chip');
  for (const [i, { npub }] of [keys.b, carol].entries()) {
    await search.fill(npub);
    await expect(picked).toHaveCount(i + 1);
  }
  await page.getByRole('textbox', { name: 'Title (for groups)' }).fill('Zine');
  await page
    .getByRole('combobox', { name: 'New private chats use' })
    .selectOption({ label: 'NIP-17' });
  await page.getByRole('button', { name: 'Start' }).click();
  const chatA = panelA.locator('str-chat');
  // Typed, as a person would: a chat just opened still loads its draft
  const box = chatA.getByRole('textbox', { name: 'Message' });
  await box.click();
  await box.pressSequentially('Hello all');
  await chatA.getByRole('button', { name: 'Send', exact: true }).click();
  // B doesn't know A
  await openRequest(panelB);
  await acceptRequest(panelB);
  const chatB = panelB.locator('str-chat');
  await expect(chatB.getByText('Hello all')).toBeVisible();
  const draftB = chatB.getByRole('textbox', { name: 'Message' });
  await draftB.click();
  await draftB.pressSequentially('A draft');
  await openPrivatePosts(page, panelA);
  await writePrivatePost(page, 'Before the move');
  await page.keyboard.press('Escape');

  await chatA.getByRole('button', { name: 'Chat options' }).click();
  await page.getByRole('menuitem', { name: 'Details' }).click();
  await page
    .getByRole('button', { name: /^Carol/ })
    .filter({ visible: true })
    .first()
    .click();
  await page.getByRole('button', { name: 'Remove from the group' }).click();
  await shot('Asked');
  await page
    .locator('str-confirm-dialog')
    .getByRole('button', { name: 'Remove from the group' })
    .click();
  const text = 'Zine goes on here, without Carol.';
  await expect(chatA.getByText(text)).toBeVisible();
  await expect(chatA.getByText('Hello all')).toHaveCount(0);
  await shot('New chat');

  // B: the old chat leads to the new one, which has the private posts
  await expect(chatB.getByText('This group goes on in a new chat, without Carol.')).toBeVisible({
    timeout: 20_000,
  });
  await shot('B, old chat', pageB);
  // Writing here, where Carol still reads, takes one more press (#1081)
  const boxB = chatB.getByRole('textbox', { name: 'Message' });
  await expect(boxB).toHaveCount(0);
  await chatB.getByRole('button', { name: 'Write here anyway' }).click();
  await expect(boxB).toBeFocused();
  await expect(boxB).toHaveText('A draft');
  await expect(chatB.getByRole('button', { name: 'Write here anyway' })).toHaveCount(0);
  await shot('B, writes anyway', pageB);
  await chatB.getByRole('button', { name: 'Open it' }).click();
  await expect(chatB.getByText(text)).toBeVisible();
  const posts = await openPrivatePosts(pageB, panelB);
  await expect(posts.getByText('Before the move').first()).toBeVisible({ timeout: 20_000 });
  await shot('B, new chat', pageB);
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
