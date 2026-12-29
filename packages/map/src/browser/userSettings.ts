/**
 * @stufftr/map/browser - The user's own servers and key, on this device unless the app gives another
 * store (e.g. a synced one), applied to every map on the page
 */

import { localStorageSettings, registerStores, type SettingsStore } from '@stufftr/local';
import { setUserMapConfig } from '../mapConfig';
import {
  changedMapSettings,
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
const listeners = new Set<(settings: UserMapSettings) => void>();

const use = (settings: UserMapSettings): void => {
  current = settings;
  setUserMapConfig(configOfSettings(current));
  for (const listener of [...listeners]) listener(current);
};

const read = async (from: SettingsStore): Promise<void> => {
  const kept = await readMapSettings(from);
  if (from !== store) return;
  const session = current.googleSearch === 'session' ? { googleSearch: 'session' as const } : {};
  use({ ...kept, ...session });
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

/**
 * Calls `listener` with the settings now and whenever they change: a synced store has them only
 * once it is open, and another device may change them. Returns the stop
 */
export function followMapSettings(listener: (settings: UserMapSettings) => void): () => void {
  listeners.add(listener);
  void loadMapSettings().then(() => listeners.has(listener) && listener(current));
  return () => {
    listeners.delete(listener);
  };
}

/** Keeps what the user changed (an empty value: removed); the other settings stay as they are */
export async function saveMapSettings(change: UserMapSettings): Promise<void> {
  await loadMapSettings();
  const next = splitMapKeys({ ...current, ...change });
  use(next);
  if (store) await writeMapSettings(store, next, changedMapSettings(change));
}
