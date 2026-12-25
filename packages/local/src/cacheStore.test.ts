import 'fake-indexeddb/auto';
import type { SignedEvent } from '@stufftr/signer';
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure';
import { describe, expect, it } from 'vitest';
import { memoryCacheBackend } from './cacheBackend';
import { cacheStore } from './cacheStore';
import { indexedDbCache } from './idb/indexedDbCache';
import { followsIn, keepCategory } from './keepPlan';

const me = generateSecretKey();
const friend = generateSecretKey();
const stranger = generateSecretKey();
const pk = (sk: Uint8Array) => getPublicKey(sk);

const sign = (
  sk: Uint8Array,
  kind: number,
  created_at: number,
  tags: string[][] = [],
  content = ''
): SignedEvent =>
  // As from a relay: plain JSON, without nostr-tools' verified mark
  JSON.parse(JSON.stringify(finalizeEvent({ kind, created_at, tags, content }, sk)));

const ids = (r: { success: boolean; data?: SignedEvent[] }) =>
  (r.success ? (r.data ?? []) : []).map((e) => e.content);

describe('keepCategory', () => {
  it('keeps own, followed, conversation events; others only when seen is on', () => {
    const plan = { pubkey: pk(me), follows: [pk(friend)], conversations: ['root'] };
    expect(keepCategory(sign(me, 1, 1), plan)).toBe('own');
    expect(keepCategory(sign(friend, 1, 1), plan)).toBe('followed');
    expect(keepCategory(sign(stranger, 1, 1, [['e', 'root']]), plan)).toBe('conversation');
    expect(keepCategory(sign(stranger, 1, 1), plan)).toBeUndefined();
    expect(keepCategory(sign(stranger, 1, 1), { ...plan, seen: true })).toBe('seen');
    const refs = { ids: new Set(['x']), addresses: new Set<string>() };
    expect(keepCategory({ ...sign(stranger, 1, 1), id: 'x' }, plan, refs)).toBe('referenced');
    expect(keepCategory(sign(me, 1, 1), { ...plan, kinds: [7] })).toBeUndefined();
    expect(keepCategory(sign(me, 10002, 1), { ...plan, kinds: [7] })).toBe('own');
    expect(
      followsIn(
        sign(me, 3, 1, [
          ['p', 'a'],
          ['p', 'b'],
          ['t', 'x'],
        ])
      )
    ).toEqual(['a', 'b']);
  });
});

describe.each([
  ['memory', () => memoryCacheBackend()],
  ['IndexedDB', () => indexedDbCache(`test-${Math.random()}`)],
])('cacheStore over %s', (_, backend) => {
  it('keeps verified events the plan names, newest version only', async () => {
    const store = cacheStore(backend(), { plan: { pubkey: pk(me) } });
    await store.publish(sign(me, 1, 1, [], 'mine'));
    await store.publish(sign(stranger, 1, 1, [], 'theirs'));
    await store.publish(sign(me, 0, 5, [], 'profile new'));
    await store.publish(sign(me, 0, 3, [], 'profile old'));
    const forged = { ...sign(me, 1, 2, [], 'forged'), content: 'changed' };
    const refused = await store.publish(forged);
    expect(refused.success).toBe(false);
    expect(ids(await store.query([{ authors: [pk(me)] }]))).toEqual(['profile new', 'mine']);
    expect(ids(await store.query([{ kinds: [1] }]))).toEqual(['mine']);
  });

  it("keeps followed authors from the user's cached follow list", async () => {
    const store = cacheStore(backend(), { plan: () => ({ pubkey: pk(me) }) });
    await store.publish(sign(friend, 1, 1, [], 'before'));
    await store.publish(sign(me, 3, 2, [['p', pk(friend)]]));
    await store.publish(sign(friend, 1, 3, [], 'after'));
    expect(ids(await store.query([{ authors: [pk(friend)] }]))).toEqual(['after']);
  });

  it('notes reads, tells subscribers, removes by id', async () => {
    let now = 100;
    const cache = backend();
    const store = cacheStore(cache, { plan: { pubkey: pk(me) }, now: () => now });
    const heard: string[] = [];
    const stop = store.subscribe([{ kinds: [1] }], (e) => heard.push(e.content));
    const note = sign(me, 1, 1, [], 'a');
    await store.publish(note);
    stop();
    now = 200;
    await store.query([{ ids: [note.id] }]);
    const [record] = await cache.leastRecentlyUsed('own');
    expect(record?.usedAt).toBe(200);
    expect(heard).toEqual(['a']);
    await store.remove([note.id]);
    expect((await cache.usage()).own).toEqual({ count: 0, bytes: 0 });
  });

  it('keeps only the kinds the app names, and the profile, follows and relay list', async () => {
    const store = cacheStore(backend(), {
      plan: { pubkey: pk(me), kinds: [31922], follows: [pk(friend)] },
    });
    await store.publish(sign(me, 1, 1, [], 'note'));
    await store.publish(sign(me, 0, 1, [], 'profile'));
    await store.publish(sign(friend, 31922, 1, [['d', 'gig']], 'gig'));
    await store.publish(sign(friend, 1, 1, [], 'friend note'));
    expect(ids(await store.query([{}])).sort()).toEqual(['gig', 'profile']);
  });

  it('keeps what own events point to, and notes the relays holding them', async () => {
    const cache = backend();
    const store = cacheStore(cache, { plan: { pubkey: pk(me) } });
    const gig = sign(stranger, 31922, 1, [['d', 'gig']], 'gig');
    const post = sign(stranger, 1, 1, [], 'post');
    await store.publish(sign(me, 31925, 2, [['a', `31922:${pk(stranger)}:gig`]], 'rsvp'));
    await store.publish(sign(me, 1, 2, [['e', post.id]], 'reply'));
    await store.publish(gig, { from: 'wss://a' });
    await store.publish(post);
    await store.publish(sign(stranger, 1, 3, [], 'unrelated'));
    expect(ids(await store.query([{ authors: [pk(stranger)] }])).sort()).toEqual(['gig', 'post']);
    await store.publish(gig, { from: 'wss://b' });
    const kept = (await cache.candidates({ ids: [gig.id] })).find((r) => r.event.id === gig.id);
    expect(kept?.category).toBe('referenced');
    expect(kept?.seenOn).toEqual(['wss://a', 'wss://b']);
    await store.noteRelay([gig.id], 'wss://a', false);
    expect((await cache.get(kept?.key ?? ''))?.seenOn).toEqual(['wss://b']);
  });
});
