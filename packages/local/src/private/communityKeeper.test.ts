import { fail, ok } from '@stufftr/core/helpers/result';
import type { SignedEvent } from '@stufftr/signer';
import { describe, expect, it } from 'vitest';
import { communityKeeper, KEPT_VALUE_KIND, keptValueTag, spaceKeySigner } from './communityKeeper';
import { groupStore, memoryRows } from './groupStore';
import { type GenerationSecret, type KeyRing, mergeRings, type SpaceKeyProvider } from './keys';
import { unwrapEvent } from './wrap';

const secret = (generation: number, fill: string): GenerationSecret => ({
  generation,
  secret: fill.repeat(64),
  createdAt: generation,
  id: fill,
});

/** A member's keys, which the test hands out */
function memberKeys(first: KeyRing) {
  let ring = first;
  const listeners = new Set<() => void>();
  const keys: SpaceKeyProvider = {
    ring: () => ring,
    canRotate: () => false,
    rotate: async () => fail('no'),
    request: async () => ok(undefined),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  const add = (next: GenerationSecret) => {
    ring = mergeRings(ring, [next]);
    for (const listener of listeners) listener();
  };
  return { keys, add };
}

/** A member of the group space whose rows are `rows` (shared, in memory) */
function member(
  name: string,
  rows: Map<string, Map<string, SignedEvent>>,
  ring: KeyRing,
  open = memoryRows(rows)
) {
  const { keys, add } = memberKeys(ring);
  const store = groupStore({ name, keys, open });
  let clock = 1000;
  const keeper = communityKeeper({
    store,
    sign: spaceKeySigner(keys),
    group: 'Jazz club',
    now: () => clock,
  });
  return { keeper, store, add, at: (seconds: number) => (clock = seconds) };
}

const data = <T>(result: { success: true; data: T } | { success: false; error: Error }): T => {
  if (!result.success) throw result.error;
  return result.data;
};

describe('communityKeeper', () => {
  it('two members of a group space see each other’s kept value; the newest write wins', async () => {
    const rows = new Map<string, Map<string, SignedEvent>>();
    const ring = [secret(1, 'a')];
    const alena = member('alena', rows, ring);
    const sebastian = member('sebastian', rows, ring);
    expect(alena.keeper).toMatchObject({ reach: 'community', group: 'Jazz club' });
    expect(data(await sebastian.keeper.read('page#/genre'))).toBeUndefined();

    data(await alena.keeper.write('page#/genre', 'bebop'));
    expect(data(await sebastian.keeper.read('page#/genre'))).toBe('bebop');

    // In the same second too: the later write wins
    data(await sebastian.keeper.write('page#/genre', { name: 'swing' }));
    expect(data(await alena.keeper.read('page#/genre'))).toEqual({ name: 'swing' });
    data(await alena.keeper.write('page#/genre', 'cool'));
    expect(data(await sebastian.keeper.read('page#/genre'))).toBe('cool');

    // One row per page and pointer, whoever wrote it
    expect([...(rows.values().next().value?.values() ?? [])]).toHaveLength(1);
    alena.store.stop();
    sebastian.store.stop();
  });

  it('tells a watching member when another one changes the value (#691, 7973313764)', async () => {
    const rows = new Map<string, Map<string, SignedEvent>>();
    const ring = [secret(1, 'a')];
    // Synced rows: a member's write reaches the other's store, as Evolu syncs them
    const open = memoryRows(rows);
    const alena = member('alena', rows, ring, open);
    const sebastian = member('sebastian', rows, ring, open);
    const told: string[] = [];
    const stop = alena.keeper.watch?.('page#/genre', () => told.push('genre'));
    alena.keeper.watch?.('page#/other', () => told.push('other'));
    await new Promise((resolve) => setTimeout(resolve, 0));
    data(await sebastian.keeper.write('page#/genre', 'bebop'));
    for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));
    expect(told).toContain('genre');
    expect(told).not.toContain('other');
    expect(data(await alena.keeper.read('page#/genre'))).toBe('bebop');
    stop?.();
    told.length = 0;
    data(await sebastian.keeper.write('page#/genre', 'cool'));
    for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));
    expect(told).toEqual([]);
    alena.store.stop();
    sebastian.store.stop();
  });

  it('writes events with the "-" tag, signed with the group’s key, only readable with its keys', async () => {
    const rows = new Map<string, Map<string, SignedEvent>>();
    const alena = member('alena', rows, [secret(1, 'a')]);
    data(await alena.keeper.write('page#/genre', 'bebop'));
    const found = data(
      await alena.store.query([{ kinds: [KEPT_VALUE_KIND], '#d': [keptValueTag('page#/genre')] }])
    );
    expect(found).toHaveLength(1);
    expect(found[0]?.tags).toContainEqual(['-']);
    // `stufftr:kept:…`, told from a manifest by its type label (Q37 on #713)
    expect(found[0]?.tags).toContainEqual(['d', 'stufftr:kept:page#/genre']);
    expect(found[0]?.tags).toContainEqual(['l', 'kept', 'stufftr.type']);
    const [wrapper] = [...(rows.values().next().value?.values() ?? [])];
    expect(wrapper?.content).not.toContain('bebop');
    expect((await unwrapEvent(wrapper as SignedEvent, [])).success).toBe(false);
    alena.store.stop();
  });

  it('someone removed stops seeing new values and keeps those they had', async () => {
    const rows = new Map<string, Map<string, SignedEvent>>();
    const alena = member('alena', rows, [secret(1, 'a')]);
    const removed = member('removed', rows, [secret(1, 'a')]);
    data(await alena.keeper.write('page#/genre', 'bebop'));
    expect(data(await removed.keeper.read('page#/genre'))).toBe('bebop');

    // A new generation for the members who stay; the removed member doesn't get it
    alena.add(secret(2, 'b'));
    alena.at(2000);
    data(await alena.keeper.write('page#/genre', 'swing'));
    expect(data(await alena.keeper.read('page#/genre'))).toBe('swing');
    expect(data(await removed.keeper.read('page#/genre'))).toBe('bebop');
    alena.store.stop();
    removed.store.stop();
  });

  it('fails as a result without a key for the space', async () => {
    const rows = new Map<string, Map<string, SignedEvent>>();
    const nobody = member('nobody', rows, []);
    const written = await nobody.keeper.write('page#/genre', 'bebop');
    expect(written.success).toBe(false);
    nobody.store.stop();
  });
});
