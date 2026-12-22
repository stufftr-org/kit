import { memorySettings } from '@stufftr/local';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { indexPins } from './clusters';
import { jsonAnswer } from './fixtures.testHelpers';
import { itemCardUrl } from './google';
import { configureMap, DEFAULT_MAP_CONFIG, mapConfig, setUserMapConfig } from './mapConfig';
import type { MapItem } from './mapItem';
import {
  configOfSettings,
  invalidMapSettings,
  readMapSettings,
  writeMapSettings,
} from './mapSettings';
import { googleProvider, osmProvider, searchItems } from './placeSearch';
import { labelExpression, labelLanguages, showsName } from './tileLabels';

const place = (id: string, more: Partial<MapItem> = {}): MapItem => ({
  id,
  name: id,
  lat: 50,
  lon: 14,
  ...more,
});
const request = (text: string) => ({ text, items: [], signal: new AbortController().signal });

afterEach(() => {
  vi.unstubAllGlobals();
  setUserMapConfig({});
  configureMap({ googleMapsEmbedKey: undefined, nominatimUrl: undefined });
});

describe('searches', () => {
  it('finds the map’s places without accents, the name first', () => {
    const items = [
      place('1', { name: 'Bar', description: 'near Café Louvre' }),
      place('2', { name: 'Café Louvre' }),
      place('3', { name: 'Other' }),
    ];
    expect(searchItems(items, 'cafe louvre').map((i) => i.id)).toEqual(['2', '1']);
    expect(searchItems(items, ' ')).toEqual([]);
  });

  it('asks the configured Nominatim; a city is an area, a bar a place', async () => {
    configureMap({ nominatimUrl: 'https://osm.example/' });
    const base = { lat: '50', lon: '14', osm_type: 'node', osm_id: 1 };
    const fetchFn = vi.fn(async (_url: string) =>
      jsonAnswer([
        { ...base, class: 'amenity', type: 'bar', display_name: 'Bar, Prague' },
        {
          ...base,
          class: 'boundary',
          type: 'administrative',
          display_name: 'Prague, Czechia',
          boundingbox: ['49.9', '50.2', '14.2', '14.7'],
        },
      ])
    );
    vi.stubGlobal('fetch', fetchFn);
    const hits = await osmProvider().search({ ...request('bar'), near: { lat: 50, lon: 14 } });
    expect(fetchFn.mock.calls[0]?.[0]).toMatch(/^https:\/\/osm\.example\/search\?/);
    expect(hits.map((h) => h.kind)).toEqual(['place', 'area']);
    expect(hits[1]?.bounds).toEqual({ south: 49.9, north: 50.2, west: 14.2, east: 14.7 });
    expect(osmProvider().asYouType()).toBe(false);
  });

  it('asks Google only when it is on and there is a key', async () => {
    const fetchFn = vi.fn(async () =>
      jsonAnswer({
        places: [
          { id: 'ChIJ1', displayName: { text: 'Bar' }, location: { latitude: 1, longitude: 2 } },
        ],
      })
    );
    vi.stubGlobal('fetch', fetchFn);
    expect(googleProvider().enabled?.()).toBe(false);
    expect(await googleProvider().search(request('bar'))).toEqual([]);
    expect(fetchFn).not.toHaveBeenCalled();
    setUserMapConfig(configOfSettings({ googleApiKey: 'KEY', googleSearch: 'session' }));
    expect(googleProvider().enabled?.()).toBe(true);
    const [hit] = await googleProvider().search(request('bar'));
    expect(hit?.item).toMatchObject({ ids: ['gplace:ChIJ1'], offMap: true });
  });
});

describe('settings', () => {
  it('keeps the user’s over the page’s, and goes back when they are emptied', async () => {
    const store = memorySettings();
    configureMap({ nominatimUrl: 'https://page.example' });
    await writeMapSettings(store, {
      nominatimUrl: ' https://mine.example ',
      tilesUrl: 'https://t.example/{z}/{x}/{y}.png',
      googleSearch: 'session',
    });
    const read = await readMapSettings(store);
    expect(read.googleSearch).toBeUndefined();
    setUserMapConfig(configOfSettings(read));
    expect(mapConfig()).toMatchObject({
      nominatimUrl: 'https://mine.example',
      tiles: { url: 'https://t.example/{z}/{x}/{y}.png' },
      overpassUrls: DEFAULT_MAP_CONFIG.overpassUrls,
    });
    await writeMapSettings(store, {});
    setUserMapConfig(configOfSettings(await readMapSettings(store)));
    expect(mapConfig().nominatimUrl).toBe('https://page.example');
  });

  it('leaves out what isn’t an address', () => {
    const settings = { nominatimUrl: 'javascript:x', overpassUrl: 'nope' };
    expect(invalidMapSettings(settings)).toEqual(['nominatimUrl', 'overpassUrl']);
    expect(configOfSettings(settings)).toEqual({});
  });

  it('shows Google’s card only with a key and for a place Google knows', () => {
    const known = place('a', { name: 'Bar', ids: ['gcid:1'] });
    expect(itemCardUrl(known)).toBeUndefined();
    configureMap({ googleMapsEmbedKey: 'K' });
    expect(itemCardUrl(known)).toContain('q=Bar');
    expect(itemCardUrl(place('b', { ids: ['gplace:X'] }))).toContain('q=place_id%3AX');
    expect(itemCardUrl(place('c'))).toBeUndefined();
  });
});

describe('pins', () => {
  const near = Array.from({ length: 10 }, (_, i) => place(`p${i}`, { lat: 50 + i * 0.0001 }));
  const bounds = { north: 51, south: 49, east: 15, west: 13 };

  it('joins places near each other until zoom 14', () => {
    const pins = indexPins(near);
    expect(pins(bounds, 10)).toMatchObject([{ kind: 'cluster', count: 10 }]);
    expect(pins(bounds, 14)).toHaveLength(10);
    expect(indexPins(near, false)(bounds, 5)).toHaveLength(10);
  });

  it('gives only what is in view, and never a place that may not be drawn', () => {
    const pins = indexPins([place('in'), place('out', { lat: 0 }), place('g', { offMap: true })]);
    expect(pins(bounds, 15).map((p) => p.key)).toEqual(['item::in']);
  });
});

describe('labels', () => {
  it('takes the reader’s language, then Latin script', () => {
    expect(labelLanguages('pt-BR')).toEqual(['pt']);
    expect(labelLanguages('zh-TW')).toEqual(['zh-Hant', 'zh']);
    expect(labelLanguages(undefined)).toEqual([]);
    expect(labelExpression('cs').slice(0, 3)).toEqual([
      'coalesce',
      ['get', 'name:cs'],
      ['get', 'name:latin'],
    ]);
    expect(showsName(['get', 'name_en'])).toBe(true);
    expect(showsName(['to-string', ['get', 'ref']])).toBe(false);
  });
});
