// @vitest-environment happy-dom
import { registerAction } from '@stufftr/plugins/actions';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@stufftr/plugin-profile/web/people-search', () => ({}));

import type { StrTree } from '@stufftr/ui/web/tree';
import { DEFAULT_CHAT_MESSAGES } from '../chatMessages';
import { ann, me, town } from '../fixtures/town';
import type { PanelContext, PanelRow, PanelView } from '../panels';
import type { NostrChat } from './chatElement';
import { showDetails } from './details';
import type { StrChatListDetails } from './listDetailsElement';
import type { NostrChatList } from './listElement';
import type { StrChatNew } from './newElement';
import type { NostrChatPanel } from './panelElement';
import './panelElement';
import { detailsOf } from '../fixtures/details';

const stops: Array<() => void> = [];
const register = (section: PanelRow | PanelView) => stops.push(registerAction(section));

afterEach(() => {
  document.body.replaceChildren();
  for (const stop of stops.splice(0)) stop();
});

/** The panel with the list and an open channel */
async function open() {
  const t = await town();
  const message = t.says(ann, 'Hello');
  const panel = Object.assign(document.createElement('str-chat-panel') as NostrChatPanel, {
    chat: t.chat,
    conversation: t.channels.general.id,
  });
  document.body.append(panel);
  await panel.updateComplete;
  const inside = <T extends HTMLElement>(selector: string) =>
    panel.shadowRoot?.querySelector(selector) as T;
  const list = inside<NostrChatList>('str-chat-list');
  const chat = inside<NostrChat>('str-chat');
  await expect.poll(() => chat._open?.id).toBe(t.channels.general.id);
  const menuRoot = () => list.shadowRoot?.querySelector('str-app-nav')?.shadowRoot;
  await expect.poll(() => menuRoot()?.querySelector('str-tree')).toBeTruthy();
  const tree = menuRoot()?.querySelector('str-tree') as StrTree;
  const fromList = menuRoot()?.querySelector('str-chat-list-details') as StrChatListDetails;
  const act = (id: string, action: string) =>
    tree.dispatchEvent(new CustomEvent('str-tree-action', { detail: { id, action } }));
  const menu = (selector: string, label: string) => {
    const found = [...(chat.shadowRoot?.querySelectorAll<HTMLElement>(selector) ?? [])].find(
      (e) => e.textContent?.trim() === label
    );
    if (!found) throw new Error(`No ${label}`);
    found.click();
  };
  const ofChat = () => detailsOf(chat, () => menu('.header .str-menu-item', 'Details'));
  const ofCommunity = () => detailsOf(fromList, () => act('community:town:town', 'details'));
  return {
    ...t,
    message,
    panel,
    list,
    fromList,
    element: chat,
    tree,
    act,
    menu,
    ofChat,
    ofCommunity,
  };
}

const row = (set: Partial<PanelRow>): PanelRow => ({
  id: 'test-row',
  label: 'Do it',
  place: 'chat:conversation',
  run: async () => ({ success: true, data: undefined }),
  ...set,
});

