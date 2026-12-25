/**
 * Files uploaded in dry-run (test) mode (#827): kept on the device instead of sent to a server, under
 * the URL they will have there (Blossom: the server and the file's hash), so a signed test post
 * already links it. What reads files asks here first (`fetchBlob`, `dryRunFile`), so the photo shows
 * in the form, the post and feeds. Publishing the post for real uploads its files before it
 * (`uploadDryRunFilesOf`); removing it from the log, or clearing the log, removes them.
 *
 * The list is in `localStorage` beside the log, the files in IndexedDB (memory without one).
 */

import { listOf, parseStored } from '@stufftr/core/helpers/storedJson';
import { type BlobDescriptor, blobUrl, normalizeServer } from '@stufftr/core/nostr/blossom';
import { getDryRunEntries } from './dryRun';

/** A file kept instead of uploaded */
export interface DryRunFile {
  /** Its URL once uploaded, as test posts link it */
  url: string;
  sha256: string;
  /** The Blossom server it goes to */
  server: string;
  type: string;
  size: number;
  /** Unix seconds */
  keptAt: number;
}

const KEY = 'stufftr:dry-run-files';
const DATABASE = 'stufftr-dry-run-files';
const FILES = 'files';
/** A file no test post links is forgotten after a day: its form was left (s) */
const UNUSED_SECONDS = 24 * 60 * 60;

const now = (): number => Math.floor(Date.now() / 1000);

const isFile = (value: unknown): value is DryRunFile => {
  const file = value as DryRunFile | null;
  return typeof file?.url === 'string' && typeof file.sha256 === 'string';
};

// Module state: the list, loaded on first use, and the files added on this page (by hash)
let list: DryRunFile[] | undefined;
const inMemory = new Map<string, Blob>();

const load = (): DryRunFile[] => {
  try {
    return parseStored(globalThis.localStorage?.getItem(KEY), listOf(isFile), []);
  } catch {
    return []; // Blocked storage
  }
};

const save = (next: DryRunFile[]): void => {
  list = next;
  try {
    if (next.length === 0) globalThis.localStorage?.removeItem(KEY);
    else globalThis.localStorage?.setItem(KEY, JSON.stringify(next));
  } catch {
    // Full or blocked storage: the list stays in memory
  }
};

const files = (): DryRunFile[] => {
  list ??= load();
  return list;
};

const request = <T>(req: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

let database: Promise<IDBDatabase> | undefined;

/** Runs `use` on the store of files; undefined without IndexedDB, or when it fails */
async function stored<T>(
  mode: IDBTransactionMode,
  use: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T | undefined> {
  if (typeof indexedDB === 'undefined') return undefined;
  try {
    if (!database) {
      const open = indexedDB.open(DATABASE, 1);
      open.onupgradeneeded = () => open.result.createObjectStore(FILES);
      database = request(open);
    }
    return await request(use((await database).transaction(FILES, mode).objectStore(FILES)));
  } catch {
    database = undefined;
    return undefined;
  }
}

/** Whether a value (an event, a form) links the file */
const links = (value: unknown, file: DryRunFile): boolean =>
  (typeof value === 'string' ? value : JSON.stringify(value ?? '')).includes(file.url);

const withoutFragment = (url: string): string => url.split('#')[0] ?? url;

const recordOf = (url: string): DryRunFile | undefined => {
  const address = withoutFragment(url);
  return files().find((file) => file.url === address);
};

async function remove(gone: readonly DryRunFile[]): Promise<void> {
  if (gone.length === 0) return;
  const left = files().filter((file) => !gone.includes(file));
  save(left);
  // The same file may be kept for another server
  const used = new Set(left.map((file) => file.sha256));
  for (const sha256 of new Set(gone.map((file) => file.sha256))) {
    if (used.has(sha256)) continue;
    inMemory.delete(sha256);
    await stored('readwrite', (store) => store.delete(sha256));
  }
}

/** Keeps the file instead of uploading it to `server`; answers as the server would */
export async function keepDryRunFile(
  file: Blob,
  server: string,
  sha256: string
): Promise<BlobDescriptor> {
  const logged = getDryRunEntries().map((entry) => entry.event);
  await remove(
    files().filter((f) => f.keptAt < now() - UNUSED_SECONDS && !logged.some((e) => links(e, f)))
  );
  const { type, size } = file;
  const url = blobUrl(server, sha256, type);
  const kept = { url, sha256, server: normalizeServer(server), type, size, keptAt: now() };
  inMemory.set(sha256, file);
  save([kept, ...files().filter((f) => f.url !== url)]);
  await stored('readwrite', (store) => store.put(file, sha256));
  return { url, sha256, size, type };
}

/** Whether a URL is of a file kept in test mode, so nothing is on the server yet */
export const isDryRunFile = (url: string): boolean => recordOf(url) !== undefined;

/** The file kept in test mode under this URL (a fragment doesn't matter) */
export async function dryRunFile(url: string): Promise<Blob | undefined> {
  const file = recordOf(url);
  if (!file) return undefined;
  const kept = inMemory.get(file.sha256);
  if (kept) return kept;
  const found = (await stored('readonly', (store) => store.get(file.sha256))) as Blob | undefined;
  if (found) inMemory.set(file.sha256, found);
  return found;
}

/** The kept files a value (an event, a form) links */
export const dryRunFilesIn = (value: unknown): DryRunFile[] =>
  files().filter((file) => links(value, file));

/** Forgets kept files, e.g. once uploaded */
export const removeDryRunFiles = (gone: readonly DryRunFile[]): Promise<void> => remove(gone);

/** Forgets the files only `removed` linked, of the events `left` in the log */
export const removeFilesOf = (removed: readonly unknown[], left: readonly unknown[]): void => {
  const gone = files().filter(
    (file) => removed.some((e) => links(e, file)) && !left.some((e) => links(e, file))
  );
  void remove(gone);
};

/** Forgets every kept file (the log was cleared) */
export const clearDryRunFiles = (): void => {
  void remove(files());
};
