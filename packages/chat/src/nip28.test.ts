import type { FetchFilter, SignedEvent } from '@stufftr/signer';
import { describe, expect, it, vi } from 'vitest';
import { createChat } from './chat';
import { deletion, reaction, textMessage } from './messages';
import { memoryRelays, testAccount } from './testing';
import { timeline } from './timeline';
import { nip28Transport } from './transports/nip28';

const relays = vi.hoisted(() => ({ current: undefined as unknown }));
const now = () => relays.current as ReturnType<typeof memoryRelays>;
vi.mock('./relays', () => ({
  followRelays: (...args: Parameters<ReturnType<typeof memoryRelays>['followRelays']>) =>
    now().followRelays(...args),
  sendTo: (event: SignedEvent) => now().sendTo(event),
  inboxRelays: () => now().inboxRelays(),
  announceInbox: async () => {},
  accountLogin: () => undefined,
}));
vi.mock('@stufftr/signer', async (original) => {
  const signer = await original<typeof import('@stufftr/signer')>();
  return {
    ...signer,
    fetchEvents: async (filters: FetchFilter[]) =>
      now().events.filter((e) => filters.some((f) => signer.matchesFilter(e, f))),
  };
});

describe('NIP-28 channels', () => {
  it('show reactions and deletions, which name the message and not the channel, to everyone', async () => {
    relays.current = memoryRelays();
    const [a, b] = await Promise.all(
      [testAccount(), testAccount()].map(({ signer }) =>
        createChat({ signer, transports: [nip28Transport()] })
      )
    );
    if (!a || !b) throw new Error('no chats');
    const made = await a.create('nip28', { title: 'Bread' });
    if (!made.success) throw made.error;
    const { id, target } = made.data;
    expect((await b.open('nip28', target)).success).toBe(true);
    a.watch(id);
    b.watch(id);

    await a.send(id, textMessage('Rye or wheat?'));
    await vi.waitFor(() => expect(b.messages(id)).toHaveLength(1));
    const [message] = b.messages(id);
    if (!message) throw new Error('no message');
    const reacted = await b.send(id, reaction(message, '🍞'));
    if (!reacted.success) throw reacted.error;
    const shown = () => timeline(a.messages(id))[0]?.reactions.map((r) => r.emoji);
    await vi.waitFor(() => expect(shown()).toEqual(['🍞']), 3000);

    // Taken back: the deletion names the reaction only
    await b.send(id, deletion(reacted.data));
    await vi.waitFor(() => expect(shown()).toEqual([]), 3000);
    // A deletion that named the channel would delete it, coming from its creator
    const about = now().events.filter((e) => e.kind === 5 || e.kind === 7);
    expect(about.flatMap((e) => e.tags).some((t) => t[1] === target)).toBe(false);
  });
});
