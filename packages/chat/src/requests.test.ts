import { memorySettings } from '@stufftr/local';
import type { SignedEvent } from '@stufftr/signer';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { chatMenuSource } from './browser/menuSource';
import { type ChatOptions, createChat } from './chat';
import { textMessage } from './messages';
import type { MuteList } from './muteList';
import { notifyMessages } from './notifications';
import { REQUESTS_ID } from './requests';
import { memoryRelays, type TestAccount, testAccount } from './testing';
import { nip17Transport } from './transports/nip17';

const relays = vi.hoisted(() => ({ current: undefined as unknown }));
vi.mock('./relays', () => {
  const now = () => relays.current as ReturnType<typeof memoryRelays>;
  return {
    followRelays: (...args: Parameters<ReturnType<typeof memoryRelays>['followRelays']>) =>
      now().followRelays(...args),
    sendTo: (event: SignedEvent) => now().sendTo(event),
    inboxRelays: () => now().inboxRelays(),
    announceInbox: async () => {},
    accountLogin: () => undefined,
  };
});

const [alice, bob, carol] = [testAccount(), testAccount(), testAccount()];
const start = (who: TestAccount, options: Partial<ChatOptions> = {}) =>
  createChat({
    signer: who.signer,
    transports: [nip17Transport()],
    knows: async () => false,
    ...options,
  });
type Chat = Awaited<ReturnType<typeof start>>;

const write = async (chat: Chat, to: readonly TestAccount[], text: string): Promise<string> => {
  const made = await chat.create('nip17', { members: to.map((t) => t.pubkey) });
  if (!made.success) throw made.error;
  await chat.send(made.data.id, textMessage(text));
  return made.data.id;
};
const ids = async (chat: Chat) => ({
  list: (await chat.list()).map((s) => s.conversation.id),
  requests: (await chat.requests()).map((s) => s.conversation.id),
});
const has = (chat: Chat, id: string, count = 1) =>
  vi.waitFor(() => expect(chat.messages(id)).toHaveLength(count));

