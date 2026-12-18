import { memorySettings, type SettingsStore } from '@stufftr/local';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createChat } from './chat';
import { textMessage } from './messages';
import { notifyMessages } from './notifications';
import {
  advanceReadMark,
  countUnread,
  createReadSync,
  isMessageRead,
  isReadMarkKey,
  maxReadMark,
  readMark,
  readMarkKey,
} from './readMark';
import { now } from './rumor';
import { chatSettings, chatSyncPart, updateChatSettings } from './settings';
import { testAccount } from './testing';
import { MS_TAG, timeline } from './timeline';
import type { ChatMessage, ChatTransport, Conversation, TransportContext } from './types';

const makeMessage = (
  conversation: string,
  pubkey: string,
  id: string,
  created_at: number,
  content = 'hi',
  ms?: number
): ChatMessage => ({
  id,
  pubkey,
  kind: 14,
  created_at,
  tags: ms !== undefined ? [[MS_TAG, String(ms)]] : [],
  content,
  conversation,
});

/** Minimal in-memory transport for driving incoming/outgoing messages across two devices */
function fakeTransport() {
  const contexts: TransportContext[] = [];
  const transport: ChatTransport = {
    id: 'marmot',
    level: 'high',
    textKind: 14,
    capabilities: { groups: true, invite: false, leave: false },
    tagsFor: () => [],
    connect: async (ctx) => {
      contexts.push(ctx);
      return {
        create: async () => ({ success: false, error: new Error('unused') }),
        open: async () => ({ success: false, error: new Error('unused') }),
        send: async (_conv, rumor) => {
          // Deliver to all connected devices of the same account (like Marmot/NIP-17 self-sync)
          for (const ctx of contexts) {
            ctx.onMessage({ ...rumor, conversation: _conv.id });
          }
          return { success: true, data: undefined };
        },
        files: {
          prepare: async () => ({ success: false, error: new Error('unused') }),
          attachments: () => [],
          open: async () => ({ success: false, error: new Error('unused') }),
        },
        stop: () => {},
      };
    },
  };
  const deliverConversation = (conv: Conversation) => {
    for (const ctx of contexts) ctx.onConversation(conv);
  };
  const deliverMessage = (msg: ChatMessage, targetIndex?: number) => {
    if (targetIndex !== undefined) contexts[targetIndex]?.onMessage(msg);
    else for (const ctx of contexts) ctx.onMessage(msg);
  };
  return { transport, deliverConversation, deliverMessage };
}

