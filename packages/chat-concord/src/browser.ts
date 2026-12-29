/** @stufftr/chat-concord/browser - Memberships kept in IndexedDB, and communities' pictures */

import { ANY_FILE_SERVERS } from '@stufftr/plugin-media';
import { uploadBlobs } from '@stufftr/signer';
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
