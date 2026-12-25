/**
 * Settings in a Web Storage (`localStorage` by default): the part of the app's settings that
 * doesn't sync, and the values kept on this device (`DEVICE_KEEPER`). One store for both (#691).
 * Without storage (private mode, a server) they last for the page. Works without a browser.
 */

import { asError, fail, ok } from '@stufftr/core/helpers/result';
import { moveLegacyKeys } from '@stufftr/signer';
import type { SettingsStore, SettingValue } from './settings';

/** The storage `localStorageSettings` uses; `localStorage` fits */
export interface KeepStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem?: (key: string) => void;
  /** The names it holds, for listing (`localStorage` has them through `Object.keys`) */
  readonly length?: number;
  key?: (index: number) => string | null;
}

const browserStorage = (): KeepStorage | undefined => globalThis.localStorage;

/** Every name in `storage` */
function storedNames(storage: KeepStorage): string[] {
  if (storage.key && storage.length !== undefined) {
    return Array.from({ length: storage.length }, (_, i) => storage.key?.(i)).filter(
      (name): name is string => typeof name === 'string'
    );
  }
  return Object.keys(storage);
}

/** Why the storage refused a value, for the user */
function storageProblem(error: unknown): Error {
  const name = (error as { name?: unknown } | null)?.name;
  return name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED'
    ? new Error('This device’s storage for the page is full')
    : asError(error);
}

/**
 * Settings in `storage` (default this browser's `localStorage`) under `prefix`, each as JSON; in
 * private mode, or without storage, they last for the page. A value that isn't JSON throws on
 * `get` (a keeper over it fails as a result) and is left out of `all`
 */
export function localStorageSettings(
  prefix = 'stufftr:setting:',
  storage: () => KeepStorage | undefined = browserStorage
): SettingsStore {
  const memory = new Map<string, SettingValue>();
  const listeners = new Set<() => void>();
  const changed = () => {
    for (const listener of listeners) listener();
  };
  const store = (): KeepStorage | undefined => {
    try {
      if (storage === browserStorage) moveLegacyKeys();
      return storage();
    } catch {
      return undefined;
    }
  };
  const raw = (name: string): string | null | undefined => {
    try {
      const from = store();
      return from ? from.getItem(prefix + name) : undefined;
    } catch {
      return undefined;
    }
  };
  const read = (name: string): SettingValue | undefined => {
    // A value the storage refused: this page's, newer than what's stored
    if (memory.has(name)) return memory.get(name);
    const text = raw(name);
    if (text === undefined) return memory.get(name);
    return text === null ? undefined : (JSON.parse(text) as SettingValue);
  };
  const names = (): string[] => {
    try {
      const from = store();
      if (!from) return [...memory.keys()];
      // Also the values the storage refused, held for this page (review 6472229869)
      const stored = storedNames(from)
        .filter((k) => k.startsWith(prefix))
        .map((k) => k.slice(prefix.length));
      return [...new Set([...stored, ...memory.keys()])];
    } catch {
      return [...memory.keys()];
    }
  };
  return {
    get: async (name) => read(name),
    all: async () => {
      const all: Record<string, SettingValue> = {};
      for (const name of names()) {
        try {
          const value = read(name);
          if (value !== undefined) all[name] = value;
        } catch {
          // not JSON: left out
        }
      }
      return all;
    },
    set: async (name, value) => {
      // Kept in memory for this page when the storage refuses it (full, none), and said so (#705)
      let refused: Error | undefined;
      try {
        const from = store();
        if (!from) throw new Error('This browser keeps no storage for this page');
        from.setItem(prefix + name, JSON.stringify(value));
        memory.delete(name);
      } catch (error) {
        memory.set(name, value);
        refused = storageProblem(error);
      }
      changed();
      return refused ? fail(refused) : ok(undefined);
    },
    remove: async (name) => {
      // The value held for this page goes too (review 6472229869)
      memory.delete(name);
      try {
        store()?.removeItem?.(prefix + name);
      } catch {
        // nothing stored to take out
      }
      changed();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/**
 * Moves the settings under `from` that `move` names to `to`, at once (before anything reads them):
 * e.g. an app's new sync part takes settings it kept on the device. A value already under `to`
 * stays, and the old copy goes
 */
export function moveLocalSettings(from: string, to: string, move: (name: string) => boolean): void {
  try {
    moveLegacyKeys();
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(from) || !move(key.slice(from.length))) continue;
      const value = localStorage.getItem(key);
      const target = to + key.slice(from.length);
      if (value !== null && localStorage.getItem(target) === null) {
        localStorage.setItem(target, value);
      }
      localStorage.removeItem(key);
    }
  } catch {
    // no localStorage (private mode, a server): nothing kept to move
  }
}