describe('private readUpTo mark and cross-device unread sync (#629)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('stores readUpTo under its own chatSyncPart key, separate from drafts and settings', async () => {
    const store = memorySettings();
    const pubkey = 'a'.repeat(64);
    const key = readMarkKey(pubkey, 'marmot:g1');
    expect(isReadMarkKey(key)).toBe(true);
    expect(isReadMarkKey(`chat:${pubkey}:marmot:g1`)).toBe(false);
    expect(chatSyncPart().settings?.(key)).toBe(true);

    await updateChatSettings(store, pubkey, 'marmot:g1', { draft: 'hello', muted: true });
    await advanceReadMark(store, pubkey, 'marmot:g1', { at: 1000, id: 'm1' });

    // Updating a draft later does not touch readUpTo
    await updateChatSettings(store, pubkey, 'marmot:g1', { draft: 'hello world' });
    expect(await readMark(store, pubkey, 'marmot:g1')).toEqual({ at: 1000, id: 'm1' });
    expect(await chatSettings(store, pubkey, 'marmot:g1')).toMatchObject({
      draft: 'hello world',
      muted: true,
    });
  });

  it('only moves forward (max wins) and skips redundant writes', async () => {
    const base = memorySettings();
    const setSpy = vi.fn(base.set);
    const store: SettingsStore = { ...base, set: setSpy };
    const pubkey = 'a'.repeat(64);

    const first = await advanceReadMark(store, pubkey, 'c1', { at: 100, id: 'm1' });
    expect(first).toEqual({ mark: { at: 100, id: 'm1' }, changed: true });
    expect(setSpy).toHaveBeenCalledTimes(1);

    // Same or older mark does not write
    const same = await advanceReadMark(store, pubkey, 'c1', { at: 100, id: 'm1' });
    expect(same.changed).toBe(false);
    const older = await advanceReadMark(store, pubkey, 'c1', { at: 90, id: 'm0' });
    expect(older).toEqual({ mark: { at: 100, id: 'm1' }, changed: false });
    expect(setSpy).toHaveBeenCalledTimes(1);

    // Newer mark advances and writes
    const newer = await advanceReadMark(store, pubkey, 'c1', { at: 105, id: 'm2' });
    expect(newer).toEqual({ mark: { at: 105, id: 'm2' }, changed: true });
    expect(setSpy).toHaveBeenCalledTimes(2);

    expect(maxReadMark({ at: 100, id: 'a' }, { at: 100, id: 'b' })).toEqual({ at: 100, id: 'b' });
  });

  it('resolves same-second messages by timeline order and keeps legacy readAt working', () => {
    const self = 'a'.repeat(64);
    const peer = 'b'.repeat(64);
    const m1 = makeMessage('c1', peer, 'zzz', 100, 'first', 100);
    const m2 = makeMessage('c1', peer, 'aaa', 100, 'second', 200);
    const entries = timeline([m1, m2], self);

    // Marked up to m1: m2 arrived later in the same second, so m2 is still unread
    expect(countUnread(entries, self, { at: 100, id: 'zzz' })).toBe(1);
    expect(isMessageRead(m1, { at: 100, id: 'zzz' }, entries, self)).toBe(true);
    expect(isMessageRead(m2, { at: 100, id: 'zzz' }, entries, self)).toBe(false);

    // Marked up to m2: both read
    expect(countUnread(entries, self, { at: 100, id: 'aaa' })).toBe(0);

    // Legacy timestamp-only readAt (no id) covers the whole second
    expect(countUnread(entries, self, { at: 100 })).toBe(0);
    expect(countUnread(entries, self, { at: 99 })).toBe(2);
  });

  it('syncs read state across two devices of the same account and heals LWW regressions', async () => {
    const account = testAccount();
    const peer = testAccount();
    const sharedSettings = memorySettings();
    const { transport, deliverConversation, deliverMessage } = fakeTransport();

    const phone = await createChat({
      signer: account.signer,
      transports: [transport],
      settings: sharedSettings,
    });
    const desktop = await createChat({
      signer: account.signer,
      transports: [transport],
      settings: sharedSettings,
    });

    const conv: Conversation = {
      id: 'marmot:g1',
      transport: 'marmot',
      target: 'g1',
      members: [account.pubkey, peer.pubkey],
    };
    deliverConversation(conv);
    const t = now() - 10;
    deliverMessage(makeMessage(conv.id, peer.pubkey, 'm1', t, 'hey'));
    deliverMessage(makeMessage(conv.id, peer.pubkey, 'm2', t + 1, 'still there?'));

    expect((await phone.list())[0]?.unread).toBe(2);
    expect((await desktop.list())[0]?.unread).toBe(2);

    // Phone reads the chat: desktop sees 0 unread via synced SettingsStore
    await phone.markRead(conv.id);
    expect(await phone.readUpTo(conv.id)).toEqual({ at: t + 1, id: 'm2' });
    expect((await desktop.list())[0]?.unread).toBe(0);

    // Simulate an older LWW write arriving in storage: phone heals it forward
    await sharedSettings.set(readMarkKey(account.pubkey, conv.id), { at: t, id: 'm1' });
    await vi.waitFor(async () => {
      expect(await readMark(sharedSettings, account.pubkey, conv.id)).toEqual({
        at: t + 1,
        id: 'm2',
      });
    });

    phone.stop();
    desktop.stop();
  });

  it('counts own messages as read when sent from one device (with or without sync)', async () => {
    const account = testAccount();
    const peer = testAccount();
    const { transport, deliverConversation, deliverMessage } = fakeTransport();

    // Separate local-only settings stores (sync is off)
    const phone = await createChat({
      signer: account.signer,
      transports: [transport],
      settings: memorySettings(),
    });
    const desktop = await createChat({
      signer: account.signer,
      transports: [transport],
      settings: memorySettings(),
    });

    const conv: Conversation = {
      id: 'marmot:g2',
      transport: 'marmot',
      target: 'g2',
      members: [account.pubkey, peer.pubkey],
    };
    deliverConversation(conv);
    const t = now() - 10;
    deliverMessage(makeMessage(conv.id, peer.pubkey, 'm1', t, 'ping'));
    expect((await desktop.list())[0]?.unread).toBe(1);

    // User replies from phone: phone advances its readUpTo AND desktop receives the own reply
    const sent = await phone.send(conv.id, textMessage('pong'));
    expect(sent.success).toBe(true);
    expect((await phone.list())[0]?.unread).toBe(0);
    expect((await phone.readUpTo(conv.id))?.id).toBe(sent.success ? sent.data.id : '');
    // Even without synced settings, desktop sees 0 unread because own reply is after m1
    expect((await desktop.list())[0]?.unread).toBe(0);

    // A later message from peer after the own reply IS unread on desktop
    deliverMessage(makeMessage(conv.id, peer.pubkey, 'm3', now() + 1, 'thanks!'));
    expect((await desktop.list())[0]?.unread).toBe(1);

    phone.stop();
    desktop.stop();
  });

  it('skips notifications for messages another device already marked read', async () => {
    const account = testAccount();
    const peer = testAccount();
    const sharedSettings = memorySettings();
    const { transport, deliverConversation, deliverMessage } = fakeTransport();

    const phone = await createChat({
      signer: account.signer,
      transports: [transport],
      settings: sharedSettings,
    });
    const desktop = await createChat({
      signer: account.signer,
      transports: [transport],
      settings: sharedSettings,
    });

    const conv: Conversation = {
      id: 'marmot:g3',
      transport: 'marmot',
      target: 'g3',
      members: [account.pubkey, peer.pubkey],
    };
    deliverConversation(conv);

    const notified: string[] = [];
    const stop = notifyMessages([desktop], (n) => notified.push(n.message.id));

    const t = now() - 5;
    // Phone receives m1 and marks it read before desktop receives it
    deliverMessage(makeMessage(conv.id, peer.pubkey, 'm1', t, 'already seen'), 0);
    await phone.markRead(conv.id);

    // Now desktop receives m1 (sync already caught up): no notification
    deliverMessage(makeMessage(conv.id, peer.pubkey, 'm1', t, 'already seen'), 1);
    // And desktop receives a newer m2 after readUpTo: DOES notify
    deliverMessage(makeMessage(conv.id, peer.pubkey, 'm2', t + 1, 'brand new'), 1);

    await vi.waitFor(() => expect(notified).toEqual(['m2']));

    stop();
    phone.stop();
    desktop.stop();
  });

  it('debounces markRead writes while a chat stays open and flushes on leave', () => {
    vi.useFakeTimers();
    const markRead = vi.fn(async () => {});
    const target = { markRead };
    const sync = createReadSync(1000);

    // Burst of 5 incoming messages -> only one write after the pause
    for (let i = 0; i < 5; i++) sync.schedule(target, 'c1');
    expect(markRead).not.toHaveBeenCalled();
    vi.advanceTimersByTime(999);
    expect(markRead).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(markRead).toHaveBeenCalledTimes(1);
    expect(markRead).toHaveBeenLastCalledWith('c1');

    // Switching chats flushes the previous chat immediately
    sync.schedule(target, 'c1');
    sync.schedule(target, 'c2');
    expect(markRead).toHaveBeenCalledTimes(2);
    expect(markRead).toHaveBeenLastCalledWith('c1');

    // Leaving flushes c2 immediately and cancels its timer
    sync.flush();
    expect(markRead).toHaveBeenCalledTimes(3);
    expect(markRead).toHaveBeenLastCalledWith('c2');
    vi.advanceTimersByTime(2000);
    expect(markRead).toHaveBeenCalledTimes(3);
  });
});
