import type { SignedEvent } from '@stufftr/signer';
import { setKnownPublicKey } from '@stufftr/signer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryStore } from '../memoryStore';
import { memorySettings } from '../settings';
import {
  isSavedPost,
  mayGoTo,
  openOwnSpace,
  ownSpace,
  removeSavedPost,
  savedPost,
  savePost,
} from './ownSpace';
import { addSpace, destinationOf, fetchSpaceEvents, onSpaceEventsChange, spaceOf } from './spaces';

const me = 'a'.repeat(64);
const ann = 'b'.repeat(64);
let made = 0;
const event = (over: Partial<SignedEvent> = {}): SignedEvent => ({
  id: String(++made).padStart(64, '0'),
  pubkey: ann,
  kind: 30078,
  created_at: 10,
  tags: [['d', 'stufftr:gigs']],
  content: '{"id":"gigs"}',
  sig: 's',
  ...over,
});

const stops: (() => void)[] = [];
let settings = memorySettings();
beforeEach(() => {
  settings = memorySettings();
  setKnownPublicKey(me);
  stops.push(openOwnSpace(settings));
});
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  setKnownPublicKey(undefined);
});
const saved = async () =>
  (await fetchSpaceEvents({ kinds: [30078] }, ['private'])).map((e) => e.id);

describe("the user's own space (#943)", () => {
  it("keeps somebody's public post as they signed it, and gives it up again", async () => {
    const post = event();
    expect((await savePost(post)).success).toBe(true);
    expect(await savedPost(post)).toEqual(post);
    expect(await saved()).toEqual([post.id]);
    expect((await removeSavedPost(post)).success).toBe(true);
    expect(await saved()).toEqual([]);
    expect(await settings.all()).toEqual({});
  });

  it('has one version per address: the newer, found and removed by any of them', async () => {
    const old = event();
    const next = event({ created_at: 20 });
    await savePost(old);
    await savePost(next);
    await savePost(old);
    expect(await saved()).toEqual([next.id]);
    await removeSavedPost(old);
    expect(await saved()).toEqual([]);
  });

  it('is each account’s own, and only its own goes to its devices (#789)', async () => {
    await savePost(event());
    const [name = ''] = Object.keys(await settings.all());
    expect(isSavedPost(name)).toBe(true);
    expect(name.length).toBeLessThanOrEqual(100);
    expect([mayGoTo(name, me), mayGoTo(name, ann), mayGoTo('kept:theme', ann)]).toEqual([
      true,
      false,
      true,
    ]);
    setKnownPublicKey(ann);
    expect(await saved()).toEqual([]);
    setKnownPublicKey(undefined);
    expect((await savePost(event())).success).toBe(false);
  });

  it('answers a saved public post in public, my private one privately', async () => {
    const theirs = event();
    const mine = event({ pubkey: me, tags: [['d', 'x'], ['-']] });
    const groups = event({ tags: [['d', 'y'], ['-']] });
    for (const post of [theirs, mine, groups]) await savePost(post);
    expect(destinationOf(theirs)).toBe('');
    expect(destinationOf(mine)).toBe(ownSpace()?.id);
    // A copy of a group's post, and the group's space isn't open: nowhere
    expect(destinationOf(groups)).toBe('unknown');
    const store = memoryStore();
    await store.publish(groups);
    stops.push(addSpace({ id: 'club', name: 'Club', store: { ...store, has: () => true } }));
    expect(spaceOf(groups.id)?.id).toBe('club');
    expect(destinationOf(groups)).toBe('club');
  });

  it('takes a deletion as done: the post goes, the request isn’t kept', async () => {
    const mine = event({ pubkey: me });
    await savePost(mine);
    const request = event({ pubkey: me, kind: 5, tags: [['e', mine.id]] });
    await ownSpace()?.store.publish(request);
    expect(await settings.all()).toEqual({});
  });

  it('is read apart from the groups’ spaces, and says when it changed', async () => {
    const store = memoryStore();
    const shared = event({ tags: [['d', 'shared'], ['-']] });
    await store.publish(shared);
    stops.push(addSpace({ id: 'club', name: 'Club', store }));
    const listener = vi.fn();
    stops.push(onSpaceEventsChange(listener));
    const post = event();
    await savePost(post);
    expect(listener).toHaveBeenCalled();
    const read = async (...places: Parameters<typeof fetchSpaceEvents>[1]) =>
      (await fetchSpaceEvents({ kinds: [30078] }, places)).map((e) => e.id).sort();
    expect(await read('private')).toEqual([post.id]);
    expect(await read('community')).toEqual([shared.id]);
    expect(await read('private', 'community')).toEqual([post.id, shared.id].sort());
  });
});
