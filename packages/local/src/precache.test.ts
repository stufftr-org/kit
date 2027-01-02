import { matchesFilter, type SignedEvent } from '@stufftr/signer';
import { describe, expect, it } from 'vitest';
import { memoryCacheBackend } from './cacheBackend';
import { cacheStore } from './cacheStore';
import { PRECACHE_OVERLAP_SECONDS, precacheOwnEvents } from './precache';

const DAY = 86400;
const ev = (id: string, created_at: number): SignedEvent => ({
  id,
  pubkey: 'me',
  sig: 'sig',
  kind: 1,
  created_at,
  content: id,
  tags: [],
});

type Filters = Parameters<typeof matchesFilter>[1][];

/** What a relay holding `events` answers: the newest, up to the filter's limit */
const held = (events: SignedEvent[], filters: Filters) =>
  events
    .filter((e) => filters.some((f) => matchesFilter(e, f)))
    .sort((a, b) => b.created_at - a.created_at)
    .slice(0, filters[0]?.limit);

/** Relays holding `events`; `down` makes every read fail to reach enough relays */
const relays = (events: SignedEvent[], down = false) => ({
  relays: ['wss://a'],
  answerOf: async (_relay: string, filters: Filters) => {
    if (down) throw new Error('down');
    return held(events, filters);
  },
});

const store = () =>
  cacheStore(memoryCacheBackend(), { plan: { pubkey: 'me' }, verify: () => true });

const cachedIds = async (s: ReturnType<typeof store>) => {
  const found = await s.query([{ authors: ['me'] }]);
  return found.success ? found.data.map((e) => e.id).sort() : [];
};

describe('precacheOwnEvents', () => {
  it('fills the gap before an event cached on publish', async () => {
    const s = store();
    const history = [ev('old', 1 * DAY), ev('mid', 5 * DAY), ev('gap', 9 * DAY)];
    const first = await precacheOwnEvents(s, 'me', {
      ...relays(history.slice(0, 2)),
      now: 6 * DAY,
    });
    expect(first.coverage).toEqual({ from: 0, to: 6 * DAY });
    // Posted today, cached on publish; "gap" was published from another device meanwhile
    await s.publish(ev('today', 10 * DAY));
    const next = await precacheOwnEvents(s, 'me', {
      ...relays([...history, ev('today', 10 * DAY)]),
      coverage: first.coverage,
      now: 10 * DAY,
    });
    expect(await cachedIds(s)).toEqual(['gap', 'mid', 'old', 'today']);
    expect(next.coverage).toEqual({ from: 0, to: 10 * DAY });
  });

  it('reaches back by the overlap, for events signed earlier and sent later', async () => {
    const s = store();
    const late = ev('signed-earlier', 6 * DAY - DAY);
    await precacheOwnEvents(s, 'me', {
      ...relays([late]),
      coverage: { from: 0, to: 6 * DAY },
      now: 7 * DAY,
    });
    expect(PRECACHE_OVERLAP_SECONDS).toBe(2 * DAY);
    expect(await cachedIds(s)).toEqual(['signed-earlier']);
  });

  it("doesn't move the coverage when relays don't answer or the page limit stops it", async () => {
    const s = store();
    const known = { from: 0, to: 6 * DAY };
    const failed = await precacheOwnEvents(s, 'me', {
      ...relays([], true),
      coverage: known,
      now: 9 * DAY,
    });
    expect(failed.coverage).toEqual(known);
    const many = Array.from({ length: 5 }, (_, i) => ev(`n${i}`, 8 * DAY + i));
    const limited = await precacheOwnEvents(s, 'me', {
      ...relays(many),
      coverage: known,
      pageSize: 2,
      pages: 2,
      now: 9 * DAY,
    });
    // The second page starts at the second the first one ended at
    expect(limited.loaded).toBe(3);
    expect(limited.coverage).toEqual(known);
    // A first run that hits the limit covers what it reached
    const first = await precacheOwnEvents(store(), 'me', {
      ...relays(many),
      pageSize: 2,
      pages: 1,
      now: 9 * DAY,
    });
    expect(first.coverage).toEqual({ from: 8 * DAY + 3, to: 9 * DAY });
  });

  it('misses nothing when one relay holds more than another (#792)', async () => {
    const s = store();
    const some = [ev('a1', 1 * DAY), ev('a2', 9 * DAY)];
    const many = Array.from({ length: 5 }, (_, i) => ev(`b${i}`, (4 + i) * DAY));
    const byRelay: Record<string, SignedEvent[]> = { 'wss://a': some, 'wss://b': many };
    const result = await precacheOwnEvents(s, 'me', {
      relays: Object.keys(byRelay),
      answerOf: async (relay, filters) => held(byRelay[relay] ?? [], filters as Filters),
      pageSize: 2,
      pages: 10,
      now: 10 * DAY,
    });
    expect(await cachedIds(s)).toEqual(['a1', 'a2', 'b0', 'b1', 'b2', 'b3', 'b4']);
    expect(result).toEqual({ loaded: 7, coverage: { from: 0, to: 10 * DAY } });
  });

  it("loads events of one second that didn't fit in a page", async () => {
    const s = store();
    const same = [
      ev('x', 5 * DAY),
      ev('y', 5 * DAY + 1),
      ev('z', 5 * DAY + 1),
      ev('w', 5 * DAY + 2),
    ];
    await precacheOwnEvents(s, 'me', { ...relays(same), pageSize: 2, pages: 5, now: 9 * DAY });
    expect(await cachedIds(s)).toEqual(['w', 'x', 'y', 'z']);
  });
});
