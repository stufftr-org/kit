import type { NostrPostManifest } from '@stufftr/manifest/types';
import type { FetchFilter } from '@stufftr/signer';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fetchEvents = vi.fn(
  async (_filters: FetchFilter[], _relays?: string[]): Promise<unknown[]> => []
);
vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<typeof import('@stufftr/signer')>()),
  fetchEvents: (filters: FetchFilter[], relays?: string[]) => fetchEvents(filters, relays),
}));

const { CALENDAR_EVENT_MANIFEST } = await import('./calendarManifest');
const { duplicateFilters, eventDuplicates, eventFacts, findEventDuplicates, similarEventsText } =
  await import('./duplicates');

const ME = 'a'.repeat(64);
const event = (d: string, tags: string[][], pubkey = 'b'.repeat(64)) => ({
  kind: 31922,
  pubkey,
  created_at: 1,
  tags: [['d', d], ...tags],
});

const values = {
  title: 'Doomsday Ceremony',
  when: { start: '2026-09-20' },
  location: [{ name: 'Subzero', geohash: 'u2fkbnhu2', lat: 50, lon: 14 }],
  link: 'https://tickets.example/doom',
  source: 'https://www.facebook.com/events/1/',
};
const facts = eventFacts(CALENDAR_EVENT_MANIFEST, values);
const found = (events: ReturnType<typeof event>[], draft = facts) =>
  eventDuplicates(draft, events).map((d) => [d.event.tags[0]?.[1], d.reasons]);

const day = ['start', '2026-09-20'];
const other = ['start', '2026-10-20'];

describe('eventFacts', () => {
  it('reads what is compared by the fields’ mapTo, not their ids', () => {
    expect(facts).toEqual({
      title: 'Doomsday Ceremony',
      when: { start: '2026-09-20' },
      points: ['u2fkbnhu2'],
      places: ['Subzero'],
      links: ['https://tickets.example/doom'],
      sources: ['https://www.facebook.com/events/1/'],
      form: { post: CALENDAR_EVENT_MANIFEST, values },
    });
    const post = {
      id: 'x',
      version: '1',
      fields: [{ id: 'name', mapTo: [{ kind: 31923, target: 'tag', tagName: 'title' }] }],
    } as unknown as NostrPostManifest;
    expect(eventFacts(post, { name: 'Gig', title: 'no' }).title).toBe('Gig');
  });

  it('takes an empty form', () => {
    expect(eventFacts(CALENDAR_EVENT_MANIFEST, { when: null, location: null })).toMatchObject({
      title: '',
      points: [],
      places: [],
    });
  });
});

describe('eventDuplicates', () => {
  it('finds the same page on any day, the rest on the draft’s days, the surest first', () => {
    expect(
      found([
        event('place', [day, ['title', 'Matinee'], ['g', 'u2fkbnhu3']]),
        event('title', [day, ['title', 'DOOMSDAY ceremony live']]),
        event('link', [day, ['r', 'https://tickets.example/doom/']]),
        event('page', [other, ['proxy', 'https://facebook.com/events/1', 'web']]),
        event('title-later', [other, ['title', 'Doomsday Ceremony']]),
        event('link-later', [other, ['r', 'https://tickets.example/doom']]),
        event('nothing', [day, ['title', 'Jazz brunch']]),
      ])
    ).toEqual([
      ['page', ['page']],
      ['link', ['link']],
      ['title', ['title']],
      ['place', ['place']],
    ]);
  });

  it('compares places by precise points or the whole name, never "Online"', () => {
    const named = (location: string) => event('x', [day, ['location', location]]);
    expect(found([named('SUBZERO')])).toEqual([['x', ['place']]]);
    expect(found([named('Subzero Prague')])).toEqual([]);
    expect(found([event('town', [day, ['g', 'u2fkb']])])).toEqual([]);
    const online = eventFacts(CALENDAR_EVENT_MANIFEST, { when: values.when, place: 'Online' });
    expect(found([named('Online')], online)).toEqual([]);
  });

  it('is never the event itself', () => {
    const mine = event('ics:1', [day, ['title', 'Doomsday Ceremony']], ME);
    expect(found([mine], { ...facts, self: { pubkey: ME, d: 'ics:1' } })).toEqual([]);
    expect(found([mine], { ...facts, self: { pubkey: ME, d: 'ics:2' } })).toHaveLength(1);
  });
});

describe('asking relays', () => {
  beforeEach(() => fetchEvents.mockClear());

  it('asks once for all drafts, by days and pages only', async () => {
    const second = eventFacts(CALENDAR_EVENT_MANIFEST, {
      title: 'Second',
      when: { start: '2026-09-25' },
    });
    fetchEvents.mockResolvedValueOnce([
      event('two', [
        ['start', '2026-09-25'],
        ['title', 'Second'],
      ]),
    ]);
    const result = await findEventDuplicates([facts, second]);
    expect(result.map((r) => r.length)).toEqual([0, 1]);
    expect(fetchEvents).toHaveBeenCalledTimes(1);
    const filters = duplicateFilters([facts, second]);
    expect(filters.map((f) => Object.keys(f))).toEqual([
      ['kinds', '#D'],
      ['kinds', '#r'],
    ]);
    expect(JSON.stringify(filters)).not.toContain('Doomsday');
  });

  it('asks nothing for an empty form', async () => {
    expect(await findEventDuplicates([eventFacts(CALENDAR_EVENT_MANIFEST, {})])).toEqual([[]]);
    expect(fetchEvents).not.toHaveBeenCalled();
  });

  const context = { post: CALENDAR_EVENT_MANIFEST, values, pubkey: ME, editing: false };
  const built = {
    kind: 31922,
    created_at: 1,
    content: '',
    pubkey: ME,
    tags: [['d', 'new'] as [string, string]],
  };

  it('names the likely ones to the author, not those that only share the place', async () => {
    fetchEvents.mockResolvedValueOnce([
      event('t', [day, ['title', 'Doomsday Ceremony']]),
      event('p', [day, ['title', 'Matinee'], ['location', 'Subzero']]),
    ]);
    expect(await similarEventsText()(built, context)).toBe(
      'Maybe already on Nostr: “Doomsday Ceremony” (same day, similar title).'
    );
    fetchEvents.mockResolvedValueOnce([event('p', [day, ['location', 'Subzero']])]);
    expect(await similarEventsText()(built, context)).toBeUndefined();
  });

  it('says nothing when no relay answers', async () => {
    fetchEvents.mockRejectedValueOnce(new Error('offline'));
    expect(await similarEventsText()(built, context)).toBeUndefined();
  });
});
