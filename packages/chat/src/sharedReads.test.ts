import { type StoreChoice, withPlace } from '@stufftr/core/helpers/stores';
import { memorySettings } from '@stufftr/local';
import { memoryRows } from '@stufftr/local/private';
import type { SignedEvent } from '@stufftr/signer';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type Chat, createChat } from './chat';
import { textMessage } from './messages';
import { markOf, markToSend, type SharedReads, sharedReads } from './sharedReads';
import { memoryRelays, testAccount } from './testing';
import { nip17Transport } from './transports/nip17';
import type { ChatMessage } from './types';

const relays = vi.hoisted(() => ({ current: undefined as unknown }));
vi.mock('./relays', () => {
  const now = () => relays.current as ReturnType<typeof memoryRelays>;
  return {
    INBOX_RELAYS_KIND: 10050,
    followRelays: (...args: Parameters<ReturnType<typeof memoryRelays>['followRelays']>) =>
      now().followRelays(...args),
    sendTo: (event: SignedEvent) => now().sendTo(event),
    inboxRelays: () => now().inboxRelays(),
    announceInbox: async () => {},
    accountLogin: () => undefined,
  };
});

const message = (pubkey: string, created_at: number): ChatMessage => ({
  id: `${pubkey}${created_at}`,
  pubkey,
  created_at,
  kind: 14,
  content: 'Hi',
  tags: [],
  conversation: 'c',
});

describe('the mark a member sends (#626)', () => {
  const messages = [message('ann', 10), message('ann', 20), message('ann', 30)];

  it('is the newest message of the others they read, once', () => {
    expect(markToSend(messages, 'me', { readAt: 25 })).toBe(20);
    expect(markToSend(messages, 'me', { readAt: 25, sent: 20 })).toBeUndefined();
    expect(markToSend(messages, 'me', {})).toBeUndefined();
  });

  it('isn’t needed when they answered', () => {
    expect(markToSend([...messages, message('me', 31)], 'me', { readAt: 40 })).toBeUndefined();
    expect(markToSend([...messages, message('me', 15)], 'me', { readAt: 40 })).toBe(30);
  });

  it('counts only with its author’s word for the key', () => {
    const entry = { name: 'read', pubkey: 'a'.repeat(64), value: { conversation: 'c', readAt: 5 } };
    expect(markOf(entry, 'c')).toBeUndefined();
  });
});

describe('read marks shared in a chat', () => {
  beforeEach(() => {
    relays.current = memoryRelays();
  });

  it('show to who looks, of who shares them, until they take it back', async () => {
    const [ann, ben] = [testAccount(), testAccount()];
    const start = (account: typeof ann) =>
      createChat({
        signer: account.signer,
        transports: [nip17Transport()],
        knows: async () => true,
      });
    const [a, b] = await Promise.all([start(ann), start(ben)]);
    const open = memoryRows(new Map());
    const places = { ann: { write: false, read: false }, ben: { write: false, read: false } };
    const share = (chat: Chat, who: keyof typeof places): SharedReads =>
      sharedReads(chat, {
        open: async (keys) => open(keys),
        settings: memorySettings(),
        places: (): StoreChoice => ({
          write: withPlace(['private'], 'community', places[who].write),
          read: withPlace(['private'], 'community', places[who].read),
        }),
        onChange: () => {},
        pauseMs: 0,
      });
    const [ra, rb] = [share(a, 'ann'), share(b, 'ben')];
    const made = await a.create('nip17', { members: [ben.pubkey] });
    if (!made.success) throw made.error;
    const { id } = made.data;
    const sent = await a.send(id, textMessage('Hello'));
    if (!sent.success) throw sent.error;
    await vi.waitFor(() => expect(b.messages(id)).toHaveLength(1));
    await b.markRead(id);

    // Nobody chose anything: nothing is sent, not even keys
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(a.messages(id)).toHaveLength(1);
    expect(ra.readers(sent.data)).toEqual([]);

    places.ann.read = true;
    ra.update();
    places.ben.write = true;
    rb.update();
    await vi.waitFor(() => {
      ra.update();
      expect(ra.readers(sent.data)).toEqual([ben.pubkey]);
    }, 5000);

    places.ben.write = false;
    rb.update();
    await vi.waitFor(() => {
      ra.update();
      expect(ra.readers(sent.data)).toEqual([]);
    }, 5000);
    for (const reads of [ra, rb]) reads.stop();
    for (const chat of [a, b]) chat.stop();
  });
});
