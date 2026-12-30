import type { ListTag } from '@stufftr/signer';
import { describe, expect, it, vi } from 'vitest';
import {
  linkTag,
  listElementSource,
  listManifests,
  matchesFilters,
  type PostFilter,
  postTypeId,
  relayFilters,
  resolveFilters,
} from './listFilters';

const A = 'a'.repeat(64);
const B = 'b'.repeat(64);
const gig = `30078:${A}:stufftr:gig`;
const garage = `30818:${A}:the-garage`;
const PEOPLE = `30000:${A}:prague-gigs`;
const CALENDARS = `30003:${A}:prague-calendars`;
const VENUES = `30003:${A}:prague-venues`;

const lists: Record<string, Partial<Record<ListTag, string[]>>> = {
  [PEOPLE]: { p: [A, B] },
  [CALENDARS]: { a: [`31923:${A}:fest`, `31923:${B}:gig`] },
  [VENUES]: { a: [garage], i: ['osm:node:1'] },
};
vi.mock('@stufftr/signer', async (original) => {
  const taken = (list: string, tags: ListTag[]) => tags.flatMap((tag) => lists[list]?.[tag] ?? []);
  return {
    ...(await original<Record<string, unknown>>()),
    resolveLists: async (names: string[], tags: ListTag[]) =>
      names.flatMap((name) => taken(name, tags)),
    resolvePeople: async (names: string[]) =>
      names.flatMap((name) => (name.includes(':') ? taken(name, ['p']) : name)),
  };
});

const event = (over: Partial<Parameters<typeof matchesFilters>[0]> = {}) => ({
  id: '1',
  pubkey: B,
  kind: 31923,
  created_at: 10,
  tags: [] as string[][],
  ...over,
});
const ask = async (filters: PostFilter[], within: PostFilter = {}) => {
  const [found, [shared]] = [await resolveFilters(filters), await resolveFilters([within])];
  return relayFilters(found, shared, { kinds: [1], limit: 20 });
};