describe('details', () => {
  it('a channel: its people, security and settings, and the way to its community', async () => {
    const { ofChat, chat, channels, element } = await open();
    expect(
      [...(element.shadowRoot?.querySelectorAll('.header .str-menu-item') ?? [])].map((e) =>
        e.textContent?.trim()
      )
    ).toEqual(['Pin', 'Mute', 'Mark as unread', 'Archive', 'Search messages', 'Details']);
    const details = await ofChat();
    expect(details.heading()).toBe('Channel');
    expect(details.root.textContent).toContain('Encrypted');
    // A channel isn't left alone: that is in the community's
    expect(details.labels()).not.toContain('Leave community');
    details.click('Archive');
    await expect.poll(async () => (await chat.settings(channels.general.id)).archived).toBe(true);
    await expect.poll(details.labels).toContain('Move out of the archive');
    details.click('Community');
    await expect.poll(details.heading).toBe('Community');
    expect(details.labels()).toContain('Leave community');
    details.root.querySelector<HTMLButtonElement>('[slot=start]')?.click();
    await expect.poll(details.heading).toBe('Channel');
  });

  it('a message: who sent it and its raw data, instead of Info', async () => {
    const { element, menu, message } = await open();
    expect(element.shadowRoot?.querySelector('.row')?.textContent).not.toContain('Info');
    const details = await detailsOf(element, () => menu('.row .str-menu-item', 'Details'));
    expect(details.heading()).toBe('Message');
    const info = details.root.querySelector('str-chat-info');
    await info?.updateComplete;
    expect(info?.entry?.message.id).toBe(message.id);
    details.root.querySelector<HTMLButtonElement>('button.str-list-item')?.click();
    await expect.poll(details.heading).toBe('Person');
    expect(details.root.querySelector('str-chat-person')?.pubkey).toBe(ann);
  });

  it('a community, from the list: muted as a whole, and left with all its channels', async () => {
    const { ofCommunity, chat, panel, tree } = await open();
    const details = await ofCommunity();
    const select = details.root.querySelector('select') as HTMLSelectElement;
    select.selectedIndex = select.options.length - 1;
    select.dispatchEvent(new Event('change'));
    await expect.poll(async () => (await chat.settings('community:town:town')).muted).toBe(true);
    await expect.poll(() => tree.items[0]?.badges).toEqual([{ text: '🔕' }]);
    details.click('Leave community');
    expect(await chat.list()).toHaveLength(2);
    details.answer();
    await expect.poll(async () => (await chat.list()).length).toBe(0);
    // The open channel went with it
    await expect.poll(() => panel.conversation).toBeUndefined();
  });

  it('a channel says when its community is muted, and leads there', async () => {
    const { chat, ofChat } = await open();
    const details = await ofChat();
    const label = 'Muted with the community';
    expect(details.labels()).not.toContain(label);
    await chat.configure('community:town:town', { muted: true });
    await expect.poll(details.labels).toContain(label);
    details.click(label);
    await expect.poll(details.heading).toBe('Community');
  });

  it("a deleted channel's community: asks about leaving it all, and closes its other channels", async () => {
    const { fromList, panel, tell, channels, chat } = await open();
    tell().onConversation({ ...channels.music, closed: 'deleted' });
    const leave = vi.spyOn(chat, 'leave').mockResolvedValue({ success: true, data: undefined });
    const details = await detailsOf(fromList, () =>
      showDetails(fromList, { panel: 'chat:community', conversation: channels.music.id })
    );
    details.click('Leave community');
    expect(details.element._asking?.message).toBe(
      DEFAULT_CHAT_MESSAGES.leaveCommunityConfirm('Town')
    );
    details.answer();
    await expect.poll(() => panel.conversation).toBeFalsy();
    expect(leave).toHaveBeenCalledWith(channels.music.id);
  });

  it('a message found from the list shows in its chat', async () => {
    const { list, fromList, act, channels, panel, element, says } = await open();
    const song = says(ann, 'A song', channels.music);
    const details = await detailsOf(fromList, () => act(channels.music.id, 'details'));
    details.click('Search messages');
    await expect.poll(details.heading).toBe('Search messages');
    const jumped = vi.fn();
    list.addEventListener('chat-message', (e) => jumped((e as CustomEvent).detail));
    details.root
      .querySelector('str-chat-search')
      ?.dispatchEvent(new CustomEvent('chat-jump', { detail: song.id }));
    expect(jumped).toHaveBeenCalledWith(song.id);
    await expect.poll(() => element._open?.id).toBe(channels.music.id);
    expect(panel.conversation).toBe(channels.music.id);
    await expect
      .poll(() => element.shadowRoot?.querySelector('.found')?.getAttribute('data-id'))
      .toBe(song.id);
    expect(fromList.shadowRoot?.querySelector('str-chat-details')).toBeNull();
  });
});

