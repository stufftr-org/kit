/**
 * Starts a worker whose script is on another site (the CDN): browsers only start a worker from
 * the page's own site, so this starts a one-line worker from a `blob:` URL (the page's own) that
 * imports the real one. The CDN must send CORS headers (jsDelivr, unpkg and GitHub Pages do).
 * The split build routes Evolu's workers through it (build.mjs, `split/sync.js`).
 *
 * A shared worker is shared by the tabs that start it from the same URL, and each tab's `blob:`
 * URL is its own. So the first tab keeps its URL in localStorage and the next tabs start the
 * worker from it (the browser finds the running worker by its URL, also once the first tab
 * closed). Each tab holds a lock named after it while open: a URL whose lock nobody holds is
 * from tabs that all closed (its worker ended), and a new one is made. Within a page every start
 * gets the same URL: Evolu takes a second shared worker for another build of itself, which then
 * waits for the first (its database never opens) and reloads the tabs not in front (#993).
 */

type WorkerClass<W> = new (url: string | URL, options?: WorkerOptions) => W;

const KEY = 'stufftr:shared-worker:';

const blobFor = (url: URL): string =>
  // Kept (not revoked): the worker fetches it after this returns, and other tabs reuse it
  URL.createObjectURL(
    new Blob([`import ${JSON.stringify(url.href)};`], { type: 'text/javascript' })
  );

const lockName = (url: URL, blob: string) => `${KEY}${url.href} ${blob}`;

/** The locks held now, by any tab of this site (read once, when sync loads Evolu) */
const held = new Set(
  ((await navigator.locks?.query().catch(() => undefined))?.held ?? []).map((lock) => lock.name)
);

const readStored = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

/** This page's `blob:` URL of each shared worker */
const own = new Map<string, string>();

/** The shared worker's `blob:` URL: this page's, else the one the open tabs use, else a new one */
function sharedBlob(url: URL): string {
  const started = own.get(url.href);
  if (started) return started;
  const key = KEY + url.href;
  const stored = readStored(key);
  const blob = stored && held.has(lockName(url, stored)) ? stored : blobFor(url);
  own.set(url.href, blob);
  try {
    localStorage.setItem(key, blob);
  } catch {
    // without storage, each tab has its own worker (one tab syncs at a time)
  }
  void navigator.locks?.request(
    lockName(url, blob),
    { mode: 'shared' },
    () => new Promise(() => {})
  );
  return blob;
}

export function crossOriginWorker<W>(Ctor: WorkerClass<W>, url: URL, options?: WorkerOptions): W {
  if (url.origin === location.origin) return new Ctor(url, options);
  const shared = typeof SharedWorker !== 'undefined' && (Ctor as unknown) === SharedWorker;
  return new Ctor(shared ? sharedBlob(url) : blobFor(url), options);
}
