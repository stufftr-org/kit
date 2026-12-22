import { fail, ok } from '@stufftr/core/helpers/result';
import { clearEventCache, fetchEvents, type SignedEvent } from '@stufftr/signer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { memoryStore, versionKey } from './memoryStore';
import { type EventStore, publishTo, readThrough, selectEvents } from './store';

const event = (id: string, created_at: number, extra: Partial<SignedEvent> = {}): SignedEvent => ({
  id,
  pubkey: 'pk',
  sig: 'sig',
  kind: 1,
  created_at,
  content: id,
  tags: [],
  ...extra,
});

// A relay that can't be reached: reads answer from the read sources only
class DeadRelay {
  onerror?: () => void;
  constructor() {
    setTimeout(() => this.onerror?.(), 0);
  }
  send() {}
  close() {}
}

let stops: Array<() => void> = [];
afterEach(() => {
  for (const stop of stops) stop();
  stops = [];
  clearEventCache();
  vi.unstubAllGlobals();
});

describe('selectEvents', () => {
  it('matches filters, newest first, each limit applied', () => {
    const events = [event('a', 1), event('b', 3), event('c', 2, { kind: 7 })];
    expect(selectEvents(events, [{ kinds: [1] }]).map((e) => e.id)).toEqual(['b', 'a']);
    expect(selectEvents(events, [{ limit: 1 }, { kinds: [7] }]).map((e) => e.id)).toEqual([
      'b',
      'c',
    ]);
  });
});

describe('memoryStore', () => {
  it('keeps the newest version of replaceable and addressable events', async () => {
    const store = memoryStore();
    const profile = (id: string, at: number) => event(id, at, { kind: 0 });
    await store.publish(profile('new', 5));
    await store.publish(profile('old', 3));
    const page = (id: string, at: number, d: string) =>
      event(id, at, { kind: 30023, tags: [['d', d]] });
    await store.publish(page('p1', 1, 'x'));
    await store.publish(page('p2', 2, 'x'));
    await store.publish(page('q', 1, 'y'));
    const found = await store.query([{ kinds: [0, 30023] }]);
    expect(found.success && found.data.map((e) => e.id)).toEqual(['new', 'p2', 'q']);
    expect(versionKey(page('p', 1, 'x'))).toBe('30023:pk:x');
  });

  it('skips ephemeral events, tells subscribers, removes by id', async () => {
    const store = memoryStore();
    const heard: string[] = [];
    const stop = store.subscribe([{ kinds: [1] }], (e) => heard.push(e.id));
    await store.publish(event('a', 1));
    await store.publish(event('e', 1, { kind: 20001 }));
    await store.publish(event('r', 1, { kind: 7 }));
    stop();
    await store.publish(event('b', 2));
    expect(heard).toEqual(['a']);
    store.remove(['a']);
    const found = await store.query([{}]);
    expect(found.success && found.data.map((e) => e.id)).toEqual(['b', 'r']);
  });
});

describe('readThrough', () => {
  it('makes a store answer fetchEvents, and keeps what is handed to it', async () => {
    vi.stubGlobal('WebSocket', DeadRelay);
    const store = memoryStore('cache');
    await store.publish(event('a', 1));
    stops.push(readThrough(store, { keep: (e) => e.kind === 1 }));
    const events = await fetchEvents({ kinds: [1] }, ['wss://down.example']);
    expect(events.map((e) => e.id)).toEqual(['a']);
  });
});

describe('publishTo', () => {
  it('sends linked events first, results in entry order', async () => {
    const sent: string[] = [];
    const store: EventStore = {
      name: 'test',
      capabilities: { deletion: false, private: false, offline: false },
      query: async () => ok([]),
      subscribe: () => () => {},
      publish: async (e, options) => {
        sent.push(`${e.id}@${options?.relays?.join(',') ?? '-'}`);
        return e.id === 'bad' ? fail('refused') : ok({ store: 'test' });
      },
    };
    const results = await publishTo(store)([
      { event: event('post', 2), relays: ['wss://r'] },
      { event: event('bad', 1), relays: [] },
    ]);
    expect(sent).toEqual(['bad@-', 'post@wss://r']);
    expect(results).toEqual([
      { id: 'post', ok: true },
      { id: 'bad', ok: false, error: 'refused' },
    ]);
  });
});
