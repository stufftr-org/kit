/** @stufftr/chat-concord/browser - Memberships kept in IndexedDB, and communities' pictures */

import { ANY_FILE_SERVERS } from '@stufftr/chat/browser';
import { uploadBlobs } from '@stufftr/signer';
import type { PictureTools } from './pictures';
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
