/**
 * @stufftr/map - The user's own servers and Google key, kept in their settings
 *
 * Any `SettingsStore` of `@stufftr/local` keeps them: this device's (`localStorageSettings`) or a
 * synced one, where the key travels encrypted. Never published. What the user leaves empty is the
 * page's.
 */

import { type StoreData, storePath } from '@stufftr/core/helpers/stores';
import { isWebUrl } from '@stufftr/core/helpers/url';
import type { RegisteredStores, SettingsStore } from '@stufftr/local';
import type { MapConfig } from './mapConfig';

export interface UserMapSettings {
  /**
   * A MapLibre style, or image tiles with `{z}`, `{x}` and `{y}`. An address that needs a key says
   * `{key}` where it goes: the key is kept apart, as a secret (`tilesKey`)
   */
  tilesUrl?: string;
  tilesKey?: string;
  nominatimUrl?: string;
  nominatimKey?: string;
  overpassUrl?: string;
  overpassKey?: string;
  /** Google Maps API key (Places API, Maps Embed API) */
  googleApiKey?: string;
  /** Ask Google in searches: until the page closes, or always */
  googleSearch?: 'off' | 'session' | 'always';
}

/** The settings' names in the store (`looksSecret` of `@stufftr/local` knows the key's) */
export const MAP_SETTING = {
  tilesUrl: 'map-tiles-url',
  tilesKey: 'map-tiles-key',
  nominatimUrl: 'map-nominatim-url',
  nominatimKey: 'map-nominatim-key',
  overpassUrl: 'map-overpass-url',
  overpassKey: 'map-overpass-key',
  googleApiKey: 'map-google-api-key',
  googleSearch: 'map-google-search',
} as const satisfies Record<keyof UserMapSettings, string>;

const names = Object.keys(MAP_SETTING) as (keyof UserMapSettings)[];

/** The addresses, each with the setting of its key */
const KEY_OF = {
  tilesUrl: 'tilesKey',
  nominatimUrl: 'nominatimKey',
  overpassUrl: 'overpassKey',
} as const;
type UrlSetting = keyof typeof KEY_OF;
const URLS = Object.keys(KEY_OF) as UrlSetting[];

/** Where the key goes in an address */
const KEY = '{key}';
/** The keys whose address says `{key}`: only those need a field */
export const mapKeysNeeded = (settings: UserMapSettings): (typeof KEY_OF)[UrlSetting][] =>
  URLS.filter((name) => settings[name]?.includes(KEY)).map((name) => KEY_OF[name]);

const KEY_PARAM = /([?&](?:api[-_]?key|key|access[-_]?token|token)=)([^&#{}]+)/i;
const decoded = (text: string): string => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};

/** Takes keys out of pasted addresses (`?key=abc`): the address keeps `{key}` */
export function splitMapKeys(settings: UserMapSettings): UserMapSettings {
  const next = { ...settings };
  for (const name of URLS) {
    const key = settings[name]?.match(KEY_PARAM)?.[2];
    if (!key) continue;
    next[name] = settings[name]?.replace(KEY_PARAM, `$1${KEY}`);
    next[KEY_OF[name]] = decoded(key);
  }
  return next;
}

const isUrl = (url: string): boolean => isWebUrl(url.replace(/[{}]/g, ''));

/** The settings a change sets: those in it, and the keys taken out of its addresses */
export const changedMapSettings = (change: UserMapSettings): (keyof UserMapSettings)[] =>
  names.filter((name) => name in splitMapKeys(change));

/** The settings that aren't a usable address, or miss its key, e.g. to mark their fields */
export const invalidMapSettings = (settings: UserMapSettings): (keyof UserMapSettings)[] => [
  ...URLS.filter((name) => {
    const url = settings[name]?.trim();
    return url ? !isUrl(url) : false;
  }),
  ...mapKeysNeeded(settings).filter((name) => !settings[name]?.trim()),
];

const service = (label: string, readers: string[], secret = false): StoreData => ({
  label,
  default: 'private',
  max: 'private',
  merge: 'newest',
  readers,
  ...(secret ? { secret } : {}),
});

/** The service each setting is of */
const SERVICE: Record<keyof UserMapSettings, string> = {
  tilesUrl: 'tiles',
  tilesKey: 'tiles',
  nominatimUrl: 'nominatim',
  nominatimKey: 'nominatim',
  overpassUrl: 'overpass',
  overpassKey: 'overpass',
  googleApiKey: 'google',
  googleSearch: 'google',
};

/** The map's services as data the user chooses the place of (ADR-0033), under `services/map` */
export const MAP_STORES: RegisteredStores = {
  id: 'services/map',
  label: 'Maps',
  stores: {
    path: 'services/map/${service}',
    data: {
      service: service('Your map servers', ['components']),
      key: service('Keys for maps', ['StrMap', 'StrMapSettings'], true),
    },
  },
  readerLabels: { StrMap: 'Maps', StrMapSettings: 'Map settings' },
  setting: (setting) => {
    const name = names.find((known) => MAP_SETTING[known] === setting);
    if (!name) return undefined;
    const path = storePath('services/map/${service}', { service: SERVICE[name] });
    return { path, data: name.endsWith('Key') ? 'key' : 'service' };
  },
};

export async function readMapSettings(store: SettingsStore): Promise<UserMapSettings> {
  const read = await Promise.all(
    names.map(async (name) => [name, await store.get(MAP_SETTING[name]).catch(() => undefined)])
  );
  const kept: UserMapSettings = Object.fromEntries(
    read.filter(([, value]) => typeof value === 'string' && value !== '')
  );
  // An address kept with its key in it, from before keys were apart
  const split = splitMapKeys(kept);
  if (URLS.some((name) => split[name] !== kept[name])) await writeMapSettings(store, split);
  return split;
}

/**
 * Keeps the settings, or only those named in `only`, so one not read yet isn't taken for removed;
 * "this session" isn't kept, so it ends with the page
 */
export async function writeMapSettings(
  store: SettingsStore,
  settings: UserMapSettings,
  only: readonly (keyof UserMapSettings)[] = names
): Promise<void> {
  const split = splitMapKeys(settings);
  for (const name of only) {
    const value = split[name]?.trim();
    const keep = value && value !== 'session' && value !== 'off';
    if (keep) await store.set(MAP_SETTING[name], value);
    else await store.remove(MAP_SETTING[name]);
  }
}

/** The settings as `setUserMapConfig` takes them; addresses that aren't any are left out */
export function configOfSettings(settings: UserMapSettings): Partial<MapConfig> {
  const bad = invalidMapSettings(settings);
  const url = (name: UrlSetting): string | undefined =>
    bad.includes(name) || bad.includes(KEY_OF[name])
      ? undefined
      : settings[name]
          ?.trim()
          .replace(KEY, () => encodeURIComponent(settings[KEY_OF[name]]?.trim() ?? '')) ||
        undefined;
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
