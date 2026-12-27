/**
 * The app's settings. Those that sync (`SYNCED_SETTINGS`: the cities) go
 * through sync's settings, read once at start (`loadStore`) and kept here for the pages, which
 * read them as they render; the others stay in this browser (localStorage, which can be missing
 * or blocked in private windows). The AI's are kept in sync's settings by `@stufftr/ai`.
 */

import { keepAiKeysIn } from '@stufftr/ai/browser';
import { AI_SETTINGS, SYNCED_SETTINGS, sync } from './sync';

const synced = new Map<string, string>();

const local = {
  get: (key: string): string | null => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key: string, value: string | null): void => {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch {
      // Not remembered
    }
  },
};

const readSynced = async () => {
  for (const key of SYNCED_SETTINGS) {
    const value = await sync.settings.get(key);
    if (typeof value === 'string') synced.set(key, value);
    else synced.delete(key);
  }
};

/**
 * Reads the synced settings before the app renders, moving over those kept in localStorage before
 * they synced (once); later changes from other devices are read as they come
 */
export async function loadStore(): Promise<void> {
  for (const key of SYNCED_SETTINGS) {
    const old = local.get(key);
    if (old !== null && (await sync.settings.get(key)) === undefined) {
      await sync.settings.set(key, old);
    }
    local.set(key, null);
  }
  await readSynced().catch(() => {});
  await keepAiKeysIn(sync.settings, AI_SETTINGS);
  sync.settings.subscribe(() => void readSynced().catch(() => {}));
}

export const store = {
  get: (key: string): string | null =>
    SYNCED_SETTINGS.has(key) ? (synced.get(key) ?? null) : local.get(key),
  set: (key: string, value: string | null): void => {
    if (!SYNCED_SETTINGS.has(key)) {
      local.set(key, value);
      return;
    }
    if (value === null) {
      synced.delete(key);
      void sync.settings.remove(key);
    } else {
      synced.set(key, value);
      void sync.settings.set(key, value);
    }
  },
};
