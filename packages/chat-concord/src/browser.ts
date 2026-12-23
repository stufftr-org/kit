/** @stufftr/chat-concord/browser - Memberships kept in IndexedDB */

import type { ConcordStorage } from './storage';

const VALUES = 'values';

const request = <T>(req: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

const openDb = (name: string): Promise<IDBDatabase> => {
  const req = indexedDB.open(name, 1);
  req.onupgradeneeded = () => {
    req.result.createObjectStore(VALUES);
  };
  return request(req);
};

/** The account's memberships on this device; the transport encrypts them first */
export function indexedDbConcordStorage(pubkey: string): ConcordStorage {
  let db: Promise<IDBDatabase> | undefined;
  const values = async (mode: IDBTransactionMode) => {
    db ??= openDb(`stufftr-concord:${pubkey}`);
    return (await db).transaction(VALUES, mode).objectStore(VALUES);
  };
  return {
    getItem: async (key) =>
      ((await request((await values('readonly')).get(key))) as string | undefined) ?? null,
    setItem: async (key, value) => {
      await request((await values('readwrite')).put(value, key));
    },
    removeItem: async (key) => {
      await request((await values('readwrite')).delete(key));
    },
    clear: async () => {
      await request((await values('readwrite')).clear());
    },
  };
}
