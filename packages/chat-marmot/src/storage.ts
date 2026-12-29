/** Where an account's groups and keys are kept on the device */

import { type MarmotDatabase, memoryDatabase } from '@internet-privacy/marmot-ts';

/** A named store beside marmot-ts' database; values may hold bytes and bigints (structured clone) */
export interface KeyValueStore<T> {
  getItem: (key: string) => Promise<T | null>;
  setItem: (key: string, value: T) => Promise<T>;
  removeItem: (key: string) => Promise<void>;
  clear: () => Promise<void>;
  keys: () => Promise<string[]>;
}

/** One store per name, e.g. `invitations`, and marmot-ts' database */
export interface MarmotStorage {
  <T>(name: string): KeyValueStore<T>;
  /** Groups with their keys and messages, and the device's key packages */
  readonly database: MarmotDatabase;
}

function memoryStore<T>(): KeyValueStore<T> {
  const values = new Map<string, T>();
  return {
    getItem: async (key) => values.get(key) ?? null,
    setItem: async (key, value) => {
      values.set(key, value);
      return value;
    },
    removeItem: async (key) => void values.delete(key),
    clear: async () => values.clear(),
    keys: async () => [...values.keys()],
  };
}

/** For tests: groups are gone when the page closes, and can't be joined again */
export function memoryStorage(): MarmotStorage {
  const stores = new Map<string, unknown>();
  const named = <T>(name: string): KeyValueStore<T> => {
    const store = (stores.get(name) as KeyValueStore<T>) ?? memoryStore<T>();
    stores.set(name, store);
    return store;
  };
  return Object.assign(named, { database: memoryDatabase() });
}
