/**
 * Whether Evolu's worker still runs (#1009). A browser can end it while its tabs stay open (Android
 * does in the background), and nothing tells them: what they write from then on is lost. The
 * worker holds a lock while it runs, so a tab that waits for that lock hears when it ends.
 */

/** Evolu's names (`Shared.js`, `Shared.worker.js`): check them when Evolu's version changes */
const WORKER_LOCK = 'evolu-leaderlock-tab';
/** Held by the one tab that syncs where there's no `SharedWorker` */
const ONE_TAB_LOCK = 'evolu-one-tab-sharedworker-polyfill';

/** Before a worker is started again: the tabs that share it from the CDN agree on its URL first */
const REOPEN_AFTER_MS = 300;

/** Calls `onFree` once nobody holds the lock `name`; returns the stop */
function whenFree(name: string, onFree: () => void): () => void {
  const stop = new AbortController();
  globalThis.navigator?.locks
    ?.request(name, { mode: 'shared', signal: stop.signal }, () => {
      if (!stop.signal.aborted) setTimeout(onFree, REOPEN_AFTER_MS);
    })
    .catch(() => {});
  return () => stop.abort();
}

/** Calls `onEnd` when the running worker (the database is open) ends */
export const onWorkerEnd = (onEnd: () => void): (() => void) => whenFree(WORKER_LOCK, onEnd);

/** Calls `onClosed` when the other tab, the one that syncs without `SharedWorker`, is closed */
export const onOtherTabClosed = (onClosed: () => void): (() => void) =>
  whenFree(ONE_TAB_LOCK, onClosed);
