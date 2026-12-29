/** @stufftr/chat-marmot/browser - Groups kept in IndexedDB, and used by one tab at a time */

import { indexedDBDatabase } from '@internet-privacy/marmot-ts/databases/indexeddb';
import { moveLegacyDatabase } from '@stufftr/local/browser';
import type { KeyValueStore, MarmotStorage } from './storage';

const request = <T>(req: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

const VALUES = 'values';

const openDb = async (name: string): Promise<IDBDatabase> => {
  await moveLegacyDatabase(name);
  const req = indexedDB.open(name, 1);
  req.onupgradeneeded = () => {
    req.result.createObjectStore(VALUES);
  };
  return request(req);
};

/** The account's Marmot groups and keys on this device. Without them its chats can't be read. */
export function indexedDbMarmotStorage(pubkey: string): MarmotStorage {
  const name = `stufftr-marmot:${pubkey}`;
  let db: Promise<IDBDatabase> | undefined;
  const values = async (mode: IDBTransactionMode) => {
    db ??= openDb(name);
    return (await db).transaction(VALUES, mode).objectStore(VALUES);
  };
  const named = <T>(store: string): KeyValueStore<T> => {
    const prefix = `${store}:`;
    const all = IDBKeyRange.bound(prefix, `${prefix}￿`);
    return {
      getItem: async (key) =>
        ((await request((await values('readonly')).get(prefix + key))) as T | undefined) ?? null,
      setItem: async (key, value) => {
        await request((await values('readwrite')).put(value, prefix + key));
        return value;
      },
      removeItem: async (key) => {
        await request((await values('readwrite')).delete(prefix + key));
      },
      clear: async () => {
        await request((await values('readwrite')).delete(all));
      },
      keys: async () =>
        (await request((await values('readonly')).getAllKeys(all))).map((key) =>
          String(key).slice(prefix.length)
        ),
    };
  };
  // Databases of their own beside this one: `<name>:account` and `<name>:group:<id>`
  return Object.assign(named, { database: indexedDBDatabase({ prefix: name }) });
}

/**
 * Runs `run` in one tab at a time (Web Locks), until the returned function is called; another tab
 * takes over then, or when this one closes
 */
export function oneTab(name: string, run: () => Promise<void>): () => void {
  if (!navigator.locks) {
    void run();
    return () => {};
  }
  const stop = new AbortController();
  const stopped = new Promise<void>((resolve) => {
    stop.signal.addEventListener('abort', () => resolve());
  });
  void navigator.locks
    .request(name, { signal: stop.signal }, async () => {
      await run();
      await stopped;
    })
    .catch(() => undefined); // stopped while it waited
  return () => stop.abort();
}
