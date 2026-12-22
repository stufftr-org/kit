import type { NostrPostManifest } from '@stufftr/manifest/types';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VenueData } from './core';
import { venueManifest as manifest } from './fixtures.testHelpers';
import { missingFacts, placePage, venueFromIds, venuePageDraft } from './placeDetail';

const mocks = vi.hoisted(() => ({
  page: vi.fn(async (): Promise<unknown> => undefined),
  lookup: vi.fn(async (): Promise<unknown> => null),
  reverse: vi.fn(async (): Promise<unknown> => null),
  osm: vi.fn(async (): Promise<unknown> => null),
}));
vi.mock('./wikiSync', () => ({ findVenuePage: mocks.page }));
vi.mock('./osm', () => ({ fetchOsmElement: mocks.osm }));
vi.mock('@stufftr/map', async (original) => ({
  ...(await original<object>()),
  nominatimLookup: mocks.lookup,
  nominatimReverse: mocks.reverse,
}));

const venue = {
  name: 'Bar, Main street 1',
  geohash: 'u2fkbe',
  lat: 1,
  lon: 2,
  osmType: 'node',
  osmId: '1',
  googlePlaceId: 'X',
} as VenueData;
const found = {
  osm_type: 'node',
  osm_id: 1,
  lat: '1',
  lon: '2',
  display_name: 'Bar, Main street, Prague, Czechia',
  name: 'Bar',
  address: { city: 'Prague', country_code: 'cz' },
};
const tag = (tags: string[][], name: string) => tags.filter((t) => t[0] === name).map((t) => t[1]);

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockClear();
  mocks.page.mockResolvedValue(undefined);
  mocks.lookup.mockResolvedValue(found);
  mocks.osm.mockResolvedValue({
    type: 'node',
    id: 1,
    version: 3,
    tags: { website: 'https://osm' },
  });
});

describe("a place's page (#681)", () => {
  it('is its wiki page when it has one', async () => {
    mocks.page.mockResolvedValue({ pubkey: 'p', dTag: 'bar-place' });
    expect(await placePage(venue, { manifest })).toEqual({
      kind: 'page',
      address: '30818:p:bar-place',
    });
    expect(mocks.lookup).not.toHaveBeenCalled();
  });

  it("else a draft with its ids, OpenStreetMap's facts over the app's", async () => {
    const page = await placePage(venue, {
      manifest,
      facts: { website: 'https://list', category: 'pub' },
    });
    if (page?.kind !== 'draft') throw new Error('no draft');
    const { event } = page;
    expect(tag(event.tags, 'i')).toEqual(expect.arrayContaining(['osm:node:1', 'gplace:X']));
    expect(tag(event.tags, 'title')).toEqual(['Bar (Prague)']);
    expect(event.content).toContain('https://osm');
    expect(event.content).not.toContain('https://list');
    expect(tag(event.tags, 't')).not.toContain('pub');
    expect(event.sig).toBe('');
  });

  it("doesn't carry ids others share, which its lists would match", () => {
    const { tags } = venuePageDraft(
      { ...venue, countryCode: 'cz', wikidata: 'Q1' } as VenueData,
      manifest,
      null
    );
    expect(tag(tags, 'i').filter((id) => !/^(osm|gplace|geo):/.test(id ?? ''))).toEqual([]);
  });

  it('draws a place OpenStreetMap does not answer for, and gives nothing without a type', async () => {
    mocks.lookup.mockRejectedValue(new Error('offline'));
    mocks.osm.mockRejectedValue(new Error('offline'));
    const page = await placePage(venue, { manifest, facts: { category: 'pub' } });
    if (page?.kind !== 'draft') throw new Error('no draft');
    expect(tag(page.event.tags, 't')).toContain('pub');
    expect(page.event.content).toContain('Bar');
    expect(await placePage(venue)).toBeUndefined();
  });

  it('finds a venue by its OpenStreetMap id only', async () => {
    expect(await venueFromIds(['gplace:X'])).toBeUndefined();
    expect(await venueFromIds(['gplace:X', 'osm:node:1'])).toMatchObject({
      osmId: '1',
      googlePlaceId: 'X',
    });
  });
});

it('tells the facts a page lacks, by its fields’ OpenStreetMap sources or its text', () => {
  const field = (id: string, osm: string) => ({ id, input: { sources: { osm } } });
  const manifest = {
    fields: [field('open', 'opening_hours'), field('site', 'website|contact:website')],
  } as unknown as NostrPostManifest;
  const facts = { hours: 'Mo', website: 'https://list', phone: '+1', category: 'pub' };
  expect(missingFacts(facts, manifest, { site: 'https://own' })).toEqual(['hours', 'phone']);
  expect(missingFacts(facts, undefined, { content: 'Hours: Mo, phone +1' })).toEqual(['website']);
  expect(missingFacts({}, manifest, { site: 'x' })).toEqual(['hours', 'phone']);
});
