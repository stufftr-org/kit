/**
 * Starts a worker whose script is on another site (the CDN): browsers only start a worker from
 * the page's own site, so this starts a one-line worker from a `blob:` URL (the page's own) that
 * imports the real one. The CDN must send CORS headers (jsDelivr, unpkg and GitHub Pages do).
 * The split build routes Evolu's workers through it (build.mjs, `split/sync.js`).
 *
 * A shared worker is shared by the tabs that start it from the same URL, and each tab's `blob:`
 * URL is its own, so the tabs find each other's through the names of the locks held (Web Locks).
 * A URL can be used while its tab is open (that tab holds `owned`), or its worker runs (the worker
 * holds `runs`; the browser finds it by its URL). When the browser ends the worker, the tabs left
 * agree on a URL again: the old one is gone if its tab is closed (#1009). Within a page every
 * start gets the same URL: Evolu takes a second shared worker for another build of itself, which
 * then waits for the first (its database never opens) and reloads the tabs not in front (#993).
 */

type WorkerClass<W> = new (url: string | URL, options?: WorkerOptions) => W;

const NAME = 'stufftr:shared-worker:';
const owned = (script: string) => `${NAME}owned ${script} `;
const runs = (script: string) => `${NAME}runs ${script} `;
/** How often a tab looks whether the worker it started runs, until it does */
const LOOK_MS = 500;

/** The browser's own, before Evolu puts its one-tab stand-in there (a worker of the tab alone) */
const NativeSharedWorker: unknown = globalThis.SharedWorker;

const locks = globalThis.navigator?.locks;
const forever = () => new Promise<never>(() => {});

const heldNames = async (): Promise<string[]> =>
  ((await locks?.query().catch(() => undefined))?.held ?? []).flatMap((lock) => lock.name ?? []);

/** The locks held when sync loads Evolu, whose worker starts at once then */
const heldAtStart = await heldNames();

/** The `blob:` URL the open tabs use for `script` */
const blobOfTabs = (script: string, held: string[]): string | undefined => {
  const byPrefix = (prefix: string) =>
    held.find((name) => name.startsWith(prefix))?.slice(prefix.length);
  return byPrefix(runs(script)) ?? byPrefix(owned(script));
};

const blobFor = (code: string): string =>
  // Kept (not revoked): the worker fetches it after this returns, and other tabs reuse it
  URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));

/** A new URL of this tab's; `held` once the other tabs can see it */
function newBlob(script: string): { blob: string; held: Promise<void> } {
  const blob = blobFor(
    `import ${JSON.stringify(script)};
navigator.locks?.request(${JSON.stringify(runs(script))} + location.href, () => new Promise(() => {}));`
  );
  const held = new Promise<void>((resolve) => {
    if (!locks) return resolve();
    void locks.request(owned(script) + blob, () => {
      resolve();
      return forever();
    });
  });
  return { blob, held };
}

/** Whether its tab is still open: one that is closing may hold its lock a moment longer */
const isLoadable = (blob: string): Promise<boolean> =>
  fetch(blob).then(
    (response) => response.ok,
    () => false
  );

/** This page's `blob:` URL of each shared worker */
const own = new Map<string, string>();

/** When the worker of `blob` ends, the tabs agree on the URL the next one starts from, in turn */
async function renewWhenEnded(script: string, blob: string): Promise<void> {
  if (!locks) return;
  const name = runs(script) + blob;
  while (!(await heldNames()).includes(name)) {
    await new Promise((resolve) => setTimeout(resolve, LOOK_MS));
  }
  await locks.request(name, { mode: 'shared' }, () => {});
  await locks.request(`${NAME}choose`, async () => {
    const theirs = blobOfTabs(script, await heldNames());
    if (theirs && (await isLoadable(theirs))) {
      own.set(script, theirs);
      return;
    }
    const next = newBlob(script);
    own.set(script, next.blob);
    await next.held;
  });
  await renewWhenEnded(script, own.get(script) ?? blob);
}

/** The shared worker's URL: this page's, else the one the open tabs use, else a new one */
function sharedBlob(script: string): string {
  const started = own.get(script);
  if (started) return started;
  const blob = blobOfTabs(script, heldAtStart) ?? newBlob(script).blob;
  own.set(script, blob);
  void renewWhenEnded(script, blob);
  return blob;
}

export function crossOriginWorker<W>(Ctor: WorkerClass<W>, url: URL, options?: WorkerOptions): W {
  if (url.origin === location.origin) return new Ctor(url, options);
  const shared = NativeSharedWorker !== undefined && (Ctor as unknown) === NativeSharedWorker;
  return new Ctor(
    shared ? sharedBlob(url.href) : blobFor(`import ${JSON.stringify(url.href)};`),
    options
  );
}
