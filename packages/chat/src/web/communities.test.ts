// @vitest-environment happy-dom
import type { StrTree, TreeItem } from '@stufftr/ui/web/tree';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@stufftr/plugin-profile/web/people-search', () => ({}));

import { ann, me, town } from '../fixtures/town';
import type { NostrChat } from './chatElement';
import type { NostrChatList } from './listElement';
import type { StrChatNew } from './newElement';
import type { NostrChatPanel } from './panelElement';
import './panelElement';

const LINK = 'https://chat.example.com/invite/abc#secret';

type Town = Awaited<ReturnType<typeof town>>;

const show = <T extends HTMLElement>(tag: string, t: Town, set: Partial<T> = {}): T => {
  const element = Object.assign(document.createElement(tag) as T, { chat: t.chat }, set);
  document.body.append(element);
  return element;
};
const inside = <T extends HTMLElement>(element: HTMLElement, selector: string): T => {
  const found = element.shadowRoot?.querySelector<T>(selector);
  if (!found) throw new Error(`No ${selector}`);
  return found;
};
/** The list is an `<str-app-nav>`: its parts are in there */
const partOf = <T extends HTMLElement>(list: HTMLElement, selector: string) =>
  list.shadowRoot?.querySelector('str-app-nav')?.shadowRoot?.querySelector<T>(selector);
const rowsOf = (list: HTMLElement) => [
  ...(list.shadowRoot
    ?.querySelector('str-app-nav')
    ?.shadowRoot?.querySelectorAll<HTMLElement>('.entry') ?? []),
];
const treeOf = async (list: HTMLElement): Promise<StrTree> => {
  await expect.poll(() => partOf(list, 'str-tree')).toBeTruthy();
  return partOf<StrTree>(list, 'str-tree') as StrTree;
};
const pick = (tree: StrTree, selected: string) =>
  tree.dispatchEvent(new CustomEvent('str-select', { detail: { selected } }));

afterEach(() => document.body.replaceChildren());

describe('communities in <str-chat-list>', () => {
  it('are trees of their channels, with the threads the user is in', async () => {
    const t = await town();
    const root = t.says(me, 'Lunch?');
    t.replies(ann, root, 'Yes');
    t.says(ann, 'Song?', t.channels.music);
    const list = show<NostrChatList>('str-chat-list', t);
    const tree = await treeOf(list);
    expect(tree.items).toMatchObject([
      {
        label: 'Town',
        group: true,
        children: [
          { label: 'general', count: 0, children: [{ label: 'Lunch?', count: 1 }] },
          { label: 'music', count: 1, children: [] },
        ],
      },
    ]);
    // Channels are not rows of their own
    expect(rowsOf(list)).toHaveLength(0);
  });

  it('show a pinned channel on top, and leave it and its community in place', async () => {
    const t = await town();
    await t.chat.configure(t.channels.music.id, { pinned: true });
    const list = show<NostrChatList>('str-chat-list', t);
    const tree = await treeOf(list);
    await expect.poll(() => rowsOf(list).length).toBe(1);
    expect(rowsOf(list)[0]?.textContent).toMatch(/music[\s\S]*Town/);
    expect(tree.items[0]?.children).toHaveLength(2);
  });

  it('have menus of their own: a community, its channels, and threads', async () => {
    const t = await town();
    const root = t.says(me, 'Lunch?');
    t.replies(ann, root, 'Yes');
    const tree = await treeOf(show<NostrChatList>('str-chat-list', t));
    const [community] = tree.items;
    const labels = (item?: TreeItem) => item?.actions?.map((a) => a.label);
    expect(labels(community)).toEqual(['Mute', 'Details']);
    expect(labels(community?.children?.[0])).toContain('Archive');
    const thread = community?.children?.[0]?.children?.[0];
    expect(labels(thread)).toEqual(['Mute', 'Leave thread', 'Details']);
    tree.dispatchEvent(
      new CustomEvent('str-tree-action', { detail: { id: community?.id, action: 'mute' } })
    );
    await expect.poll(() => labels(tree.items[0])).toEqual(['Unmute', 'Details']);
  });

  it('stay folded, on every device of the user', async () => {
    const t = await town();
    const tree = await treeOf(show<NostrChatList>('str-chat-list', t));
    const { id } = tree.items[0] ?? { id: '' };
    tree.dispatchEvent(new CustomEvent('str-fold', { detail: { id, folded: true } }));
    await expect.poll(() => tree.items[0]?.folded).toBe(true);
    expect((await t.chat.settings(id)).folded).toBe(true);
    const again = await treeOf(show<NostrChatList>('str-chat-list', t));
    expect(again.items[0]?.folded).toBe(true);
  });

  it('open channels and threads in the panel', async () => {
    const t = await town();
    const root = t.says(me, 'Lunch?');
    t.replies(ann, root, 'Yes');
    const panel = show<NostrChatPanel>('str-chat-panel', t);
    await panel.updateComplete;
    const list = inside<NostrChatList>(panel, 'str-chat-list');
    const chat = inside<NostrChat>(panel, 'str-chat');
    const tree = await treeOf(list);
    const channel = tree.items[0]?.children?.[0];
    pick(tree, channel?.children?.[0]?.id ?? '');
    await expect.poll(() => chat._threadRoot?.id).toBe(root.id);
    expect([panel.conversation, panel.thread]).toEqual([t.channels.general.id, root.id]);
    await expect.poll(() => tree.selected).toBe(channel?.children?.[0]?.id);
    // The channel itself leads out of the thread
    pick(tree, channel?.id ?? '');
    await expect.poll(() => chat._threadRoot).toBeUndefined();
    expect(panel.conversation).toBe(t.channels.general.id);
  });
});

