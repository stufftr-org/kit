import { ConcordClient } from '@applesauce/concord/client';
import { createChat, timeline } from '@stufftr/chat';
import type { SignedEvent } from '@stufftr/signer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryStorage } from './storage';
import { type TestAccount, testAccount } from './testAccount';
import { installTestRelay } from './testRelay';
import { concordTransport } from './transport';

const RELAYS = ['wss://relay.example.com'];
const COMMUNITY_LIST = 33302;
const WAIT = { timeout: 15_000, interval: 50 };

/** Another app of the account: the library itself, so what we read isn't what we wrote */
const otherApp = async ({ signer }: TestAccount) => {
  const client = new ConcordClient({
    signer,
    relays: RELAYS,
    storage: memoryStorage(),
    autoUnlock: true,
    watchDirectInvites: false,
  });
  await client.start();
  return client;
};

const openChat = (account: TestAccount, storage = memoryStorage()) =>
  createChat({
    signer: account.signer,
    transports: [concordTransport({ relays: RELAYS, storage: () => storage })],
  });

const stops: Array<() => void> = [];
const stopping = <T>(value: T, stop: (value: T) => void): T => {
  stops.push(() => stop(value));
  return value;
};

/** Resolves once the stream says true */
const isTrue = (stream: {
  subscribe: (next: (value: boolean) => void) => { unsubscribe: () => void };
}): Promise<void> =>
  new Promise((resolve) => {
    const subscription = stream.subscribe((value) => {
      if (!value) return;
      resolve();
      queueMicrotask(() => subscription.unsubscribe());
    });
  });

/** A community of `owner` that `reader` joined in another app */
async function community(owner: TestAccount, reader: TestAccount) {
  const owns = stopping(await otherApp(owner), (c) => c.dispose());
  const made = await owns.createNewCommunity('Bakers', 'Bread', RELAYS);
  await isTrue(made.authoritative$);
  const { url } = await owns.invites.create(made.communityId, { base: 'https://chat.example.com' });
  const reads = stopping(await otherApp(reader), (c) => c.dispose());
  await reads.joinByLink(url);
  const [channel] = made.state$.value.channels;
  const general = made.getChannel(channel?.channel_id ?? '');
  if (!general) throw new Error('No channel');
  return { owns, made, general, id: `concord:${made.communityId}:${general.id}` };
}

describe('concordTransport', () => {
  let relay: SignedEvent[] = [];
  beforeEach(() => {
    relay = installTestRelay();
  });
  afterEach(() => {
    for (const stop of stops.splice(0)) stop();
  });

  it('shows the channels of a community joined in another app, with its members', async () => {
    const [owner, reader] = [testAccount(), testAccount()];
    const { id } = await community(owner, reader);
    const chat = stopping(await openChat(reader), (c) => c.stop());
    await vi.waitFor(() => {
      const channel = chat.conversation(id);
      expect(channel?.title).toBe('general');
      expect(channel?.members).toEqual([owner.pubkey, reader.pubkey].sort());
    }, WAIT);
  }, 40_000);

  it('keeps the memberships on the device, encrypted', async () => {
    const [owner, reader] = [testAccount(), testAccount()];
    const { made, id } = await community(owner, reader);
    const values = new Map<string, string>();
    const inner = memoryStorage();
    const storage = {
      ...inner,
      setItem: async (key: string, value: string) => {
        values.set(key, value);
        await inner.setItem(key, value);
      },
    };
    const chat = await openChat(reader, storage);
    await vi.waitFor(() => expect(chat.conversation(id)).toBeDefined(), WAIT);
    await vi.waitFor(() => expect(values.size).toBeGreaterThan(1), WAIT);
    chat.stop();
    const kept = [...values.values()].join();
    expect(kept).not.toContain(made.material.community_root);
    expect(kept).not.toContain('Bakers');
    // Only the device knows now what the user joined
    const others = relay.filter((event) => event.kind !== COMMUNITY_LIST);
    relay.splice(0, relay.length, ...others);
    const again = stopping(await openChat(reader, storage), (c) => c.stop());
    await vi.waitFor(() => expect(again.conversation(id)?.title).toBe('general'), WAIT);
  }, 40_000);

  it('reads messages, edits, reactions and deletions', async () => {
    const [owner, reader] = [testAccount(), testAccount()];
    const { general, id } = await community(owner, reader);
    const first = await general.sendMessage({ text: 'Rye or whaet?' });
    const second = await general.sendMessage({ text: 'Never mind' });
    await general.editMessage(first, 'Rye or wheat?');
    await general.react(first, '🍞');
    const chat = stopping(await openChat(reader), (c) => c.stop());
    const shown = () => timeline(chat.messages(id), reader.pubkey);
    await vi.waitFor(() => {
      const [entry] = shown();
      expect(entry).toMatchObject({ text: 'Rye or wheat?', edited: true });
      expect(entry?.reactions).toEqual([{ emoji: '🍞', pubkeys: [owner.pubkey] }]);
      expect(entry?.message).toMatchObject({ id: first, pubkey: owner.pubkey });
    }, WAIT);
    await general.deleteMessage(second);
    await vi.waitFor(() => expect(shown()[1]).toMatchObject({ deleted: true, text: '' }), WAIT);
  }, 40_000);

  it('leaves the whole community', async () => {
    const [owner, reader] = [testAccount(), testAccount()];
    const { made, id } = await community(owner, reader);
    const chat = stopping(await openChat(reader), (c) => c.stop());
    await vi.waitFor(() => expect(chat.conversation(id)).toBeDefined(), WAIT);
    expect((await chat.leave(id)).success).toBe(true);
    await vi.waitFor(() => expect([...made.state$.value.members]).toEqual([owner.pubkey]), WAIT);
    expect(chat.conversation(id)).toBeUndefined();
  }, 40_000);
});
