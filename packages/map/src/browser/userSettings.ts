/**
 * @stufftr/map/browser - The user's own servers and key, on this device unless the app gives another
 * store (e.g. a synced one), applied to every map on the page
 */

import { localStorageSettings, registerStores, type SettingsStore } from '@stufftr/local';
import { setUserMapConfig } from '../mapConfig';
import {
  configOfSettings,
  MAP_STORES,
  readMapSettings,
  splitMapKeys,
  type UserMapSettings,
  writeMapSettings,
} from '../mapSettings';

// Module state: where they are kept, and the ones in use (with "this session", which isn't kept)
let store: SettingsStore | undefined;
let current: UserMapSettings = {};
let loaded: Promise<void> | undefined;

const read = async (from: SettingsStore): Promise<void> => {
  const kept = await readMapSettings(from);
  if (from !== store) return;
  const session = current.googleSearch === 'session' ? { googleSearch: 'session' as const } : {};
  current = { ...kept, ...session };
  setUserMapConfig(configOfSettings(current));
};

/** Keeps the settings in `next` from now on, and follows changes made on other devices */
export function keepMapSettingsIn(next: SettingsStore): Promise<void> {
  registerStores(MAP_STORES);
  store = next;
  loaded = read(next);
  next.subscribe(() => void read(next));
  return loaded;
}

/** Applies the user's settings, once; maps do it when they are shown */
export const loadMapSettings = (): Promise<void> =>
  loaded ?? keepMapSettingsIn(localStorageSettings());

export const currentMapSettings = async (): Promise<UserMapSettings> => {
  await loadMapSettings();
  return current;
};

export async function saveMapSettings(settings: UserMapSettings): Promise<void> {
  await loadMapSettings();
  current = splitMapKeys(settings);
  setUserMapConfig(configOfSettings(current));
  if (store) await writeMapSettings(store, current);
}
