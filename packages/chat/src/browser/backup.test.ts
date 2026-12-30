import { memorySettings } from '@stufftr/local';
import { describe, expect, it } from 'vitest';
import { createChat } from '../chat';
import { memoryChatStore } from '../store';
import { testAccount } from '../testing';
import type { ChatMessage, ChatTransport, Conversation, TransportContext } from '../types';
import { loadChats, savedChats } from './backup';

const me = testAccount();
const bob = testAccount().pubkey;

const transport = (id: string, over: Partial<ChatTransport> = {}) => {
  let context: TransportContext | undefined;
  const made: ChatTransport = {
    id,
    level: 'basic',
    capabilities: { create: [], invite: false, files: false, reactions: true },
    textKind: 9,
    tagsFor: () => [],
    connect: async (given) => {
      context = given;
      return {
        create: async () => ({ success: false, error: new Error('no') }),
        open: async () => ({ success: false, error: new Error('no') }),
        send: async (_c, rumor) => ({ success: true, data: rumor }),
        files: {} as never,
        stop: () => {},
      };
    },
    ...over,
  };
  return { made, context: () => context as TransportContext };
};

const conversation = (id: string, over: Partial<Conversation> = {}): Conversation => ({
  id: `${id}:1`,
  transport: id,
  target: '1',
  members: [me.pubkey, bob],
  ...over,
});
const message = (chat: string, id: string, over: Partial<ChatMessage> = {}): ChatMessage => ({
  id,
  conversation: `${chat}:1`,
  pubkey: bob,
  kind: 9,
  created_at: 100,
  tags: [],
  content: id,
  ...over,
});

async function open(kept: { conversations?: Conversation[]; messages?: ChatMessage[] } = {}) {
  const store = memoryChatStore();
  for (const c of kept.conversations ?? []) await store.putConversation(c);
  for (const m of kept.messages ?? []) await store.putMessage(m);
  const once = transport('once', { readOnce: true, level: 'high' });
  const dm = transport('dm');
  const chat = await createChat({
    signer: me.signer,
    transports: [dm.made, once.made, transport('open', { level: 'public' }).made],
    store,
    settings: memorySettings(),
  });
  return { chat, store, once, dm };
}

/** What the file holds, as it comes out of it */
const file = async (chat: Awaited<ReturnType<typeof open>>['chat']) =>
  JSON.parse(JSON.stringify(await savedChats(chat))) as Awaited<ReturnType<typeof savedChats>>;

describe('chats in a backup file (#852)', () => {
  it('has every chat, without messages that disappear', async () => {
    const { chat } = await open({
      conversations: [
        conversation('dm'),
        conversation('open'),
        { ...conversation('once'), community: { id: 'c' } },
      ],
      messages: [
        message('dm', 'stays'),
        message('dm', 'goes', { tags: [['expiration', '99999999999']] }),
        message('dm', 'going out', { state: 'sending', pubkey: me.pubkey }),
        message('open', 'public'),
      ],
    });
    await chat.configure('dm:1', { muted: true, draft: 'not yet' });
    const saved = await file(chat);
    expect(saved.conversations.map((c) => c.id).sort()).toEqual(['dm:1', 'once:1', 'open:1']);
    expect(saved.messages.map((m) => [m.id, m.state])).toEqual([
      ['stays', undefined],
      ['going out', 'failed'],
      ['public', undefined],
    ]);
    expect(saved.settings['dm:1']).toEqual({ muted: true });
    chat.stop();
  });

  it('comes back without doubles; what is here wins, and deleted messages stay deleted', async () => {
    const before = await open({
      conversations: [conversation('dm')],
      messages: [message('dm', 'a'), message('dm', 'b')],
    });
    await before.chat.configure('dm:1', {
      muted: true,
      title: 'Old',
      readAt: 100,
      hiddenMessages: ['b'],
      threads: { t: { muted: true } },
    });
    await before.chat.setNickname(bob, 'Bobby');
    const saved = await file(before.chat);

    const { chat, store } = await open({
      conversations: [conversation('dm')],
      messages: [message('dm', 'a')],
    });
    await chat.configure('dm:1', {
      title: 'New',
      hiddenMessages: ['x'],
      threads: { u: { muted: true } },
    });
    expect(await loadChats(chat, saved)).toBe(1);
    expect(await loadChats(chat, saved)).toBe(0);
    expect(chat.messages('dm:1').map((m) => m.id)).toEqual(['a', 'b']);
    expect(await store.messages()).toHaveLength(2);
    expect(await chat.settings('dm:1')).toMatchObject({
      title: 'New',
      muted: true,
      readAt: 100,
      threads: { t: { muted: true }, u: { muted: true } },
    });
    expect([...((await chat.settings('dm:1')).hiddenMessages ?? [])].sort()).toEqual(['b', 'x']);
    expect(chat.nicknames()).toEqual({ [bob]: 'Bobby' });
    before.chat.stop();
    chat.stop();
  });

  it('a group whose keys are gone can be read, and is open again once it is joined', async () => {
    const before = await open({
      conversations: [conversation('once', { title: 'Club' })],
      messages: [message('once', 'a')],
    });
    const saved = await file(before.chat);
    const { chat, once } = await open();
    expect(await loadChats(chat, saved)).toBe(1);
    expect((await chat.list())[0]).toMatchObject({
      conversation: { title: 'Club', closed: 'removed' },
      lastText: 'a',
    });
    expect((await chat.send('once:1', { content: 'hi' })).success).toBe(false);
    once.context().onConversation({ ...conversation('once'), closed: undefined });
    expect(chat.conversation('once:1')?.closed).toBeUndefined();
    expect((await chat.send('once:1', { content: 'hi' })).success).toBe(true);
    before.chat.stop();
    chat.stop();
  });

  it('a community can be read until it is joined; a public chat goes on', async () => {
    const community = { id: 'c' };
    const before = await open({
      conversations: [{ ...conversation('dm'), community }, conversation('open')],
      messages: [message('dm', 'a'), message('open', 'b')],
    });
    const saved = await file(before.chat);
    const { chat, dm } = await open();
    expect(await loadChats(chat, saved)).toBe(2);
    expect(chat.conversation('open:1')?.closed).toBeUndefined();
    expect(chat.conversation('dm:1')?.closed).toBe('noAccess');
    expect(chat.messages('dm:1').map((m) => m.id)).toEqual(['a']);
    dm.context().onConversation({ ...conversation('dm'), community, closed: undefined });
    expect(chat.conversation('dm:1')?.closed).toBeUndefined();
    // One that is open here stays open
    await loadChats(chat, saved);
    expect(chat.conversation('dm:1')?.closed).toBeUndefined();
    before.chat.stop();
    chat.stop();
  });

  it('refuses something else', async () => {
    const { chat } = await open();
    await expect(loadChats(chat, { messages: 1 })).rejects.toThrow('can’t be read');
    chat.stop();
  });
});