describe('what packages add', () => {
  it('says when its code cannot be loaded, and tries again', async () => {
    let isOnline = false;
    const load = vi.fn(async () => {
      if (!isOnline) throw new Error('Offline');
    });
    register({
      id: 'lazy',
      label: 'Invites',
      place: 'chat:community',
      tagName: 'test-lazy',
      load,
    });
    const details = await (await open()).ofCommunity();
    const alert = () => details.root.querySelector('[role=alert]')?.textContent;
    await expect.poll(alert).toContain('Offline');
    expect(load).toHaveBeenCalledTimes(1);
    isOnline = true;
    details.click('Try again');
    await expect.poll(() => details.root.querySelector('test-lazy')).toBeTruthy();
    expect(alert()).toBeUndefined();
    expect(details.labels()).not.toContain('Try again');
  });

  it('is there while it applies, dangerous rows last', async () => {
    let may = false;
    register(row({ id: 'ban', label: 'Ban', isDanger: true, place: 'chat:community' }));
    register(row({ id: 'edit', label: 'Edit', place: 'chat:community', isShown: () => may }));
    const { ofCommunity, tell } = await open();
    const details = await ofCommunity();
    expect(details.labels().slice(-2)).toEqual(['Ban', 'Leave community']);
    expect(details.labels()).not.toContain('Edit');
    // The user got the right while the panel is open
    may = true;
    tell().onChange();
    await expect.poll(() => details.labels().slice(-3)).toEqual(['Edit', 'Ban', 'Leave community']);
  });

  it('asks first, gets the context, and shows its error in the panel', async () => {
    const run = vi.fn(async (_context: PanelContext) => ({
      success: false as const,
      error: new Error("You can't do this anymore"),
    }));
    register(row({ run, confirm: 'Really?' }));
    const { ofChat, channels } = await open();
    const details = await ofChat();
    details.click('Do it');
    expect(details.element._asking?.message).toBe('Really?');
    expect(run).not.toHaveBeenCalled();
    details.answer();
    await expect
      .poll(() => details.root.querySelector('[role=alert]')?.textContent)
      .toContain("You can't do this anymore");
    expect(run.mock.calls[0]?.[0].conversation.id).toBe(channels.general.id);
  });

  it('keeps its element while the chat changes, and tells it so', async () => {
    register({
      id: 'view',
      label: 'Invites',
      place: 'chat:community',
      tagName: 'test-invites',
    });
    const { ofCommunity, says } = await open();
    const details = await ofCommunity();
    type View = HTMLElement & { context: PanelContext };
    const find = () => details.root.querySelector<View>('str-section[label=Invites] test-invites');
    await expect.poll(() => find()?.context.chat.pubkey).toBe(me);
    const [view, context] = [find(), find()?.context];
    says(ann, 'Again');
    await expect.poll(() => find()?.context).not.toBe(context);
    expect(find()).toBe(view);
  });
});

describe('the list', () => {
  it('pins and mutes a chat without opening it', async () => {
    const { act, chat, channels, tree, panel } = await open();
    act(channels.music.id, 'pin');
    await expect.poll(async () => (await chat.settings(channels.music.id)).pinned).toBe(true);
    act(channels.music.id, 'mute');
    const music = () => tree.items[0]?.children?.find((c) => c.id === channels.music.id);
    await expect.poll(() => music()?.badges).toEqual([{ text: '📌' }, { text: '🔕' }]);
    expect(music()?.actions?.map((a) => a.label)).toEqual([
      'Unpin',
      'Unmute',
      'Mark as unread',
      'Archive',
      'Search messages',
      'Details',
    ]);
    expect(panel.conversation).toBe(channels.general.id);
  });

  it('opens the search of a chat from its menu', async () => {
    const { act, channels, fromList, panel } = await open();
    const details = await detailsOf(fromList, () => act(channels.music.id, 'search'));
    await expect.poll(details.heading).toBe('Search messages');
    expect(details.root.querySelector('str-chat-search')).toBeTruthy();
    expect(panel.conversation).toBe(channels.general.id);
  });

  it('New chat founds a community where a transport can', async () => {
    const { list, founded, panel, village } = await open();
    const starts = list.shadowRoot
      ?.querySelector('str-app-nav')
      ?.shadowRoot?.querySelector('str-chat-new') as StrChatNew;
    starts.show();
    await starts.updateComplete;
    const form = [...(starts.shadowRoot?.querySelectorAll('form') ?? [])].find((f) =>
      f.textContent?.includes('New community')
    ) as HTMLFormElement;
    (form.elements.namedItem('title') as HTMLInputElement).value = 'Village';
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    await expect.poll(() => founded).toEqual([{ title: 'Village', about: '' }]);
    await expect.poll(() => panel.conversation).toBe(village.id);
  });
});
