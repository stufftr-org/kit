import { currentSecret } from '@stufftr/local/private';
import type { SignedEvent } from '@stufftr/signer';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createChat } from './chat';
import { groupKeys, movedFrom } from './groupKeys';
import { textMessage } from './messages';
import { movedTo, removeFromGroup } from './removeFromGroup';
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
    // Who removed Carol copies the space to the new keys, the others wait (#1091)
    const moved = groupKeys(a, smaller.id);
    expect([moved.isMine?.(next), theirs.isMine?.(next)]).toEqual([true, false]);
    moved.stop();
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

describe('removing someone from a NIP-17 group (#728)', () => {
  beforeEach(() => {
    relays.current = memoryRelays();
  });
  const TEXT = 'It goes on here';

  /** Alena's and Sebastian's chats, in a group with Carol and `more` */
  async function groupOf(more: string[] = []) {
    const [a, s] = await Promise.all([start(alena), start(sebastian)]);
    const members = [sebastian.pubkey, carol.pubkey, ...more];
    const group = data(await a.create('nip17', { members, title: 'Zine' }));
    data(await a.send(group.id, textMessage('Hello all')));
    await arrived(s, group.id);
    return { a, s, group };
  }

  it('goes on as a new chat of the others, who read it there; the old one leads to it', async () => {
    const dana = testAccount();
    const { a, s, group } = await groupOf([dana.pubkey]);
    await a.setDisappearing(group.id, 3600);
    expect(movedTo(a, group)).toBeUndefined();
    const next = data(await removeFromGroup(a, group.id, carol.pubkey, TEXT));
    expect([...next.members].sort()).toEqual([alena.pubkey, sebastian.pubkey, dana.pubkey].sort());
    expect(next.title).toBe('Zine');
    expect((await a.settings(next.id)).disappearAfter).toBe(3600);
    await arrived(s, next.id);
    expect(s.messages(next.id).map((m) => m.content)).toEqual([TEXT]);
    for (const chat of [a, s])
      expect(movedTo(chat, group)).toMatchObject({
        conversation: { id: next.id },
        without: carol.pubkey,
      });
    // Nothing tells the one removed
    expect(a.messages(group.id).map((m) => m.content)).toEqual(['Hello all']);
  });

  it('takes the private space along, and only where there is one', async () => {
    const { a, s, group } = await groupOf();
    const keys = groupKeys(a, group.id);
    const first = data(await keys.rotate());
    const next = data(await removeFromGroup(a, group.id, carol.pubkey, TEXT));
    // Without its title: it is their chat of two now
    expect(next.title).toBeUndefined();
    await arrived(s, next.id, 2);
    const theirs = groupKeys(s, next.id);
    expect(theirs.spaceId()).toBe(group.id);
    expect(theirs.ring().map((k) => k.generation)).toEqual([
      first.generation + 1,
      first.generation,
    ]);
    keys.stop();
    theirs.stop();

    const other = data(await a.create('nip17', { members: [carol.pubkey, testAccount().pubkey] }));
    const without = data(await removeFromGroup(a, other.id, carol.pubkey, TEXT));
    expect(a.messages(without.id)).toHaveLength(1);
  });

  it('doesn’t mix into a chat the others have already, and sends its message once', async () => {
    const { a, group } = await groupOf();
    const dm = data(await a.create('nip17', { members: [sebastian.pubkey] }));
    data(await a.send(dm.id, textMessage('Only us')));
    expect((await removeFromGroup(a, group.id, carol.pubkey, TEXT)).success).toBe(false);
    expect(a.messages(dm.id)).toHaveLength(1);

    const next = data(await removeFromGroup(a, group.id, sebastian.pubkey, TEXT));
    data(await removeFromGroup(a, group.id, sebastian.pubkey, TEXT));
    expect(a.messages(next.id)).toHaveLength(1);
  });

  it('is for others in a group: not oneself, nor in a chat of two', async () => {
    const { a, group } = await groupOf();
    const dm = data(await a.create('nip17', { members: [sebastian.pubkey] }));
    const tries = [
      [group.id, alena.pubkey],
      [group.id, testAccount().pubkey],
      [dm.id, sebastian.pubkey],
    ] as const;
    for (const [id, person] of tries)
      expect((await removeFromGroup(a, id, person, TEXT)).success).toBe(false);
  });
});
