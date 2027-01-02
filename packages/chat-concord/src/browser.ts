/** @stufftr/chat-concord/browser - Memberships and history kept in IndexedDB, and communities' pictures */

import { Envelopes } from '@applesauce/concord/client';
import { ANY_FILE_SERVERS } from '@stufftr/plugin-media';
import { uploadBlobs } from '@stufftr/signer';
import type { ConcordHistory } from './history';
import type { PictureTools } from './pictures';
import type { ConcordStorage } from './storage';

const VALUES = 'values';

/** The account's memberships on this device; the transport encrypts them first */
export function indexedDbConcordStorage(pubkey: string): ConcordStorage {
  const settled = <R extends IDBRequest>(request: R): Promise<R['result']> =>
    new Promise((done, failed) => {
      request.addEventListener('success', () => done(request.result));
      request.addEventListener('error', () => failed(request.error));
    });
  const open = (): Promise<IDBDatabase> => {
    const opening = indexedDB.open(`stufftr-concord:${pubkey}`, 1);
    opening.onupgradeneeded = () => void opening.result.createObjectStore(VALUES);
    return settled(opening);
  };
  let db: Promise<IDBDatabase> | undefined;
  const ask = async (
    mode: IDBTransactionMode,
    use: (values: IDBObjectStore) => IDBRequest
  ): Promise<unknown> => {
    db ??= open();
    return settled(use((await db).transaction(VALUES, mode).objectStore(VALUES)));
  };
  const change = async (use: (values: IDBObjectStore) => IDBRequest): Promise<void> => {
    await ask('readwrite', use);
  };
  return {
    getItem: async (key) =>
      ((await ask('readonly', (values) => values.get(key))) as string | undefined) ?? null,
    setItem: (key, value) => change((values) => values.put(value, key)),
    removeItem: (key) => change((values) => values.delete(key)),
    clear: () => change((values) => values.clear()),
  };
}

const HISTORY = 'stufftr-concord-history:';

/**
 * What the library read from relays (members, roles, messages), a database per account and community.
 * It empties one when the user leaves. Not encrypted, like the chat's own messages
 */
export const indexedDbConcordHistory: ConcordHistory = {
  database: Envelopes.createIndexedDBEnvelopeDatabaseFactory({ prefix: HISTORY }),
  clear: async (pubkey) => {
    const databases = (await indexedDB.databases?.()) ?? [];
    const names = databases.flatMap(({ name }) =>
      name?.startsWith(HISTORY) && name.includes(pubkey) ? [name] : []
    );
    await Promise.all(
      names.map(
        (name) =>
          new Promise<void>((done, failed) => {
            const request = indexedDB.deleteDatabase(name);
            request.addEventListener('success', () => done());
            request.addEventListener('error', () => failed(request.error));
          })
      )
    );
  },
};

/** As large as a picture is shown, on sharp screens */
const THUMBNAIL = 128;

/** Shows communities' pictures, and uploads new ones */
export const browserPictures: PictureTools = {
  thumbnail: async (picture) => {
    const bitmap = await createImageBitmap(picture);
    const side = Math.min(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = Math.min(side, THUMBNAIL);
    const [x, y] = [(bitmap.width - side) / 2, (bitmap.height - side) / 2];
    canvas.getContext('2d')?.drawImage(bitmap, x, y, side, side, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return canvas.toDataURL('image/webp', 0.85);
  },
  upload: (data, servers, sign) =>
    uploadBlobs(
      [{ data, type: 'application/octet-stream' }],
      servers.length > 0 ? servers : ANY_FILE_SERVERS,
      sign
    ),
};
