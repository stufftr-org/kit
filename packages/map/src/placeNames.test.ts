import { afterEach, describe, expect, it, vi } from 'vitest';
import { googleMapsPlaceUrl } from './placeLinks';
import { placeNames } from './placeNames';

const memory = (names: Record<string, string> = {}) => ({
  names,
  read() {
    return this.names;
  },
  write(next: Record<string, string>) {
    this.names = next;
  },
});

afterEach(() => vi.unstubAllGlobals());

describe('placeNames', () => {
  it('asks OpenStreetMap once for all places and keeps the names on the device', async () => {
    const answer = [
      { osm_type: 'node', osm_id: 80937, name: 'malý pivo', display_name: 'malý pivo, Bratislava' },
      { osm_type: 'way', osm_id: 7, display_name: 'Fuga, Bratislava' },
    ];
    const fetchFn = vi.fn(async (_url: string) => ({ ok: true, json: async () => answer }));
    vi.stubGlobal('fetch', fetchFn);
    const store = memory();
    const places = [{ id: 'osm:node:80937' }, { id: 'osm:way:7' }, { id: 'osm:node:404' }];
    expect(Object.fromEntries(await placeNames(places, store))).toEqual({
      'osm:node:80937': 'malý pivo',
      'osm:way:7': 'Fuga',
    });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn.mock.calls[0]?.[0]).toContain('osm_ids=N80937%2CW7%2CN404');
    await placeNames(places.slice(0, 1), store);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('a Google place’s is in its link, a point’s is where it is', async () => {
    const place = { id: 'gplace:ChIJ1', url: googleMapsPlaceUrl('ChIJ1', 'Fuga & co') };
    const names = await placeNames([place, { id: 'geo:u2s1xyz12' }, { id: 'gcid:1234' }], memory());
    expect(names.get('gplace:ChIJ1')).toBe('Fuga & co');
    expect(names.get('geo:u2s1xyz12')).toMatch(/^48\.\d+, 17\.\d+$/);
    expect(names.has('gcid:1234')).toBe(false);
  });
});
