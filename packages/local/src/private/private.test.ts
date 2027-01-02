import { bytesToHex } from '@stufftr/core/helpers/hex';
import { fail, ok } from '@stufftr/core/helpers/result';
import type { SignedEvent } from '@stufftr/signer';
import { finalizeEvent, generateSecretKey } from 'nostr-tools/pure';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { groupStore, memoryRows } from './groupStore';
import {
  currentSecret,
  type GenerationSecret,
  generationKeys,
  type KeyRing,
  mergeRings,
  type SpaceKeyProvider,
} from './keys';
import { unwrapEvent, wrapEvent } from './wrap';

const secret = (generation: number, fill: string, createdAt = generation): GenerationSecret => ({
  generation,
  secret: fill.repeat(64),
  createdAt,
  id: fill,
});

const author = generateSecretKey();
const sign = (
  template: { kind?: number; created_at?: number; tags?: string[][]; content?: string },
  key = author
): SignedEvent =>
  JSON.parse(
    JSON.stringify(
      finalizeEvent({ kind: 1, created_at: 100, tags: [], content: '', ...template }, key)
    )
  );

/** Keys a test hands out itself */
const testKeys = (first: KeyRing, isMine?: boolean) => {
  let ring = first;
  const listeners = new Set<() => void>();
  const provider: SpaceKeyProvider = {
    ring: () => ring,
    ...(isMine === undefined ? {} : { isMine: () => isMine }),
    canRotate: () => false,
    rotate: async () => fail('no'),
    request: async () => ok(undefined),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  return {
    provider,
    add: (next: GenerationSecret) => {
      ring = mergeRings(ring, [next]);
      for (const listener of listeners) listener();
    },
  };
};

const data = <T>(result: { success: true; data: T } | { success: false; error: Error }): T => {
  if (!result.success) throw result.error;
  return result.data;
};

describe('keys', () => {
  it('are derived the same on every device (test vectors)', async () => {
    const keys = await generationKeys(secret(1, 'a'));
    expect({
      content: bytesToHex(keys.contentKey),
      wrapper: bytesToHex(keys.wrapperKey),
      owner: bytesToHex(keys.ownerSecret),
    }).toMatchInlineSnapshot(`
      {
        "content": "b674bf913c636bde6d1e22213dade1b9d6471718827932550be28c1c94a7b15a",
        "owner": "dc84f306f327a08ac8ed28f44ab25953bd33b2a959a76fd001e0cf3c2dd3129f",
        "wrapper": "06526fbf92095f3a0e5a00922077c8102e147e619b4e06a02868987db711671c",
      }
    `);
  });

  it('of two admins at once: everyone takes the one made first', () => {
    const [a, b] = [secret(2, 'a', 20), secret(2, 'b', 10)];
    expect(data(currentSecret([secret(1, 'c'), a, b])).id).toBe('b');
    expect(mergeRings([a], [b, a])).toEqual([b, a]);
  });
});

describe('wrapped events', () => {
  it('have the same format everywhere (test vector)', async () => {
    const inner: SignedEvent = JSON.parse(
      JSON.stringify(
        finalizeEvent(
          { kind: 1, created_at: 1, tags: [['-']], content: 'secret' },
          new Uint8Array(32).fill(1)
        )
      )
    );
    const keys = await generationKeys(secret(1, 'a'));
    const wrapper = data(await wrapEvent(inner, keys, { nonce: new Uint8Array(32).fill(2) }));
    const { pubkey, kind, tags, content } = wrapper;
    expect({ pubkey, kind, tags, start: content.slice(0, 80) }).toMatchInlineSnapshot(`
      {
        "kind": 30078,
        "pubkey": "7bfd4f0318dfdb1859559fe38ea03cbed478d1642339f74c2f5473e6b9b56684",
        "start": "{"v":1,"g":1,"c":"AgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIC6a8imaUe1QnuDAPBwY",
        "tags": [
          [
            "d",
            "stufftr/private/9abdfda5ca9f25ad81967c493b01296b",
          ],
        ],
      }
    `);
    expect(data(await unwrapEvent(wrapper, [keys])).content).toBe('secret');
  });

  it('show nothing of the event; only its keys open it', async () => {
    const keys = await generationKeys(secret(1, 'a'));
    const inner = sign({ content: 'hello', tags: [['-'], ['t', 'topic']] });
    const wrapper = data(await wrapEvent(inner, keys));
    expect(JSON.stringify(wrapper)).not.toMatch(/hello|topic/);
    expect(JSON.stringify(wrapper)).not.toContain(inner.pubkey);
    expect(data(await unwrapEvent(wrapper, [keys]))).toEqual(inner);
    expect((await unwrapEvent(wrapper, [await generationKeys(secret(1, 'b'))])).success).toBe(
      false
    );
  });

  it('need the "-" tag, and an event its author signed', async () => {
    const keys = await generationKeys(secret(1, 'a'));
    expect((await wrapEvent(sign({}), keys)).success).toBe(false);
    const forged = { ...sign({ tags: [['-']] }), content: 'changed' };
    expect((await unwrapEvent(data(await wrapEvent(forged, keys)), [keys])).success).toBe(false);
  });

  it("hold only their own event: a member can't put another event in someone's row (#778)", async () => {
    const keys = await generationKeys(secret(1, 'a'));
    const mine = data(await wrapEvent(sign({ content: 'mine', tags: [['-']] }), keys));
    const other = data(await wrapEvent(sign({ content: 'junk', tags: [['-'], ['t', 'x']] }), keys));
    // The other event, under my row's d tag (a member re-signs the wrapper with the space's key)
    const swapped = { ...other, tags: mine.tags };
    expect((await unwrapEvent(swapped, [keys])).success).toBe(false);
    expect((await unwrapEvent({ ...mine, tags: [] }, [keys])).success).toBe(false);
  });
});

describe('a group store', () => {
  it('is read by every member, newest versions only', async () => {
    const shared = new Map();
    const { provider } = testKeys([secret(1, 'a')]);
    const member = () => groupStore({ name: 's', keys: provider, open: memoryRows(shared) });
    const [a, b] = [member(), member()];
    const at = (created_at: number, content: string) =>
      sign({ kind: 30023, created_at, content, tags: [['d', 'x'], ['-']] });
    data(await a.publish(at(10, 'new')));
    data(await b.publish(at(5, 'old')));
    expect(data(await b.query([{ kinds: [30023] }])).map((e) => e.content)).toEqual(['new']);
  });

  it('moves to the new keys when they change, with what was written to the old ones before', async () => {
    const shared = new Map();
    const keys = testKeys([secret(1, 'a')]);
    const store = groupStore({ name: 's', keys: keys.provider, open: memoryRows(shared) });
    data(await store.publish(sign({ content: 'before', tags: [['-']] })));
    keys.add(secret(2, 'b', 200));
    const newcomer = groupStore({
      name: 'n',
      keys: testKeys([secret(2, 'b', 200)]).provider,
      open: memoryRows(shared),
    });
    await vi.waitFor(async () =>
      expect(data(await newcomer.query([{}])).map((e) => e.content)).toEqual(['before'])
    );
  });

  describe('after new keys (#1091)', () => {
    beforeEach(() => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
    afterEach(() => void vi.useRealTimers());

    /** Members with two posts under the old keys; `puts` has who wrote what under the new ones */
    const group = async (makers: boolean[], isOnline = () => true) => {
      const shared = new Map();
      const puts: number[] = [];
      const members = makers.map((isMine, i) => {
        const keys = testKeys([secret(1, 'a')], isMine);
        const open = memoryRows(shared);
        const store = groupStore({
          name: `m${i}`,
          keys: keys.provider,
          open: (own) => {
            const rows = open(own);
            return {
              ...rows,
              put: async (wrapper) => {
                if (own.generation === 2) puts.push(i);
                await rows.put(wrapper);
              },
              synced: async () => isOnline(),
            };
          },
        });
        return { store, change: () => keys.add(secret(2, 'b', 200)) };
      });
      for (const content of ['one', 'two']) {
        data((await members[0]?.store.publish(sign({ content, tags: [['-']] }))) as never);
      }
      return { members, puts };
    };
    const realTimeout = globalThis.setTimeout;
    const inReal = (ms: number) => new Promise((resolve) => realTimeout(resolve, ms));
    const later = async (ms: number) => {
      // Encryption runs outside the timers
      await inReal(50);
      await vi.advanceTimersByTimeAsync(ms);
      await inReal(50);
    };

    it('only the app of who made them copies', async () => {
      const { members, puts } = await group([false, true, false]);
      for (const { change } of members) change();
      await later(0);
      await later(120_000);
      expect(puts).toEqual([1, 1]);
      expect(data((await members[0]?.store.query([{}])) as never)).toHaveLength(2);
    });

    it('another one copies what is still missing after a while', async () => {
      const { members, puts } = await group([false]);
      members[0]?.change();
      await later(29_000);
      expect(puts).toEqual([]);
      await later(31_000);
      expect(puts).toEqual([0, 0]);
    });

    it("another one doesn't copy while no relay answers, nor after it stopped", async () => {
      let isOnline = false;
      const { members, puts } = await group([false, false], () => isOnline);
      for (const { change } of members) change();
      await later(120_000);
      expect(puts).toEqual([]);
      members[1]?.store.stop();
      isOnline = true;
      await later(60_000);
      expect(puts).toEqual([0, 0]);
    });
  });

  it('gives its subscribers new events only, and refuses readers', async () => {
    const { provider } = testKeys([secret(1, 'a')]);
    const open = memoryRows(new Map());
    const store = groupStore({ name: 's', keys: provider, open });
    data(await store.publish(sign({ content: '1', tags: [['-']] })));
    const got: string[] = [];
    store.subscribe([{}], (event) => got.push(event.content));
    await new Promise((resolve) => setTimeout(resolve, 50));
    data(await store.publish(sign({ content: '2', tags: [['-']] })));
    await vi.waitFor(() => expect(got).toEqual(['2']));
    const reader = groupStore({ name: 'r', keys: provider, open, readonly: true });
    expect((await reader.publish(sign({ tags: [['-']] }))).success).toBe(false);
  });

  // #691: a deleted private post comes back, and the other member still sees it
  it('leaves out what its author deleted, for every member, in every generation', async () => {
    const shared = new Map();
    const keys = testKeys([secret(1, 'a')]);
    const member = () => groupStore({ name: 's', keys: keys.provider, open: memoryRows(shared) });
    const [a, b] = [member(), member()];
    const post = sign({ content: 'hi', tags: [['-']] });
    data(await a.publish(post));
    // B's open list: told of the deletion, then reads without the post
    const told: number[] = [];
    b.subscribe([{ kinds: [1] }, { kinds: [5] }], (event) => told.push(event.kind));
    await vi.waitFor(async () => expect(data(await b.query([{ kinds: [1] }]))).toHaveLength(1));
    // Someone else's request changes nothing
    const other = generateSecretKey();
    data(await b.publish(sign({ kind: 5, created_at: 101, tags: [['e', post.id], ['-']] }, other)));
    expect(data(await b.query([{ kinds: [1] }]))).toHaveLength(1);
    data(await a.publish(sign({ kind: 5, created_at: 102, tags: [['e', post.id], ['-']] })));
    await vi.waitFor(() => expect(told).toContain(5));
    expect(data(await b.query([{ kinds: [1] }]))).toEqual([]);
    expect(data(await a.query([{ kinds: [1] }]))).toEqual([]);
    // Reopened, and after the keys changed (the post and its request in an older generation)
    keys.add(secret(2, 'b', 200));
    const reopened = groupStore({
      name: 'n',
      keys: testKeys([secret(2, 'b', 200)]).provider,
      open: memoryRows(shared),
    });
    await vi.waitFor(async () =>
      expect(data(await reopened.query([{ kinds: [5] }])).length).toBeGreaterThan(0)
    );
    expect(data(await reopened.query([{ kinds: [1] }]))).toEqual([]);
  });
});
