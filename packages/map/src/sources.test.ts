import { registerKindReader } from '@stufftr/plugins/kindReaders';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createAreaCache } from './areaCache';
import { jsonAnswer, review } from './fixtures.testHelpers';
import { listSource } from './listSource';
import type { MapQuery } from './mapSource';
import { eventToItem, nostrSource } from './nostrSource';
import { queryOverpass } from './overpass';
import { osmToItem, overpassQuery, overpassSource } from './overpassSource';

const fetchEvents = vi.hoisted(() => vi.fn());
vi.mock('@stufftr/signer', async (original) => ({ ...(await original<object>()), fetchEvents }));

const bounds = { north: 50.1, south: 50.0, east: 14.5, west: 14.4 };
const query = (more: Partial<MapQuery> = {}): MapQuery => ({
  bounds,
  zoom: 14,
  signal: new AbortController().signal,
  ...more,
});

beforeEach(() => fetchEvents.mockReset());

describe('nostrSource', () => {
  const inside = review('1', [
    ['g', 'u2fkb'],
    ['g', 'u2fkbt3'],
    ['i', 'osm:12'],
    ['location', 'Bar, Street 1, Prague'],
  ]);

  it('reads the place of a review', () => {
    expect(eventToItem(inside)).toMatchObject({
      id: 'osm:node:12',
      name: 'Bar',
      ids: ['osm:node:12'],
      description: 'Great beer',
    });
    const data = { ...inside, kind: 30078, content: '{"rating":4}' };
    expect(eventToItem(data)).toMatchObject({ name: 'Bar', description: undefined });
    expect(eventToItem(review('2', [['t', 'x']]))).toBeUndefined();
  });

  it('asks by the area’s cells and keeps what is inside it', async () => {
    fetchEvents.mockResolvedValue([inside, review('far', [['g', 'u2fkzzz']])]);
    const source = nostrSource({ tags: { a: '30078:pk:x' }, relays: ['wss://r'] });
    const answer = await source.query(query());
    const [[filter, data, ...others], relays] = fetchEvents.mock.calls[0] ?? [];
    expect(others).toEqual([]);
    expect(filter).toMatchObject({ kinds: [1, 34259], '#a': ['30078:pk:x'], limit: 200 });
    expect(filter['#g'].length).toBeGreaterThan(0);
    expect(data).toEqual({ ...filter, kinds: [30078], '#L': ['stufftr', 'nostr-post'] });
    expect(relays).toEqual(['wss://r']);
    expect(answer.success && answer.data.every((i) => i.lat <= 50.1 && i.lon <= 14.5)).toBe(true);
  });

  describe('kinds registered as posts about places', () => {
    registerKindReader({
      id: 'other-reviews',
      kinds: [30360],
      place: {
        geohashLengths: [4, 6],
        text: ({ content }) => (JSON.parse(content) as { text?: string }).text,
      },
    });
    const content = { text: 'Cosy' };
    const other = {
      ...review('3', [
        ['d', 'osm:node:7'],
        ['i', 'osm:node:7'],
        ['g', 'u2fkbt3xy'],
      ]),
      kind: 30360,
      content: JSON.stringify(content),
    };

    it('reads the text, never the JSON', () => {
      expect(eventToItem(other)).toMatchObject({ id: 'osm:node:7', description: 'Cosy' });
      const unreadable = eventToItem({ ...other, content: '{"stars":5}' });
      expect(unreadable).toMatchObject({ name: 'osm:node:7', description: undefined });
    });

    it('asks for them by the geohashes they have, and names their places', async () => {
      const lookUp = vi.fn(async (_url: string) =>
        jsonAnswer([
          { osm_type: 'node', osm_id: 7, name: 'Fuga', display_name: 'Fuga, X', lat: 1, lon: 2 },
        ])
      );
      vi.stubGlobal('fetch', lookUp);
      fetchEvents.mockResolvedValue([other]);
      const answer = await nostrSource().query(query());
      vi.unstubAllGlobals();
      const [ours, , theirs] = fetchEvents.mock.calls[0]?.[0] ?? [];
      expect(ours.kinds).toEqual([1, 34259]);
      expect(theirs.kinds).toEqual([30360]);
      expect(theirs['#g'].every((cell: string) => [4, 6].includes(cell.length))).toBe(true);
      expect(lookUp).toHaveBeenCalledTimes(1);
      expect(answer.success && answer.data.map((i) => i.name)).toEqual(['Fuga']);
    });

    it('asks for the newest ones in an area too large for their geohashes', async () => {
      fetchEvents.mockResolvedValue([]);
      const world = { north: 80, south: -80, east: 170, west: -170 };
      await nostrSource().query(query({ bounds: world }));
      expect(fetchEvents.mock.calls[0]?.[0][2]).toEqual({ kinds: [30360], limit: 200 });
    });
  });
});

