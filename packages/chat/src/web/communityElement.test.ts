// @vitest-environment happy-dom
import { setManifestRelaysMode, setRelayAnswer } from '@stufftr/local/browser';
import { getComponent } from '@stufftr/plugins/components';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { INVITES, me, town } from '../fixtures/town';
import '../components';
import { type ChatFilter, matchesFilter } from '../listFilter';
import type { NostrChat } from './chatElement';
import type { StrChatCommunity } from './communityElement';
import './chatElement';
import type { NostrChatPanel } from './panelElement';

const LINK = 'https://chat.example.com/invite/abc#secret';
type Town = Awaited<ReturnType<typeof town>>;

/** As a manifest places it */
const place = (t: Town, input: Record<string, unknown>): NostrChat => {
  const set = getComponent('str-chat')?.properties?.(input, { id: 'x' });
  const element = Object.assign(document.createElement('str-chat'), { chat: t.chat }, set);
  document.body.append(element);
  return element;
};
const partOf = async (chat: NostrChat): Promise<StrChatCommunity> => {
  const find = () => chat.shadowRoot?.querySelector('str-chat-community');
  await expect.poll(() => find()?.shadowRoot?.childElementCount).toBeTruthy();
  return find() as StrChatCommunity;
};
const inside = <T extends HTMLElement>(element: HTMLElement, selector: string) =>
  element.shadowRoot?.querySelector<T>(selector);
const textOf = (element: HTMLElement) =>
  element.shadowRoot?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const preview = (element: HTMLElement) =>
  inside(element, 'str-community-preview')?.shadowRoot?.textContent ?? '';

beforeEach(() => {
  setManifestRelaysMode('ask');
  setRelayAnswer(INVITES);
});
afterEach(() => document.body.replaceChildren());

describe('a community on a page', () => {
  it('shows its members its channels only, and opens none by itself', async () => {
    const t = await town();
    t.tell().onConversation(t.village);
    const part = await partOf(place(t, { community: 'town:town' }));
    const panel = () => inside<NostrChatPanel>(part, 'str-chat-panel');
    await expect.poll(panel).toBeTruthy();
    const filter = panel()?.filter as ChatFilter;
    const listed = (await t.chat.list()).filter((s) => matchesFilter(s, filter));
    expect(listed.map((s) => s.conversation.id).sort()).toEqual(['town:general', 'town:music']);
    expect(panel()?.conversation).toBeUndefined();
    expect(t.previewed).toEqual([]);
  });

  it('shows one channel by its id, or says that it isn’t there', async () => {
    const t = await town();
    const part = await partOf(place(t, { community: 'town:town', channel: 'music' }));
    await expect.poll(() => inside<NostrChat>(part, 'str-chat')?.conversation).toBe('town:music');
    expect(inside(part, 'str-chat-panel')).toBeNull();
    const other = await partOf(place(t, { community: 'town:town', channel: 'secret' }));
    await expect.poll(() => textOf(other)).toContain('This channel isn’t there');
  });

  it('says to others that an id alone lets nobody in', async () => {
    const part = await partOf(place(await town(), { community: 'town:elsewhere' }));
    await expect.poll(() => textOf(part)).toContain('you need an invite link');
  });
});

describe('an invite link on a page', () => {
  it('asks before it reads the link’s relays, without the community’s name', async () => {
    const t = await town();
    const part = await partOf(place(t, { community: LINK }));
    await expect.poll(() => textOf(part)).toContain('This page invites you to a community.');
    expect(inside(part, 'str-relays-ask')?.shadowRoot?.textContent).toBeDefined();
    expect(textOf(part)).not.toMatch(/Village|secret/);
    expect(t.previewed).toEqual([]);
    setRelayAnswer(INVITES, 'connect');
    await expect.poll(() => preview(part)).toContain('Join Village?');
    expect(t.previewed).toEqual([[INVITES]]);
    expect(t.joined).toEqual([]);
  });

  it('reads nothing when the reader said no, or the page has its relays off', async () => {
    const t = await town();
    setRelayAnswer(INVITES, 'dont');
    const refused = await partOf(place(t, { community: LINK }));
    await expect.poll(() => textOf(refused)).toContain('aren’t read on this device');
    setRelayAnswer(INVITES, 'connect');
    const off = await partOf(place(t, { community: LINK, manifestRelays: false }));
    await expect.poll(() => textOf(off)).toContain('aren’t read on this device');
    // The first one follows the new answer
    await expect.poll(() => preview(refused)).toContain('Join Village?');
    expect(t.previewed).toHaveLength(1);
  });

  it('joins only when the reader presses Join, then knows the community without its relays', async () => {
    const t = await town();
    setRelayAnswer(INVITES, 'connect');
    const part = await partOf(place(t, { community: LINK }));
    await expect.poll(() => preview(part)).toContain('Join Village?');
    const buttons = inside(part, 'str-community-preview')?.shadowRoot?.querySelectorAll('button');
    // On a page there is nothing to cancel
    expect(buttons).toHaveLength(1);
    expect(t.joined).toEqual([]);
    buttons?.[0]?.click();
    const panel = () => inside<NostrChatPanel>(part, 'str-chat-panel');
    await expect.poll(() => panel()?.conversation).toBe(t.village.id);
    expect(t.joined).toEqual([LINK]);
    const kept = await t.chat.settings('community:town:village');
    expect(kept.invites).toEqual(['abc']);

    setRelayAnswer(INVITES);
    const again = await partOf(place(t, { community: LINK }));
    await expect.poll(() => inside(again, 'str-chat-panel')).toBeTruthy();
    expect(t.previewed).toHaveLength(1);
  });

  it('opens at once for who is in it already', async () => {
    const t = await town();
    setManifestRelaysMode('allow');
    const part = await partOf(place(t, { community: LINK.replace('abc', 'known') }));
    await expect.poll(() => inside(part, 'str-chat-panel')).toBeTruthy();
    expect(t.chat.pubkey).toBe(me);
    expect(t.joined).toEqual([]);
  });
});

describe('what a manifest may name as a community', () => {
  it('is an id or a link with its secret, and a conversation goes first', () => {
    const given = (input: Record<string, unknown>) =>
      getComponent('str-chat')?.properties?.(input, { id: 'x' });
    for (const community of ['', 7, 'https://a.example/invite/x', 'group'])
      expect(given({ community })).not.toHaveProperty('community');
    expect(given({ community: LINK })).toMatchObject({ community: LINK, inviteRelays: 'ask' });
    expect(given({ community: LINK, conversation: 'nip28:a' })).not.toHaveProperty('community');
  });
});