describe('first messages of a stranger', () => {
  beforeEach(() => {
    relays.current = memoryRelays();
  });

  it('are a request until the user accepts it, also on their other devices', async () => {
    const id = await write(await start(alice), [bob], 'Hi');
    const settings = memorySettings();
    const b = await start(bob, { settings });
    await has(b, id);
    expect(await ids(b)).toEqual({ list: [], requests: [id] });
    expect((await b.settings(id)).request).toBe('pending');
    await b.accept(id);
    expect(await ids(b)).toEqual({ list: [id], requests: [] });
    const other = await start(bob, { settings });
    await has(other, id);
    expect(await ids(other)).toEqual({ list: [id], requests: [] });
  });

  it('are gone when declined, with what comes later, until the user writes themselves', async () => {
    const a = await start(alice);
    const id = await write(a, [bob], 'Hi');
    const b = await start(bob);
    await has(b, id);
    await b.decline(id);
    await a.send(id, textMessage('Hello?'));
    await has(b, id, 2);
    expect(await ids(b)).toEqual({ list: [], requests: [] });
    await b.create('nip17', { members: [alice.pubkey] });
    expect(await ids(b)).toEqual({ list: [id], requests: [] });
  });

  it('are a chat when the user follows them, as soon as that is known, or answers', async () => {
    const id = await write(await start(alice), [bob], 'Hi');
    let tell = (_known: boolean) => {};
    const knows = () =>
      new Promise<boolean>((resolve) => {
        tell = resolve;
      });
    const b = await start(bob, { knows });
    await has(b, id);
    expect((await ids(b)).requests).toEqual([id]);
    const changed = vi.fn();
    b.subscribe(changed);
    tell(true);
    await vi.waitFor(() => expect(changed).toHaveBeenCalled());
    expect(await ids(b)).toEqual({ list: [id], requests: [] });

    const answers = await start(bob);
    await has(answers, id);
    await answers.send(id, textMessage('Who are you?'));
    expect(await ids(answers)).toEqual({ list: [id], requests: [] });
  });

  it('are a chat when they are in one of the user’s chats, but not through other requests', async () => {
    const b = await start(bob);
    const group = await write(b, [alice], 'Hi Alice');
    const a = await start(alice);
    const more = await write(a, [bob, carol], 'The three of us');
    await has(b, more);
    expect((await ids(b)).list.sort()).toEqual([group, more].sort());

    const stranger = await start(carol);
    const wants = await write(await start(testAccount()), [carol, alice], 'Hi both');
    const alone = await write(a, [carol], 'Hi Carol');
    await has(stranger, wants);
    await has(stranger, alone);
    // Alice is in the stranger's group: that makes neither of them known
    expect((await ids(stranger)).requests).toEqual(expect.arrayContaining([wants, alone]));
  });

  it('are no request from a blocked person, even one the user follows, until unblocked', async () => {
    let people: readonly string[] = [alice.pubkey];
    const read = async () => ({ people, at: 1, isWhole: true });
    const muteList: MuteList = {
      read,
      change: async () => {
        people = [];
        return { success: true, data: await read() };
      },
    };
    const a = await start(alice);
    const b = await start(bob, { muteList });
    await vi.waitFor(() => expect(b.isBlocked(alice.pubkey)).toBe(true));
    const alone = await write(a, [bob], 'Hi');
    const group = await write(a, [bob, carol], 'All of you');
    await vi.waitFor(() => expect(b.messages(group, { blocked: true })).toHaveLength(1));
    await vi.waitFor(() => expect(b.messages(alone, { blocked: true })).toHaveLength(1));
    // The list can show blocked people's chats, to unblock them
    expect(await ids(b)).toEqual({ list: [alone], requests: [] });
    expect((await b.list())[0]?.isBlocked).toBe(true);
    const follows = await start(bob, { muteList, knows: async () => true });
    await vi.waitFor(() => expect(follows.messages(group, { blocked: true })).toHaveLength(1));
    expect((await ids(follows)).list).not.toContain(group);
    await b.block(alice.pubkey, false);
    const now = await ids(b);
    expect([now.list, now.requests.sort()]).toEqual([[], [alone, group].sort()]);
  });

  it('don’t notify, and are one folded, uncounted entry above the chats', async () => {
    const b = await start(bob);
    const notify = vi.fn();
    notifyMessages([b], notify);
    const source = chatMenuSource();
    source.set({ chat: b });
    const id = await write(await start(alice), [bob], 'Hi');
    await vi.waitFor(() => expect(source.entries()).toHaveLength(1));
    const [entry] = source.entries();
    expect(entry).toMatchObject({ id: REQUESTS_ID, label: 'Requests (1)', folded: true });
    expect(entry?.children?.[0]).toMatchObject({ id, quiet: true });
    source.fold?.(REQUESTS_ID, false);
    await vi.waitFor(() => expect(source.entries()[0]?.folded).toBe(false));
    expect(notify).not.toHaveBeenCalled();
    source.stop?.();
  });

  it('notify and count once each after the user unmuted them, for as long as they say', async () => {
    const settings = memorySettings();
    const b = await start(bob, { settings });
    const notify = vi.fn();
    notifyMessages([b], notify);
    const source = chatMenuSource();
    source.set({ chat: b });
    const a = await start(alice);
    const first = await write(a, [bob], 'Hi');
    const entry = () => source.entries()[0];
    await vi.waitFor(() => expect(entry()?.quiet).toBe(true));
    expect(entry()?.actions).toEqual([{ id: 'mute', label: 'Unmute' }]);
    source.act?.(REQUESTS_ID, 'mute');
    await vi.waitFor(() => expect(entry()?.quiet).toBe(false));
    await a.send(first, textMessage('Are you there?'));
    await has(b, first, 2);

    const c = await start(carol);
    const next = await write(c, [bob], 'Let me in');
    await vi.waitFor(() => expect(notify).toHaveBeenCalledTimes(1));
    const [{ conversation, message }] = notify.mock.calls[0] ?? [];
    expect([conversation.id, message.content]).toEqual([next, 'Let me in']);
    await c.send(next, textMessage('Please'));
    await has(b, next, 2);
    const counts = async () =>
      Object.fromEntries((await b.requests()).map((s) => [s.conversation.id, s.unread]));
    expect(await counts()).toEqual({ [first]: 1, [next]: 1 });
    // Opened, not answered yet: more messages don't count again
    await b.markRead(first);
    await a.send(first, textMessage('Hello?'));
    await has(b, first, 3);
    expect(await counts()).toEqual({ [first]: 0, [next]: 1 });
    expect(notify).toHaveBeenCalledTimes(1);

    source.act?.(REQUESTS_ID, `mute ${60 * 60}`);
    await vi.waitFor(() => expect(entry()?.quiet).toBe(true));
    expect((await b.settings(REQUESTS_ID)).mutedUntil).toBeGreaterThan(Date.now() / 1000);
    source.stop?.();
  });
});
