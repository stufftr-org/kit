import { storesProblems } from '@stufftr/core/helpers/stores';
import { memorySettings } from '@stufftr/local';
import { describe, expect, it } from 'vitest';
import {
  configOfSettings,
  invalidMapSettings,
  MAP_STORES,
  readMapSettings,
  splitMapKeys,
  writeMapSettings,
} from './mapSettings';

const pasted = 'https://tiles.example/{z}/{x}/{y}.png?key=a%2Bb&lang=en';
const split = {
  tilesUrl: 'https://tiles.example/{z}/{x}/{y}.png?key={key}&lang=en',
  tilesKey: 'a+b',
};

describe('keys in a map address (#923)', () => {
  it('are taken out of what is pasted, and filled in when the address is used', () => {
    expect(splitMapKeys({ tilesUrl: pasted })).toEqual(split);
    expect(splitMapKeys(split)).toEqual(split);
    expect(configOfSettings(split)).toEqual({ tiles: { url: pasted } });
  });

  it('are kept apart, also those an address was kept with before', async () => {
    const store = memorySettings();
    await writeMapSettings(store, { tilesUrl: pasted });
    expect(await store.all()).toEqual({
      'map-tiles-url': split.tilesUrl,
      'map-tiles-key': split.tilesKey,
    });
    await store.set('map-tiles-url', pasted);
    expect(await readMapSettings(store)).toEqual(split);
    expect(await store.get('map-tiles-url')).toBe(split.tilesUrl);
  });

  it('are asked for when an address needs one', () => {
    const settings = { tilesUrl: split.tilesUrl };
    expect(invalidMapSettings(settings)).toEqual(['tilesKey']);
    expect(configOfSettings(settings)).toEqual({});
  });

  it('have a place of their own, only maps read', () => {
    expect(storesProblems(MAP_STORES.stores)).toEqual([]);
    expect(MAP_STORES.setting?.('map-tiles-key')).toEqual({
      path: 'services/map/tiles',
      data: 'key',
    });
    expect(MAP_STORES.setting?.('map-google-search')?.data).toBe('service');
  });
});
