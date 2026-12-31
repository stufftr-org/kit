import type { SignedEvent } from '@stufftr/signer';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createChat } from './chat';
import { giftWrap, unwrapGift } from './giftWrap';
import { reaction, textMessage } from './messages';
import { makeRumor } from './rumor';
import { memoryChatStore } from './store';
import { memoryRelays, testAccount } from './testing';
import { timeline } from './timeline';
import { nip17Transport } from './transports/nip17';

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

const alice = testAccount();
const bob = testAccount();
const carol = testAccount();
const start = (account: typeof alice) =>
  createChat({ signer: account.signer, transports: [nip17Transport()], knows: async () => true });

describe('NIP-17 chats', () => {
  beforeEach(() => {
    relays.current = memoryRelays();
  });

  it('carry messages, replies and reactions between two people, readable by them only', async () => {
    const [a, b, c] = await Promise.all([start(alice), start(bob), start(carol)]);
    const made = await a.create('nip17', { members: [bob.pubkey] });
    if (!made.success) throw made.error;
    const sent = await a.send(made.data.id, textMessage('Hi Bob'));
    expect(sent.success).toBe(true);
    await vi.waitFor(async () => expect(await b.list()).toHaveLength(1));
    const [row] = await b.list();
    expect(row).toMatchObject({ lastText: 'Hi Bob', unread: 1, level: 'basic' });
    const id = row?.conversation.id ?? '';
    expect(id).toBe(made.data.id); // the same conversation on both sides
    const [message] = b.messages(id);
    if (!message) throw new Error('no message');
    await b.send(id, reaction(message, '🍕'));
    await vi.waitFor(() =>
      expect(timeline(a.messages(id))[0]?.reactions).toMatchObject([
        { emoji: '🍕', pubkeys: [bob.pubkey] },
      ])
    );
    await b.markRead(id);
    expect((await b.list())[0]?.unread).toBe(0);
    expect(await c.list()).toEqual([]);
    const { events } = relays.current as ReturnType<typeof memoryRelays>;
    expect(JSON.stringify(events)).not.toContain('Hi Bob');
    expect(events.every((e) => e.pubkey !== alice.pubkey)).toBe(true); // relays don't see authors
  });

  it('the sender reads their messages on another device; known wraps are not decrypted again', async () => {
    const a = await start(alice);
    const made = await a.create('nip17', { members: [bob.pubkey] });
    if (!made.success) throw made.error;
    await a.send(made.data.id, textMessage('one'));
    const store = memoryChatStore();
    const decrypt = vi.fn(alice.signer.nip44.decrypt);
    const signer = { ...alice.signer, nip44: { ...alice.signer.nip44, decrypt } };
    const open = () => createChat({ signer, store, transports: [nip17Transport()] });
    const phone = await open();
    await vi.waitFor(() => expect(phone.messages(made.data.id)).toHaveLength(1));
    expect(decrypt).toHaveBeenCalledTimes(2);
    const again = await open();
    expect(again.messages(made.data.id)).toHaveLength(1);
    expect(decrypt).toHaveBeenCalledTimes(2);
  });

  it('wait locked when the signer refuses, with one question, until the user unlocks', async () => {
    const b = await start(bob);
    const made = await b.create('nip17', { members: [alice.pubkey] });
    if (!made.success) throw made.error;
    for (const text of ['1', '2', '3']) await b.send(made.data.id, textMessage(text));
    let allowed = false;
    const decrypt = vi.fn((pubkey: string, text: string) =>
      allowed ? alice.signer.nip44.decrypt(pubkey, text) : Promise.reject(new Error('rejected'))
    );
    const signer = { ...alice.signer, nip44: { ...alice.signer.nip44, decrypt } };
    const a = await createChat({ signer, transports: [nip17Transport()] });
    await vi.waitFor(() => expect(a.locked()).toBe(3));
    expect(decrypt).toHaveBeenCalledTimes(1);
    allowed = true;
    await a.unlock();
    expect(a.locked()).toBe(0);
    expect(a.messages(made.data.id)).toHaveLength(3);
  });

  it('skip expired wraps without decrypting them', async () => {
    const past = Math.floor(Date.now() / 1000) - 60;
    const rumor = makeRumor(
      { kind: 14, created_at: past - 60, tags: [['p', alice.pubkey]], content: 'old' },
      bob.pubkey
    );
    const wrap = await giftWrap(rumor, alice.pubkey, bob.signer, [['expiration', String(past)]]);
    await (relays.current as ReturnType<typeof memoryRelays>).sendTo(wrap);
    const decrypt = vi.fn(alice.signer.nip44.decrypt);
    const signer = { ...alice.signer, nip44: { ...alice.signer.nip44, decrypt } };
    const a = await createChat({ signer, transports: [nip17Transport()] });
    await new Promise((done) => setTimeout(done, 50));
    expect(decrypt).not.toHaveBeenCalled();
    expect(await a.list()).toEqual([]);
  });

  it('refuse a message sealed by someone else than its author', async () => {
    const forged = makeRumor(
      { kind: 14, created_at: 1, tags: [['p', bob.pubkey]], content: 'I owe you' },
      alice.pubkey
    );
    const wrap = await giftWrap(forged, bob.pubkey, carol.signer);
    const read = await unwrapGift(wrap, bob.signer);
    expect(read.success).toBe(false);
  });
});
