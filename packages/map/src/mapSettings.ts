/**
 * @stufftr/map - The user's own servers and Google key, kept in their settings
 *
 * Any `SettingsStore` of `@stufftr/local` keeps them: this device's (`localStorageSettings`) or a
 * synced one, where the key travels encrypted. Never published. What the user leaves empty is the
 * page's.
 */

import type { SettingsStore } from '@stufftr/local';
import type { MapConfig } from './mapConfig';

const isWebUrl = (url: string): boolean => /^https?:\/\//i.test(url) && URL.canParse(url);

export interface UserMapSettings {
  /** A MapLibre style, or image tiles with `{z}`, `{x}` and `{y}` */
  tilesUrl?: string;
  nominatimUrl?: string;
  overpassUrl?: string;
  /** Google Maps API key (Places API, Maps Embed API) */
  googleApiKey?: string;
  /** Ask Google in searches: until the page closes, or always */
  googleSearch?: 'off' | 'session' | 'always';
}

/** The settings' names in the store (`looksSecret` of `@stufftr/local` knows the key's) */
export const MAP_SETTING = {
  tilesUrl: 'map-tiles-url',
  nominatimUrl: 'map-nominatim-url',
  overpassUrl: 'map-overpass-url',
  googleApiKey: 'map-google-api-key',
  googleSearch: 'map-google-search',
} as const satisfies Record<keyof UserMapSettings, string>;

const names = Object.keys(MAP_SETTING) as (keyof UserMapSettings)[];

/** The settings that aren't a usable address, e.g. to mark their fields */
export const invalidMapSettings = (settings: UserMapSettings): (keyof UserMapSettings)[] =>
  (['tilesUrl', 'nominatimUrl', 'overpassUrl'] as const).filter((name) => {
    const url = settings[name]?.trim();
    return url ? !isWebUrl(url.replace(/[{}]/g, '')) : false;
  });

export async function readMapSettings(store: SettingsStore): Promise<UserMapSettings> {
  const read = await Promise.all(
    names.map(async (name) => [name, await store.get(MAP_SETTING[name]).catch(() => undefined)])
  );
  return Object.fromEntries(read.filter(([, value]) => typeof value === 'string' && value !== ''));
}

/** Keeps the settings; "this session" isn't kept, so it ends with the page */
export async function writeMapSettings(
  store: SettingsStore,
  settings: UserMapSettings
): Promise<void> {
  for (const name of names) {
    const value = settings[name]?.trim();
    const keep = value && value !== 'session' && value !== 'off';
    if (keep) await store.set(MAP_SETTING[name], value);
    else await store.remove(MAP_SETTING[name]);
  }
}

/** The settings as `setUserMapConfig` takes them; addresses that aren't any are left out */
export function configOfSettings(settings: UserMapSettings): Partial<MapConfig> {
  const bad = invalidMapSettings(settings);
  const url = (name: 'tilesUrl' | 'nominatimUrl' | 'overpassUrl'): string | undefined =>
    bad.includes(name) ? undefined : settings[name]?.trim() || undefined;
  const tiles = url('tilesUrl');
  const nominatimUrl = url('nominatimUrl');
  const overpassUrl = url('overpassUrl');
  const key = settings.googleApiKey?.trim();
  const google = settings.googleSearch;
  return {
    ...(tiles ? { tiles: tiles.includes('{z}') ? { url: tiles } : { style: tiles } } : {}),
    ...(nominatimUrl ? { nominatimUrl } : {}),
    ...(overpassUrl ? { overpassUrls: [overpassUrl] } : {}),
    ...(key ? { googleMapsEmbedKey: key, getGooglePlacesKey: async () => key } : {}),
    ...(google ? { googleSearch: google !== 'off' } : {}),
  };
}
