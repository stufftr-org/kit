import { fail, ok } from '@stufftr/core/helpers/result';
import type { SignedEvent } from '@stufftr/signer';
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure';
import { describe, expect, it } from 'vitest';
import { groupStore, memoryRows } from './groupStore';
import { type GenerationSecret, generationKeys, type KeyRing, type SpaceKeyProvider } from './keys';
import { countsInGeneration, replacedAt, withoutReplacedKept } from './oldGenerations';
import { wrapEvent } from './wrap';

const secret = (generation: number, fill: string, createdAt: number): GenerationSecret => ({
  generation,
  secret: fill.repeat(64),
  createdAt,
  id: fill,
});
// Generation 2 replaced generation 1 at 200, when Sebastian was removed
const RING: KeyRing = [secret(2, 'b', 200), secret(1, 'a', 1)];
const alena = generateSecretKey();
const sebastian = generateSecretKey();
const MEMBERS = [getPublicKey(alena)];

const sign = (key: Uint8Array, created_at: number, content: string, tags: string[][] = []) =>
  JSON.parse(
    JSON.stringify(finalizeEvent({ kind: 1, created_at, tags: [...tags, ['-']], content }, key))
  ) as SignedEvent;
const KEPT = [
  ['d', 'stufftr:kept:page#/genre'],
  ['L', 'stufftr.type'],
  ['l', 'kept', 'stufftr.type'],
];

const provider = (members?: readonly string[]): SpaceKeyProvider => ({
  ring: () => RING,
  members: () => members,
  canRotate: () => false,
  rotate: async () => fail('no'),
  request: async () => ok(undefined),
  subscribe: () => () => undefined,
});

describe("an older generation's events after the key changed (#719)", () => {
  it('count from current members, and kept values only from before the change', () => {
    expect(replacedAt(RING, 1)).toBe(200);
    expect(replacedAt(RING, 2)).toBeUndefined();
    const late = (key: Uint8Array, tags?: string[][]) => sign(key, 300, 'x', tags);
    expect(countsInGeneration(late(alena), 1, RING, MEMBERS)).toBe(true);
    expect(countsInGeneration(late(sebastian), 1, RING, MEMBERS)).toBe(false);
    expect(countsInGeneration(late(sebastian, KEPT), 1, RING, MEMBERS)).toBe(false);
    expect(countsInGeneration(sign(sebastian, 100, 'x', KEPT), 1, RING, MEMBERS)).toBe(true);
    // Members unknown: dated before the change
    expect(countsInGeneration(late(alena), 1, RING, undefined)).toBe(false);
    expect(countsInGeneration(sign(alena, 100, 'x'), 1, RING, undefined)).toBe(true);
    // The current generation: everything its keys open
    expect(countsInGeneration(late(sebastian), 2, RING, MEMBERS)).toBe(true);
  });

  it("aren't read or moved when someone removed wrote them with the old key", async () => {
    const shared = new Map();
    const open = memoryRows(shared);
    const old = open(await generationKeys(RING[1] as GenerationSecret));
    const put = async (event: SignedEvent) => {
      const wrapper = await wrapEvent(event, await generationKeys(RING[1] as GenerationSecret));
      if (wrapper.success) await old.put(wrapper.data);
    };
    await put(sign(alena, 100, 'offline before the change'));
    await put(sign(sebastian, 300, 'removed, after the change'));
    await put(sign(sebastian, 300, 'kept value, after the change', KEPT));
    const store = groupStore({ name: 's', keys: provider(MEMBERS), open });
    const result = await store.query([{}]);
    expect(result.success && result.data.map((e) => e.content)).toEqual([
      'offline before the change',
    ]);
    store.stop();
  });
});

describe('kept values the current generation holds (review 6472229869)', () => {
  const kept = (key: Uint8Array, created_at: number, content: string) =>
    JSON.parse(
      JSON.stringify(finalizeEvent({ kind: 30078, created_at, tags: KEPT, content }, key))
    ) as SignedEvent;

  it('leave out older generations’ copies, whatever their date', () => {
    // Kept values are signed with the generation's shared `kept` key: one signer for all
    const keptKey = generateSecretKey();
    const moved = kept(keptKey, 150, 'jazz');
    // Someone removed, with the old secret, dated before the change and after the moved copy
    const forged = kept(keptKey, 199, 'forged');
    const other = {
      ...kept(keptKey, 120, 'x'),
      tags: [['d', 'stufftr:kept:page#/mood'], ...KEPT.slice(1)],
    } as SignedEvent;
    const counted = withoutReplacedKept(
      [
        { generation: 2, events: [moved] },
        { generation: 1, events: [moved, forged, other] },
      ],
      RING
    );
    expect(counted.map((e) => e.content)).toEqual(['jazz', 'x']);
  });
});
