/**
 * @stufftr/local/web - The browser's outbox and running it
 *
 * `browserOutbox()` is the page's one outbox, in IndexedDB, with the jobs packages register
 * (`registerOutboxJobs`, e.g. plugin-media's upload). `startOutboxRunner` sends what's due:
 * timed posts at their time, files on wifi where the browser can tell, when the app opens,
 * comes online or the connection changes.
 */

import { createRegistry } from '@stufftr/core/helpers/registry';
import { getPublicKey, knownPublicKey, onKnownPublicKeyChange } from '@stufftr/signer';
import type { DeferredUpload } from '../deferred';
import type { OutboxItem, OutboxUpload, RunConditions } from '../item';
import { createOutbox, type Outbox, type OutboxJobs, type OutboxLock } from '../outbox';
import { onSpacesChange, openSpaceIds, spaceSender } from '../private/spaces';
import { combineStorage, type OutboxItemStore } from '../storage';
import { connectionConditions, onConnectionChange } from './connection';
import { deviceId, OUTBOX_CHANGED_EVENT } from './device';
import { indexedDbStorage, requestPersistentStorage } from './indexedDb';

// Module state: the jobs packages registered, by name
const jobs = createRegistry<{ id: string; job: OutboxJobs[keyof OutboxJobs] }>();

/**
 * Adds jobs to the browser outbox, e.g. the upload (plugin-media); a later job with the same name
 * replaces it. Returns the function that removes them
 */
export function registerOutboxJobs(more: OutboxJobs): () => void {
  const undo = Object.entries(more).map(([id, job]) => jobs.register({ id, job }));
  return () => {
    for (const fn of undo) fn();
  };
}

const registeredJobs = (): OutboxJobs => ({
  space: spaceSender,
  ...(Object.fromEntries(jobs.list().map(({ id, job }) => [id, job])) as OutboxJobs),
});

/**
 * What this page knows for running items: the connection, this device, and the private spaces open
 * here
 */
export const outboxConditions = (): RunConditions => ({
  ...connectionConditions(),
  device: deviceId(),
  spaces: openSpaceIds(),
});

// Module state: files uploaded for a post that isn't published yet, so trying again sends none twice.
// By the waiting file: the same photo in another post is encrypted with another key
const uploadedNow = {
  plain: new WeakMap<Blob, Promise<string>>(),
  encrypted: new WeakMap<Blob, Promise<string>>(),
};

/**
 * Uploads waiting files now, with the outbox's upload job, for a post that is published at once: in a
 * private space (`encrypt`), or whose files only waited for that (`atPublish`). Resolves with the
 * uploads and their URLs (`uploadedUrl`, for `withUploadedUrls`); rejects when one failed
 */
export async function uploadWaitingNow(
  waiting: readonly DeferredUpload[],
  { encrypt = false }: { encrypt?: boolean } = {}
): Promise<OutboxUpload[]> {
  const started = encrypt ? uploadedNow.encrypted : uploadedNow.plain;
  const done: OutboxUpload[] = [];
  for (const { upload, file } of waiting) {
    const job = registeredJobs().upload;
    if (!job) throw new Error('No upload job');
    const running =
      started.get(file) ?? job(upload, file, { encrypt }).then((url) => url ?? upload.url);
    started.set(file, running);
    const uploadedUrl = await running.catch((error: unknown) => {
      started.delete(file);
      throw error;
    });
    done.push({ ...upload, uploadedUrl });
  }
  return done;
}

/**
 * The outbox lock of the browser's tabs (Web Locks, one per item); undefined where the browser
 * has none (the outbox then runs without one, as before)
 */
export function webLock(): OutboxLock | undefined {
  const locks = globalThis.navigator?.locks;
  if (!locks) return undefined;
  return async (id, { takeOver, onLost }, run) => {
    let done = false;
    const options: LockOptions = takeOver ? { steal: true } : { ifAvailable: true };
    try {
      await locks.request(`stufftr-outbox:${id}`, options, async (held) => {
        if (!held) return;
        try {
          await run();
        } finally {
          done = true;
        }
      });
    } catch (error) {
      // Another tab took it over (`steal`): this run stops
      if (done) throw error;
      onLost();
    }
  };
}

let outbox: Outbox | undefined;

let itemStore: OutboxItemStore | undefined;

const changeListeners = new Set<() => void>();

/**
 * Keeps the browser outbox's items elsewhere (e.g. synced between devices); its files stay in
 * IndexedDB. Call before the outbox is first used
 */
export function setBrowserOutboxItems(store: OutboxItemStore): void {
  if (outbox) throw new Error('The browser outbox is in use already');
  itemStore = store;
}

