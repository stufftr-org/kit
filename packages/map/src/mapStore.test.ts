import { afterEach, describe, expect, it, vi } from 'vitest';
import { flush } from './fixtures.testHelpers';
import { setUserMapConfig } from './mapConfig';
import type { MapItem } from './mapItem';
import type { MapSource } from './mapSource';
import { createMapStore, type MapStoreOptions } from './mapStore';
import type { SearchHit, SearchProvider } from './placeSearch';

vi.mock('@stufftr/signer', () => ({ fetchEvents: vi.fn(async () => []) }));

const bounds = { north: 51, south: 49, east: 15, west: 13 };
const view = { lat: 50, lon: 14, zoom: 12 };
const place = (id: string, more: Partial<MapItem> = {}): MapItem => ({
  id,
  name: `Place ${id}`,
  lat: 50,
  lon: 14,
  ...more,
});

const source = (id: string, items: MapItem[], more: Partial<Omit<MapSource, 'query'>> = {}) => ({
  id,
  query: vi.fn(async () => ({ success: true as const, data: items })),
  ...more,
});

const open = (options: MapStoreOptions) => createMapStore({ settleMs: 0, typingMs: 0, ...options });

afterEach(() => setUserMapConfig({}));

describe('createMapStore: sources', () => {
  it('asks lists once and areas after each move, and merges their places', async () => {
    const list = source('list', [place('a', { ids: ['osm:node:1'] })], { whole: true });
    const area = source('area', [place('osm:node:1', { phone: '1' }), place('b')]);
    const store = open({ sources: [list, area] });
    await flush();
    expect(store.get().items).toHaveLength(1);
    expect(area.query).not.toHaveBeenCalled();
    store.moved(view, bounds);
    store.moved(view, bounds);
    await flush(5);
    store.moved(view, bounds);
    await flush(5);
    expect(list.query).toHaveBeenCalledTimes(1);
    expect(area.query).toHaveBeenCalledTimes(2);
    expect(store.get().items.map((i) => i.sources)).toEqual([['list', 'area'], ['area']]);
  });

  it('keeps places when a source fails, says why, and doesn’t hold up others', async () => {
    const flaky = source('flaky', [place('a')]);
    const slow: MapSource = { id: 'slow', query: () => new Promise(() => {}) };
    const store = open({ sources: [slow, flaky] });
    store.moved(view, bounds);
    await flush(5);
    expect(store.get().items).toHaveLength(1);
    expect(store.get().sources.slow?.loading).toBe(true);
    flaky.query.mockRejectedValueOnce(new Error('Too busy'));
    store.reload();
    await flush(5);
    expect(store.get().sources.flaky).toMatchObject({ loading: false, error: 'Too busy' });
    expect(store.get().items).toHaveLength(1);
  });

  it('drops an answer for an area the map has left', async () => {
    const answers: ((items: MapItem[]) => void)[] = [];
    const area: MapSource = {
      id: 'area',
      query: () =>
        new Promise((resolve) => answers.push((data) => resolve({ success: true, data }))),
    };
    const store = open({ sources: [area] });
    store.moved(view, bounds);
    await flush(5);
    store.moved(view, bounds);
    await flush(5);
    answers[1]?.([place('new')]);
    answers[0]?.([place('old')]);
    await flush();
    expect(store.get().items.map((i) => i.id)).toEqual(['new']);
  });

  it('asks a source only when zoomed in enough, and hides one that is switched off', async () => {
    const area = source('area', [place('a')], { minZoom: 13 });
    const store = open({ sources: [area] });
    store.moved(view, bounds);
    await flush(5);
    expect(store.get().sources.area?.zoomIn).toBe(true);
    expect(area.query).not.toHaveBeenCalled();
    store.moved({ ...view, zoom: 13 }, bounds);
    await flush(5);
    expect(store.get().items).toHaveLength(1);
    store.showSource('area', false);
    expect(store.get().items).toHaveLength(0);
    store.showSource('area', true);
    expect(store.get().items).toHaveLength(1);
  });

  it('opens the place a link names once a source has it', async () => {
    const list = source('list', [place('x', { name: 'Old Bar' })], { whole: true });
    const store = open({ sources: [list], link: { view, placeName: 'Old Bar' } });
    expect(store.get().target.view).toEqual(view);
    await flush();
    expect(store.get().selected?.id).toBe('x');
    expect(store.get().target.view.zoom).toBe(16);
    store.select(undefined);
    store.reload();
    await flush();
    expect(store.get().selected).toBeUndefined();
  });

  it('answers nothing more once destroyed', async () => {
    const area = source('area', [place('a')]);
    const store = open({ sources: [area] });
    store.moved(view, bounds);
    store.destroy();
    await flush(5);
    expect(area.query).not.toHaveBeenCalled();
  });
});

describe('createMapStore: search', () => {
  const hit = (item: MapItem, more: Partial<SearchHit> = {}): SearchHit => ({
    kind: 'place',
    item,
    ...more,
  });
  const provider = (id: string, hits: SearchHit[], typed: boolean) => ({
    id,
    asYouType: () => typed,
    search: vi.fn(async () => hits),
  });

  it('asks some searches while typing and the others on Enter', async () => {
    const own = provider('own', [hit(place('a'))], true);
    const osm = provider('osm', [hit(place('osm:node:9'))], false);
    const store = open({ search: [own, osm] });
    store.setQuery('b');
    await flush(5);
    expect(own.search).not.toHaveBeenCalled();
    store.setQuery('bar');
    await flush(5);
    expect(store.get().groups.map((g) => g.id)).toEqual(['own']);
    expect(store.get().canSubmit).toBe(true);
    expect(osm.search).not.toHaveBeenCalled();
    store.submitSearch();
    await flush(5);
    expect(store.get().groups.map((g) => [g.id, g.hits.length])).toEqual([
      ['own', 1],
      ['osm', 1],
    ]);
    expect(store.get().canSubmit).toBe(false);
  });

  it('puts a found place on the map and goes there; an area is only looked at', async () => {
    const store = open({ search: [] });
    await store.pick(hit(place('osm:node:9', { lat: 10 })));
    expect(store.get().items.map((i) => i.id)).toEqual(['osm:node:9']);
    expect(store.get().selected?.id).toBe('osm:node:9');
    expect(store.get().target.view).toEqual({ lat: 10, lon: 14, zoom: 16 });
    store.select(undefined);
    expect(store.get().items).toEqual([]);
    await store.pick(hit(place('city'), { kind: 'area', bounds }));
    expect(store.get().selected).toBeUndefined();
    expect(store.get().target.bounds).toEqual(bounds);
  });

  it('opens a Google result, then its OpenStreetMap place with both ids', async () => {
    const google = place('gplace:X', { ids: ['gplace:X'], offMap: true });
    const osm = place('osm:node:1', { ids: ['osm:node:1', 'gplace:X'] });
    const store = open({ search: [] });
    const picking = store.pick(hit(google, { resolve: async () => osm }));
    expect(store.get().selected?.offMap).toBe(true);
    await picking;
    expect(store.get().selected?.ids).toEqual(expect.arrayContaining(['osm:node:1', 'gplace:X']));
    expect(store.get().selected?.offMap).toBeFalsy();
  });

  it('shows a failed search as failed', async () => {
    const bad: SearchProvider = {
      id: 'osm',
      asYouType: () => true,
      search: async () => {
        throw new Error('HTTP 429');
      },
    };
    const store = open({ search: [bad] });
    store.setQuery('bar');
    await flush(5);
    expect(store.get().groups[0]).toMatchObject({ loading: false, error: 'HTTP 429' });
  });
});
