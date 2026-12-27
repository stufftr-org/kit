// Places saved to lists by their ids, without a wiki page (#472, ADR-0031)
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@stufftr/signer', () => import('./testRelay.testHelpers').then((m) => m.signerMock));

import { decodeGeohash } from '@stufftr/core/helpers/geohash';
import { distinctItems, entityItems, itemFor, parseList, sameItem, withoutItem } from './core';
import { fetchItemPages } from './itemPages';
import { fetchItemInfo } from './itemTitles';
import { addToList, createList, removeFromList } from './lists';
import { relay } from './testRelay.testHelpers';
import type { ListEvent } from './types';

const OSM = 'osm:node:80937';
const OSM_URL = 'https://www.openstreetmap.org/node/80937';
const osm = itemFor(OSM);
const google = itemFor('gcid:1234');
const page = itemFor('30818:pk1:maly-pivo-venue');

const wikiPage: ListEvent & { id: string; sig: string } = {
  id: 'w1',
  sig: 's',
  kind: 30818,
  pubkey: 'pk1',
  created_at: 1,
  content: '',
  tags: [
    ['d', 'maly-pivo-venue'],
    ['title', 'Maly pivo'],
    ['i', OSM],
    ['i', 'gcid:1234'],
    ['i', 'iso3166:SK'],
  ],
};

const list = (tags: string[][]): ListEvent => ({
  kind: 30003,
  pubkey: 'me',
  created_at: 1,
  content: '',
  tags: [['d', 'x'], ...tags],
});

const memory = (names: Record<string, string> = {}) => ({
  names,
  read() {
    return this.names;
  },
  write(next: Record<string, string>) {
    this.names = next;
  },
});

beforeEach(() => {
  relay.reset();
  vi.unstubAllGlobals();
});

describe('what a venue value is saved as', () => {
  const at = { lat: 48.14816, lon: 17.10674, geohash: 'u2s1xy' };

  it('is its page, else its OpenStreetMap id, else its Google id, else its point', () => {
    const wikiEntity = { pubkey: 'pk1', dTag: 'maly-pivo-venue' };
    const both = { ...at, osmType: 'node', osmId: '80937', googleCid: '1234' };
    expect(entityItems({ ...both, wikiEntity })).toEqual([page]);
    expect(entityItems(both)).toEqual([{ tag: 'i', value: OSM, url: OSM_URL }]);
    expect(entityItems({ googleCid: '1234' })).toEqual([
      { tag: 'i', value: 'gcid:1234', url: 'https://maps.google.com/?cid=1234' },
    ]);
    const [point] = entityItems(at);
    expect(point?.value).toMatch(/^geo:u2s1.{5}$/);
    expect(point?.url).toContain('https://www.openstreetmap.org/?mlat=48.14');
  });

  it('is nothing for an area: a short geohash read back from a post', () => {
    expect(entityItems({ geohash: 'u2s1xy', ...decodeGeohash('u2s1xy') })).toEqual([]);
  });
});

describe('places in a list', () => {
  it('reads and writes `i` tags, and leaves the list’s other tags alone', async () => {
    const event = list([
      ['i', OSM, OSM_URL],
      ['r', 'https://example.com'],
      ['i', 'gcid:1234'],
    ]);
    expect(parseList(event)?.items).toEqual([osm, { ...google, url: undefined }]);
    expect(withoutItem(event, osm, 5).tags).toEqual([
      ['d', 'x'],
      ['r', 'https://example.com'],
      ['i', 'gcid:1234'],
    ]);
    const saved = await createList({ title: 'Want to go', items: [osm] });
    expect(saved.success && saved.data.event.tags.at(-1)).toEqual(['i', OSM, OSM_URL]);
  });

  it('are one when a page names both ids; without the page they stay two', async () => {
    expect(sameItem(osm, google)).toBe(false);
    relay.events.push(wikiPage);
    const pages = await fetchItemPages([google]);
    expect(sameItem(osm, google, pages)).toBe(true);
    expect(sameItem(osm, page, pages)).toBe(true);
    // The page stands for its ids; another place stays
    const other = itemFor('osm:node:5');
    expect(distinctItems([osm, other, google, page], pages)).toEqual([page, other]);
    // A country is no id of the place
    expect(sameItem(itemFor('iso3166:SK'), osm, pages)).toBe(false);
  });

  it('aren’t added twice, and are removed together', async () => {
    const created = await createList({ title: 'Want to go', items: [osm] });
    if (!created.success) throw created.error;
    const again = await addToList(created.data, page, { pages: [wikiPage] });
    expect(again.success && again.data.items).toEqual([osm]);
    const both = await addToList(created.data, google);
    if (!both.success) throw both.error;
    expect(both.data.items).toHaveLength(2);
    const removed = await removeFromList(both.data, page, { pages: [wikiPage] });
    expect(removed.success && removed.data.items).toEqual([]);
  });
});

describe('what a place is called', () => {
  it('has the title of its page', async () => {
    relay.events.push(wikiPage);
    const { titles, pages } = await fetchItemInfo([osm], { store: memory() });
    expect(titles.get(OSM)).toBe('Maly pivo');
    expect(pages).toHaveLength(1);
  });

  it('else its name on OpenStreetMap, asked once for all and kept on the device', async () => {
    const answer = [
      { osm_type: 'node', osm_id: 80937, name: 'malý pivo', display_name: 'malý pivo, Bratislava' },
      { osm_type: 'way', osm_id: 7, display_name: 'Fuga, Bratislava' },
    ];
    const fetchFn = vi.fn(async (_url: string) => ({ ok: true, json: async () => answer }));
    vi.stubGlobal('fetch', fetchFn);
    const store = memory();
    const items = [osm, itemFor('osm:way:7'), itemFor('osm:node:404')];
    const { titles } = await fetchItemInfo(items, { store });
    expect(Object.fromEntries(titles)).toEqual({ [OSM]: 'malý pivo', 'osm:way:7': 'Fuga' });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn.mock.calls[0]?.[0]).toContain('osm_ids=N80937%2CW7%2CN404');
    await fetchItemInfo([osm], { store });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('a Google place’s is in its link, a point’s is where it is', async () => {
    const [place] = entityItems({ googlePlaceId: 'ChIJ1', name: 'Fuga & co, Bratislava' });
    if (!place) throw new Error('no item');
    const point = itemFor('geo:u2s1xyz12');
    const { titles } = await fetchItemInfo([place, point, google], { store: memory() });
    expect(titles.get('gplace:ChIJ1')).toBe('Fuga & co');
    expect(titles.get(point.value)).toMatch(/^48\.\d+, 17\.\d+$/);
    expect(titles.has('gcid:1234')).toBe(false);
  });
});