/** The page's outbox, in IndexedDB (items elsewhere with `setBrowserOutboxItems`) */
export function browserOutbox(): Outbox {
  if (!outbox) {
    const local = indexedDbStorage();
    const box = createOutbox(itemStore ? combineStorage(itemStore, local) : local, registeredJobs, {
      lock: webLock(),
    });
    box.subscribe(() => {
      for (const listener of changeListeners) listener();
    });
    outbox = {
      ...box,
      // Items synced from another device too, or read only now that sync is ready
      subscribe: (listener) => {
        const stop = box.subscribe(listener);
        const elsewhere = () => listener({ type: 'elsewhere' });
        globalThis.addEventListener?.(OUTBOX_CHANGED_EVENT, elsewhere);
        return () => {
          stop();
          globalThis.removeEventListener?.(OUTBOX_CHANGED_EVENT, elsewhere);
        };
      },
    };
    void requestPersistentStorage();
  }
  return outbox;
}

export interface OutboxRunnerOptions {
  /** Whose items; default the signer's pubkey, read at each run */
  pubkey?: string;
  /** How often to look for due items (timed posts), ms; default 30 s */
  intervalMs?: number;
  /**
   * False: never asks the signer who the user is. While the page doesn't know it, what is signed
   * already is sent, whoever left it on this device; the rest waits
   */
  asks?: boolean;
}

const isWaiting = ({ state }: OutboxItem): boolean =>
  !['draft', 'failed', 'published'].includes(state);

/** Runs what waits without asking the signer who the user is */
async function runQuietly(box: Outbox): Promise<void> {
  const known = knownPublicKey();
  const owners = known ? [known] : new Set((await box.list()).map(({ pubkey }) => pubkey));
  for (const owner of owners) {
    await box.runAll(owner, { ...outboxConditions(), signer: known !== undefined });
  }
}

/**
 * Runs the outbox's due items now, every `intervalMs`, when the browser comes online, when the
 * connection changes and when a private space opens; returns the function that stops it
 */
export function startOutboxRunner(
  box: Outbox = browserOutbox(),
  { pubkey, intervalMs = 30_000, asks = true }: OutboxRunnerOptions = {}
): () => void {
  let running = false;
  const tick = async () => {
    if (running || globalThis.navigator?.onLine === false) return;
    running = true;
    try {
      if (!asks && !pubkey) return await runQuietly(box);
      const owner = pubkey ?? (await getPublicKey().catch(() => undefined));
      if (owner) await box.runAll(owner, outboxConditions());
    } finally {
      running = false;
    }
  };
  const run = () => void tick();
  run();
  const timer = setInterval(run, intervalMs);
  globalThis.addEventListener?.('online', run);
  const stopConnection = onConnectionChange(run);
  // Posts for a private space wait until it is open
  const stopSpaces = onSpacesChange(run);
  return () => {
    clearInterval(timer);
    stopSpaces();
    globalThis.removeEventListener?.('online', run);
    stopConnection();
  };
}

// Module state: the page's runner, started once, and the one of a page that only shows posts
let pageRunnerStarted = false;
let stopQuiet: (() => void) | undefined;

/**
 * Starts the browser outbox's runner once per page (the queue element and the composer call it);
 * apps call it at start so timed posts and waiting uploads go even before either is shown
 */
export function ensureOutboxRunner(): void {
  if (pageRunnerStarted) return;
  pageRunnerStarted = true;
  stopQuiet?.();
  startOutboxRunner(browserOutbox());
}

/**
 * The outbox's items without making the page's outbox: sync may still set where they are kept
 * (`setBrowserOutboxItems`)
 */
export const outboxItems = async (pubkey?: string): Promise<OutboxItem[]> =>
  outbox?.list(pubkey) ?? (itemStore ?? indexedDbStorage()).items(pubkey);

/** Calls `listener` when an item changes, here or by sync; as `outboxItems`, makes no outbox */
export function onOutboxItemsChange(listener: () => void): () => void {
  changeListeners.add(listener);
  globalThis.addEventListener?.(OUTBOX_CHANGED_EVENT, listener);
  return () => {
    changeListeners.delete(listener);
    globalThis.removeEventListener?.(OUTBOX_CHANGED_EVENT, listener);
  };
}

const hasWaiting = async (): Promise<boolean> =>
  (await outboxItems(knownPublicKey())).some(isWaiting);

// Module state: looked for once per page
let isLooking = false;

/**
 * Runs the outbox when a post waits, from an earlier visit or another device; with nothing waiting,
 * nothing starts. It never asks the signer who the user is (`asks: false` of `startOutboxRunner`).
 * `prepare` loads what sending needs (the jobs) first; when it resolves with false, nothing starts
 */
export function runOutboxWhenWaiting(prepare: () => Promise<boolean>): void {
  if (isLooking) return;
  isLooking = true;
  const isRunning = () => pageRunnerStarted || stopQuiet !== undefined;
  const look = async (): Promise<void> => {
    if (isRunning() || !(await hasWaiting()) || !(await prepare()) || isRunning()) return;
    stopQuiet = startOutboxRunner(browserOutbox(), { asks: false });
  };
  const run = () => void look().catch(() => undefined);
  run();
  onKnownPublicKeyChange(run);
  globalThis.addEventListener?.(OUTBOX_CHANGED_EVENT, run);
}