describe('queryOverpass', () => {
  const urls = ['https://a', 'https://b'];

  it('asks an overloaded server twice, then the next', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(jsonAnswer({}, 429))
      .mockResolvedValueOnce(jsonAnswer({}, 504))
      .mockResolvedValueOnce(jsonAnswer({ elements: [{ type: 'node', id: 1 }] }));
    const answer = await queryOverpass('q', { urls, retryMs: 0, fetchFn });
    expect(answer).toEqual({ success: true, data: [{ type: 'node', id: 1 }] });
    expect(fetchFn.mock.calls.map(([url]) => url)).toEqual(['https://a', 'https://a', 'https://b']);
  });

  it('goes on at once from a server that is down, and fails when all are', async () => {
    const fetchFn = vi.fn().mockRejectedValue(new Error('down'));
    expect((await queryOverpass('q', { urls, fetchFn })).success).toBe(false);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });
});

describe('overpassSource', () => {
  const filters = ['["payment:lightning"]["payment:lightning"!="no"]'];
  const bar = { type: 'way', id: 3, center: { lat: 50.05, lon: 14.45 }, tags: { name: 'Bar' } };

  it('writes a query for each filter, in two boxes across the antimeridian', () => {
    expect(overpassQuery(filters, bounds)).toBe(
      '[out:json][timeout:25];(nwr["payment:lightning"]["payment:lightning"!="no"](50,14.4,50.1,14.5););out center tags 2000;'
    );
    expect(overpassQuery(['[a]'], { ...bounds, west: 179, east: -179 })).toContain(
      ',179,50.1,180)'
    );
  });

  it('asks once for views near each other', async () => {
    const fetchFn = vi.fn(async () => jsonAnswer({ elements: [bar] }));
    const source = overpassSource({ filters, overpass: { fetchFn } });
    const first = await source.query(query());
    expect(first.success && first.data[0]).toMatchObject({ id: 'osm:way:3', name: 'Bar' });
    await source.query(query({ bounds: { north: 50.11, south: 50.01, east: 14.51, west: 14.41 } }));
    expect(fetchFn).toHaveBeenCalledTimes(1);
    await source.query(query({ bounds: { north: 48.1, south: 48, east: 16.5, west: 16.4 } }));
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('asks the app’s own server instead', async () => {
    const fetchFn = vi.fn(async (_url: string) => jsonAnswer({ elements: [bar] }));
    const source = overpassSource({
      filters,
      proxyUrl: '/api/btc-places',
      overpass: { fetchFn: fetchFn as unknown as typeof fetch },
    });
    expect((await source.query(query())).success).toBe(true);
    expect(fetchFn.mock.calls[0]?.[0]).toMatch(/^\/api\/btc-places\?north=50\.13&south=49\.97/);
  });

  it('names a place in the reader’s language, and only links the web', () => {
    const tags = {
      name: '東京',
      'name:cs': 'Tokio',
      website: 'javascript:x',
      amenity: 'fast_food',
    };
    const element = { type: 'node', id: 1, lat: 1, lon: 2, tags } as const;
    expect(osmToItem(element, 'cs-CZ')).toMatchObject({ name: 'Tokio', category: 'fast food' });
    expect(osmToItem(element)?.website).toBeUndefined();
    expect(osmToItem({ type: 'way', id: 1 })).toBeUndefined();
  });
});

describe('createAreaCache', () => {
  it('shares a running request, and answers with old data when a new request fails', async () => {
    let now = 0;
    const cached = createAreaCache<number>({ freshMs: 10, staleMs: 100, now: () => now });
    const load = vi.fn(async () => ({ success: true as const, data: 1 }));
    await Promise.all([cached(bounds, load), cached(bounds, load)]);
    expect(load).toHaveBeenCalledTimes(1);
    now = 50;
    const failing = async () => ({ success: false as const, error: new Error('x') });
    expect(await cached(bounds, failing)).toEqual({ success: true, data: 1 });
    now = 200;
    expect((await cached(bounds, failing)).success).toBe(false);
  });
});

describe('listSource', () => {
  it('loads a URL, or fails with why', async () => {
    const fetchFn = vi.fn(async () => jsonAnswer([{ id: 1, name: 'A', lat: 1, lng: 2 }]));
    const source = listSource({ id: 'coffee', url: '/api/venues/coffee', fetchFn });
    expect(source.whole).toBe(true);
    const answer = await source.query(query());
    expect(answer.success && answer.data[0]?.name).toBe('A');
    const down = listSource({ url: '/x', fetchFn: async () => jsonAnswer({}, 500) });
    expect(await down.query(query())).toMatchObject({ success: false });
  });
});
