import { type SignedEvent, setKnownPublicKey } from '@stufftr/signer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryStore } from '../memoryStore';
import { memorySettings } from '../settings';
import { isOwnEvent, keepOwn, mayGoTo, openOwnSpace } from './ownSpace';
import {
  addSpace,
  destinationOf,
  fetchSpaceEvents,
  onSpaceEventsChange,
  openSpaceIds,
  spaceById,
} from './spaces';

const me = 'a'.repeat(64);
const ann = 'b'.repeat(64);
const list = (d: string, at = 10) => ({
  pubkey: '',
  kind: 30003,
  created_at: at,
  tags: [['d', d] as [string, string]],
  content: '',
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
const held = (...places: Parameters<typeof fetchSpaceEvents>[1]) =>
  fetchSpaceEvents({ kinds: [30003] }, places);

describe("the user's own space (#943)", () => {
  it('keeps an event unsigned, one version per address, and a deletion takes it out', async () => {
    await keepOwn(list('x'));
    const newer = await keepOwn(list('x', 20));
    await keepOwn(list('x', 5));
    const [event, ...others] = await held('private');
    expect(others).toEqual([]);
    expect(event).toMatchObject({ pubkey: me, created_at: 20, sig: '', tags: [['d', 'x'], ['-']] });
    expect(newer.success && newer.data).toEqual(event);
    const request = { ...list(''), kind: 5, tags: [['a', `30003:${me}:x`] as [string, string]] };
    await keepOwn({ ...request, created_at: 30 });
    expect(await settings.all()).toEqual({});
  });

  it('is each account’s own, and only its own goes to its devices (#789)', async () => {
    await keepOwn(list('x'));
    const [name = ''] = Object.keys(await settings.all());
    expect(isOwnEvent(name)).toBe(true);
    expect(name.length).toBeLessThanOrEqual(100);
    expect([mayGoTo(name, me), mayGoTo(name, ann), mayGoTo('kept:theme', ann)]).toEqual([
      true,
      false,
      true,
    ]);
    setKnownPublicKey(ann);
    expect(await held('private')).toEqual([]);
    setKnownPublicKey(undefined);
    expect((await keepOwn(list('x'))).success).toBe(false);
  });

  it('is no place to publish to, and nothing about what is in it goes public', async () => {
    const kept = await keepOwn(list('x'));
    expect(openSpaceIds()).toEqual([]);
    expect(kept.success && destinationOf(kept.data)).toBe('unknown');
    expect(() => spaceById('own')).toThrow();
  });

  it('is read apart from the groups’ spaces, and says when it changed', async () => {
    const store = memoryStore();
    const shared = { ...list('s'), id: '1'.repeat(64), sig: 's', pubkey: ann } as SignedEvent;
    await store.publish({ ...shared, tags: [...shared.tags, ['-']] });
    stops.push(addSpace({ id: 'club', name: 'Club', store }));
    const listener = vi.fn();
    stops.push(onSpaceEventsChange(listener));
    await keepOwn(list('x'));
    expect(listener).toHaveBeenCalled();
    expect((await held('private')).map((e) => e.pubkey)).toEqual([me]);
    expect((await held('community')).map((e) => e.pubkey)).toEqual([ann]);
    expect(await held('private', 'community')).toHaveLength(2);
  });
});
