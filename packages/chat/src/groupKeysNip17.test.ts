import { currentSecret } from '@stufftr/local/private';
import type { SignedEvent } from '@stufftr/signer';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createChat } from './chat';
import { groupKeys, movedFrom } from './groupKeys';
import { memoryRelays, testAccount } from './testing';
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

const alena = testAccount();
const sebastian = testAccount();
const carol = testAccount();
const start = (account: typeof alena) =>
  createChat({ signer: account.signer, transports: [nip17Transport()] });
/** Waits until the chat has the conversation's messages (it reads them as it lists) */
const arrived = (chat: Awaited<ReturnType<typeof start>>, id: string, count = 1) =>
  vi.waitFor(async () => {
    await chat.list();
    expect(chat.messages(id).length).toBeGreaterThanOrEqual(count);
  });
const data = <T>(result: { success: true; data: T } | { success: false; error: Error }): T => {
  if (!result.success) throw result.error;
  return result.data;
};

describe('group spaces of NIP-17 groups (#720)', () => {
  beforeEach(() => {
    relays.current = memoryRelays();
  });

  it('any member makes a random secret; the others read it', async () => {
    const [a, s] = await Promise.all([start(alena), start(sebastian)]);
    const group = data(await a.create('nip17', { members: [sebastian.pubkey, carol.pubkey] }));
    const mine = groupKeys(a, group.id);
    expect(mine.canRotate()).toBe(true);
    const made = data(await mine.rotate());
    await arrived(s, group.id);
    const theirs = groupKeys(s, group.id);
    await vi.waitFor(() => expect(theirs.ring().map((k) => k.secret)).toEqual([made.secret]));
    expect(theirs.canRotate()).toBe(true);
    expect(theirs.spaceId()).toBe(group.id);
    mine.stop();
    theirs.stop();
  });

  it('removing someone moves the space to the new conversation, with its id and older keys', async () => {
    const [a, s] = await Promise.all([start(alena), start(sebastian)]);
    const group = data(await a.create('nip17', { members: [sebastian.pubkey, carol.pubkey] }));
    const old = groupKeys(a, group.id);
    const first = data(await old.rotate());
    // Carol removed: a group of the others is a new conversation
    const smaller = data(await a.create('nip17', { members: [sebastian.pubkey] }));
    const next = data(await old.moveTo(smaller.id));
    expect(next.generation).toBe(first.generation + 1);
    await arrived(s, smaller.id);
    const theirs = groupKeys(s, smaller.id);
    await vi.waitFor(() =>
      expect(theirs.ring().map((k) => k.generation)).toEqual([next.generation, first.generation])
    );
    expect(theirs.spaceId()).toBe(group.id);
    const current = currentSecret(theirs.ring());
    expect(current.success && current.data.secret).toBe(next.secret);
    // Sebastian was in the old group too and sees the move; naming the group proves nothing
    await arrived(s, group.id);
    expect(movedFrom(s, group.id, theirs.ring())).toBe(true);
    expect(movedFrom(s, group.id, [{ ...next, secret: 'f'.repeat(64) }])).toBe(false);
    expect(movedFrom(s, 'nip17:unknown', theirs.ring())).toBe(false);
    old.stop();
    theirs.stop();
  });

  it('two members changing the key at once end with the same one', async () => {
    const [a, s] = await Promise.all([start(alena), start(sebastian)]);
    const group = data(await a.create('nip17', { members: [sebastian.pubkey] }));
    const mine = groupKeys(a, group.id);
    data(await mine.rotate());
    await arrived(s, group.id);
    const theirs = groupKeys(s, group.id);
    await vi.waitFor(() => expect(theirs.ring()).toHaveLength(1));
    await Promise.all([mine.rotate(), theirs.rotate()]);
    await vi.waitFor(async () => {
      await a.list();
      await s.list();
      expect(mine.ring()).toHaveLength(3);
      expect(theirs.ring()).toHaveLength(3);
    });
    const ours = currentSecret(mine.ring());
    const other = currentSecret(theirs.ring());
    expect(ours.success && other.success && ours.data.id === other.data.id).toBe(true);
    mine.stop();
    theirs.stop();
  });

  // One-to-one works like a group without admins (#691)
  it('in a one-to-one chat, either of the two makes the first key', async () => {
    const [a, s] = await Promise.all([start(alena), start(sebastian)]);
    const dm = data(await a.create('nip17', { members: [sebastian.pubkey] }));
    expect(dm.members).toHaveLength(2);
    // Sebastian, who didn't start the chat, makes it once he has it
    data(await a.send(dm.id, { content: 'Hi' }));
    await arrived(s, dm.id);
    const theirs = groupKeys(s, dm.id);
    expect(theirs.canRotate()).toBe(true);
    const made = data(await theirs.rotate());
    const mine = groupKeys(a, dm.id);
    await vi.waitFor(async () => {
      await a.list();
      expect(mine.ring().map((k) => k.secret)).toEqual([made.secret]);
    });
    mine.stop();
    theirs.stop();
  });

  it('in a one-to-one chat, both making the first key at once end with the same one', async () => {
    const [a, s] = await Promise.all([start(alena), start(sebastian)]);
    const dm = data(await a.create('nip17', { members: [sebastian.pubkey] }));
    data(await a.send(dm.id, { content: 'Hi' }));
    await arrived(s, dm.id);
    const mine = groupKeys(a, dm.id);
    const theirs = groupKeys(s, dm.id);
    await Promise.all([mine.rotate(), theirs.rotate()]);
    await vi.waitFor(async () => {
      await a.list();
      await s.list();
      expect(mine.ring()).toHaveLength(2);
      expect(theirs.ring()).toHaveLength(2);
    });
    const ours = currentSecret(mine.ring());
    const other = currentSecret(theirs.ring());
    expect(ours.success && other.success && ours.data.id === other.data.id).toBe(true);
    mine.stop();
    theirs.stop();
  });
});
