/** #963: a post pinned to the app's menu from its "⋯" menu, until the event it is about is over */
import { menuItem, openDemo, openMenu, pasteManifest } from './support/demo';
import { expect, test } from './support/fixtures';
import { seedEvent } from './support/seed';

const TEXT = 'Bands I want to see';

/** A menu, a list of posts, and the post that is open */
const page = (author: string) => ({
  $schema: 'stufftr:manifest@0.1.0',
  id: 'test-menu',
  version: '0.1.0',
  metadata: { name: 'Test menu' },
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'app',
        state: { openPost: '', pinned: [] },
        elements: {
          app: { type: 'StrSection', props: { label: 'App' }, children: ['menu', 'open', 'list'] },
          menu: {
            type: 'StrAppNav',
            props: {
              chats: false,
              post: { $bindState: '/openPost' },
              pinned: { $bindState: '/pinned' },
            },
            children: [],
          },
          open: {
            type: 'StrPost',
            props: { address: { $state: '/openPost' }, thread: true },
            visible: { $state: '/openPost' },
            children: [],
          },
          list: {
            type: 'StrFeed',
            props: { kinds: [1], filters: [{ authors: [author] }] },
            visible: { $state: '/openPost', not: true },
            children: [],
          },
        },
      },
    },
  ],
});

test('A post is pinned to the menu until the festival is over, opened there and unpinned', async ({
  page: tab,
  relay,
  keys,
  shot,
}) => {
  const now = Math.floor(Date.now() / 1000);
  seedEvent(relay, keys.a, {
    kind: 31923,
    created_at: now,
    content: '',
    tags: [
      ['d', 'fest'],
      ['title', 'Summer Fest'],
      ['start', String(now + 3600)],
      ['end', String(now + 3 * 86400)],
    ],
  });
  seedEvent(relay, keys.a, {
    kind: 1,
    created_at: now,
    content: TEXT,
    tags: [['a', `31923:${keys.a.pubkey}:fest`]],
  });
  await openDemo(tab, { keeper: false });
  const preview = await pasteManifest(tab, page(keys.a.pubkey));
  const list = preview.locator('str-post-feed').first();
  await expect(list.getByText(TEXT).first()).toBeVisible();

  await openMenu(list);
  await menuItem(list, 'Pin to the menu').click();
  const dialog = tab.getByRole('dialog', { name: 'Pin to the menu' });
  const pin = tab.locator('str-post-pin');
  await pin.getByRole('textbox', { name: 'Name in the menu' }).fill('My picks');
  await pin.getByRole('radio', { name: 'Until “Summer Fest” is over' }).check();
  await shot('pinning');
  await pin.getByRole('button', { name: 'Pin', exact: true }).click();
  await expect(pin.getByText('It is in the menu')).toBeVisible();
  await dialog.getByRole('button', { name: 'Close' }).click();

  const menu = preview.locator('str-app-nav');
  const line = menu.getByRole('treeitem', { name: /My picks/ });
  await expect(line).toContainText('until');
  await line.getByText('My picks', { exact: true }).click();
  await expect(preview.locator('str-post-address').getByText(TEXT).first()).toBeVisible();
  await shot('opened');

  await menu.getByRole('button', { name: /My picks/ }).click();
  await menuItem(menu, 'Unpin').click();
  await expect(line).toHaveCount(0);
});