describe('a list’s filters (#696, #1028)', () => {
  it('reads a post type’s id from its address', () => {
    expect(postTypeId(gig)).toBe('gig');
    expect(postTypeId('gig')).toBeUndefined();
    // Not an address: kept, so it finds nothing rather than everything
    expect(listManifests({ postType: 'not an address' })).toEqual(['not an address']);
    expect([garage, 'e'.repeat(64), 'isbn:9780141036144'].map(linkTag)).toEqual(['a', 'e', 'i']);
  });

  it('is any of the filters, each all of its keys: people, or a calendar, or a topic', async () => {
    const filters: PostFilter[] = [
      { authors: { $list: PEOPLE }, '#t': 'punk' },
      { addresses: { $list: CALENDARS } },
      { links: { $list: VENUES } },
    ];
    expect(await ask(filters)).toEqual([
      { kinds: [1], authors: [A, B], '#t': ['punk'], limit: 20 },
      { kinds: [31923], authors: [A], '#d': ['fest'] },
      { kinds: [31923], authors: [B], '#d': ['gig'] },
      { kinds: [1], '#a': [garage], limit: 20 },
      { kinds: [1], '#i': ['osm:node:1'], limit: 20 },
    ]);
    const found = await resolveFilters(filters);
    const matches = (tags: string[][], pubkey = 'c'.repeat(64)) =>
      matchesFilters(event({ pubkey, tags }), found);
    expect(matches([['t', 'punk']], A)).toBe(true);
    expect(matches([['t', 'punk']])).toBe(false);
    expect(matches([], A)).toBe(false);
    expect(matches([['d', 'gig']], B)).toBe(true);
    expect(matches([['i', 'osm:node:1']])).toBe(true);
  });

  it('keeps what is beside the filters for all of them', async () => {
    const within = { postType: gig, links: [garage, 'https://band.example'], kinds: [31923] };
    expect(await ask([{ '#t': ['punk'] }], within)).toEqual([
      { kinds: [31923], '#l': ['gig'], '#t': ['punk'], '#a': [garage], limit: 20 },
      { kinds: [31923], '#l': ['gig'], '#t': ['punk'], '#i': ['https://band.example'], limit: 20 },
      { kinds: [31923], '#l': ['gig'], '#t': ['punk'], '#r': ['https://band.example'], limit: 20 },
    ]);
    // A key of both: relays are asked by the filter's, and both have to match
    const [filters, [shared]] = [
      await resolveFilters([{ '#a': [garage], manifests: 'review' }]),
      await resolveFilters([{ postType: gig }]),
    ];
    const labelled = (id: string) =>
      event({
        tags: [
          ['a', garage],
          ['l', id, 'stufftr'],
        ],
      });
    expect(matchesFilters(labelled('review'), filters)).toBe(true);
    expect(matchesFilters(labelled('review'), filters, shared)).toBe(false);
  });

  it('finds nothing, never everything, where a list or a value is missing (#1031)', async () => {
    expect(await resolveFilters([{ authors: { $list: `30000:${B}:gone` } }])).toEqual([]);
    expect(await resolveFilters([{ '#t': [] }, { '#x': { $list: PEOPLE } }])).toEqual([]);
    expect(await resolveFilters([{ autor: A } as PostFilter])).toEqual([]);
    // One of several: the others still count
    expect(await resolveFilters([{ ids: [] }, { '#t': 'punk' }])).toEqual([
      { tags: { '#t': ['punk'] } },
    ]);
  });

  it('reads values bound to the page’s state: nobody finds nothing, no topic is any', () => {
    const filters = [{ authors: undefined }, { '#t': undefined, kinds: [1] }];
    expect(listElementSource({ filters, postType: gig, links: [], kinds: undefined })).toEqual({
      filters: [{ authors: [] }, { kinds: [1] }],
      within: { postType: gig },
    });
    expect(listElementSource({})).toEqual({});
    // Nothing picked in a list of topics: every topic, but beside another filter not everything
    expect(listElementSource({ filters: [{ '#t': [] }] })).toEqual({ filters: [{}] });
    expect(listElementSource({ filters: [{ '#t': [] }, { authors: A }] })).toEqual({
      filters: [{ authors: A }],
    });
  });

  it('splits what relays don’t take in one filter', async () => {
    const topics = Array.from({ length: 1100 }, (_, i) => `t${i}`);
    expect((await ask([{ '#t': topics }])).map((f) => f['#t']?.length)).toEqual([500, 500, 100]);
    const links = Array.from({ length: 60 }, (_, i) => `osm:node:${i}`);
    expect((await ask([{ links }])).map((f) => f['#i']?.length)).toEqual([50, 10]);
  });

  it('asks for a place by its cells, its names as topics, and the days a week at a time', async () => {
    const place = { near: 'u2fkb', names: ['Prague', 'Praha'] };
    const days = Array.from({ length: 30 }, (_, i) => String(20000 + i));
    const [found, [within]] = [await resolveFilters([{}]), await resolveFilters([{ place }])];
    const [cells, named, ...weeks] = relayFilters(found, within, { '#D': days, limit: 500 });
    expect(cells?.['#g']).toContain('u2fk');
    expect(named?.['#t']).toEqual(['prague', 'praha']);
    expect(weeks.map((filter) => filter['#D']?.length)).toEqual([7, 7, 7, 7, 2]);
    expect(weeks.every((filter) => filter.limit === 500 && !filter['#g'])).toBe(true);
    // A year: not a request per week
    const year = Array.from({ length: 366 }, (_, i) => String(i));
    expect(relayFilters(found, within, { '#D': year }).length).toBeLessThanOrEqual(10);
    // Relays take one `#t`: with a topic, the names are read from what has it
    const punk = await ask([{ '#t': 'punk' }], { place });
    expect(punk.map((filter) => filter['#t'])).toEqual([['punk'], ['punk']]);
    const praha = event({ tags: [['location', 'Cross Club, Praha']] });
    expect(matchesFilters(praha, found, within)).toBe(true);
    expect(matchesFilters(event(), found, within)).toBe(false);
  });
});