describe('an invite link', () => {
  const preview = (element: HTMLElement) =>
    element.shadowRoot?.querySelector('str-community-preview') as
      | (HTMLElement & { community?: { title: string } })
      | null;

  it('shows where it leads in <str-chat>, and joins on Join only', async () => {
    const t = await town();
    const element = show<NostrChat>('str-chat', t, { target: LINK });
    await expect.poll(() => preview(element)?.community?.title).toBe('Village');
    expect(t.joined).toEqual([]);
    expect(preview(element)?.shadowRoot?.textContent).toContain('Join Village?');
    expect(document.body.outerHTML + preview(element)?.shadowRoot?.innerHTML).not.toContain(
      'secret'
    );
    inside<HTMLButtonElement>(preview(element) as HTMLElement, '.str-filled').click();
    await expect.poll(() => element._open?.id).toBe(t.village.id);
    expect(t.joined).toEqual([LINK]);
  });

  it("isn't replaced by what another chat said about it before", async () => {
    const [before, t] = [await town(), await town()];
    let refuse = () => {};
    const refused = new Promise<{ success: false; error: Error }>((resolve) => {
      refuse = () => resolve({ success: false, error: new Error('Not a channel id') });
    });
    const slow = { ...before.chat, transports: [], open: () => refused };
    const element = show<NostrChat>('str-chat', { ...t, chat: slow }, { target: LINK });
    await expect.poll(() => element._opening).toBe(true);
    element.chat = t.chat;
    await expect.poll(() => preview(element)?.community?.title).toBe('Village');
    refuse();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(preview(element)?.community?.title).toBe('Village');
  });

  it('is left with Cancel', async () => {
    const t = await town();
    const element = show<NostrChat>('str-chat', t, { target: LINK });
    await expect.poll(() => preview(element)).toBeTruthy();
    preview(element)?.dispatchEvent(new CustomEvent('str-cancel'));
    await expect.poll(() => preview(element)).toBeNull();
    expect(t.joined).toEqual([]);
  });

  it('opens the community when the user is in it already', async () => {
    const t = await town();
    const element = show<NostrChat>('str-chat', t, { target: `${LINK}-known` });
    await expect.poll(() => element._open?.id).toBe(t.channels.general.id);
    expect(t.joined).toEqual([]);
  });

  it('can be opened from New chat', async () => {
    const t = await town();
    const list = show<NostrChatList>('str-chat-list', t);
    await treeOf(list);
    const starts = partOf(list, 'str-chat-new') as StrChatNew;
    await starts._openTarget(t.chat, LINK);
    await expect.poll(() => preview(starts)?.community?.title).toBe('Village');
    expect(t.joined).toEqual([]);
    const selected = vi.fn();
    list.addEventListener('chat-select', (e) => selected((e as CustomEvent).detail.id));
    preview(starts)?.dispatchEvent(new CustomEvent('str-join'));
    await expect.poll(() => selected.mock.calls).toEqual([[t.village.id]]);
    expect(t.joined).toEqual([LINK]);
  });

  it.each([
    [LINK, 'high'],
    ['a'.repeat(64), 'basic'],
  ] as const)(
    "isn't opened from New chat below the panel's min-security: %s",
    async (target, min) => {
      const t = await town();
      const panel = show<NostrChatPanel>('str-chat-panel', t, { minSecurity: min });
      await panel.updateComplete;
      const list = inside<NostrChatList>(panel, 'str-chat-list');
      const open = vi.spyOn(t.chat, 'open');
      await expect.poll(() => partOf(list, 'str-chat-new')).toBeTruthy();
      const starts = partOf(list, 'str-chat-new') as StrChatNew;
      await starts._openTarget(t.chat, target);
      expect(starts._error).toContain('not secure enough');
      expect(preview(starts)).toBeNull();
      expect(open).not.toHaveBeenCalled();
    }
  );
});
