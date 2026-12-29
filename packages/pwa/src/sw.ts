/**
 * @stufftr/pwa/sw - The service worker's parts (#451, #452). Each is a handler an app's own
 * service worker can use beside its other code (or Workbox); `startServiceWorker` puts them all
 * together for an app that has no service worker of its own. Plain-HTML apps load it from the CDN
 * (`importScripts('…/pwa-sw.js')`, then `StufftrPwa.startServiceWorker(…)`).
 *
 * - App shell: the built files are kept at install, so the app starts offline; pages load from the
 *   network first (fresh when online), the kept start page when offline.
 * - Share target: a share from another app is kept for the page (IndexedDB) and the page opens
 *   with `?share=<id>` (`takeSharedPayload` in `/web`).
 * - Updates: a new version waits until the page says to take over (the "Reload" of
 *   `<str-post-update>`), so nothing reloads under the user.
 * - Notifications: a pressed one brings the app to the front, or opens it.
 * Relays (WebSockets) and other sites' requests never go through it.
 */

import { type NotificationData, notificationClick } from '@stufftr/core/helpers/notificationClick';
import { DEFAULT_SHARE_ACTION } from './manifest';
import { cachePrefix, type PrecachePlan, PWA_MESSAGE } from './precache';
import { parseSharedForm } from './share';
import { putShare } from './shareStore';

/** The parts of a service worker's events this module uses */
export interface ExtendableEventLike extends Event {
  waitUntil(promise: Promise<unknown>): void;
}
export interface FetchEventLike extends ExtendableEventLike {
  readonly request: Request;
  respondWith(response: Response | Promise<Response>): void;
}
interface WindowClientLike {
  readonly url: string;
  focus(): Promise<unknown>;
  postMessage(message: unknown): void;
}
export interface NotificationEventLike extends ExtendableEventLike {
  readonly notification: { readonly data?: unknown; close(): void };
}
interface ServiceWorkerScope {
  registration: { scope: string };
  skipWaiting(): Promise<void>;
  clients: {
    claim(): Promise<void>;
    matchAll(options: {
      type: 'window';
      includeUncontrolled: boolean;
    }): Promise<readonly WindowClientLike[]>;
    openWindow(url: string): Promise<unknown>;
  };
  addEventListener(type: string, listener: (event: never) => void): void;
}

/** A response for the request, or undefined to leave it to the next handler (or the browser) */
export type FetchHandler = (event: FetchEventLike) => Promise<Response> | undefined;

const scope = (): ServiceWorkerScope => globalThis as unknown as ServiceWorkerScope;
const scopeUrl = (): string => scope().registration.scope;
const absolute = (url: string): string => new URL(url, scopeUrl()).href;

/** Keeps the shell's files (at install) */
export async function precache(plan: PrecachePlan): Promise<void> {
  const cache = await caches.open(plan.cacheName);
  await cache.addAll(plan.urls.map((url) => new Request(absolute(url), { cache: 'reload' })));
}

/** The cache names' prefix before the rename (#648) */
const legacyCachePrefix = (app: string): string => `nostr-post-pwa:${app}:`;

/** Deletes this app's caches from older versions and from before the rename (at activation) */
export async function deleteOldCaches(plan: PrecachePlan, app = 'app'): Promise<void> {
  const names = await caches.keys();
  const old = (name: string) =>
    (name.startsWith(cachePrefix(app)) && name !== plan.cacheName) ||
    name.startsWith(legacyCachePrefix(app));
  await Promise.all(names.filter(old).map((name) => caches.delete(name)));
}

/**
 * From the network, kept for offline; from the cache when offline. `revalidate`: past the
 * browser's HTTP cache too (asking the server whether it changed), for files whose name stays
 */
const fromNetwork = async (
  request: Request,
  cache: Cache,
  fallback?: string,
  revalidate = false
) => {
  try {
    const response = await fetch(
      revalidate ? new Request(request, { cache: 'no-cache' }) : request
    );
    // Opaque: another site's script loaded without CORS (e.g. a sign-in widget), kept as it is
    const keep = response.ok || response.type === 'opaque';
    if (keep && request.method === 'GET') await cache.put(request, response.clone());
    return response;
  } catch (error) {
    const kept =
      (await cache.match(request)) ?? (fallback ? await cache.match(fallback) : undefined);
    if (kept) return kept;
    throw error;
  }
};

/**
 * The app shell: the shell's files from the cache when the plan's version is their contents'
 * hash (`byContent`), else from the network first; pages and other files of the app from the
 * network first, kept for offline. Pages and a hand-versioned shell skip the browser's HTTP
 * cache (a gateway may let it keep a file an hour), so a deploy reaches the app at once. `sites`: other sites whose
 * files the app loads (a CDN, by URL prefix), kept the same way; other requests aren't touched
 */
export function appShellHandler(plan: PrecachePlan, sites: string[] = []): FetchHandler {
  const shell = new Set(plan.urls.map(absolute));
  const ours = (url: string) =>
    new URL(url).origin === new URL(scopeUrl()).origin ||
    shell.has(url) ||
    sites.some((site) => url.startsWith(site));
  return (event) => {
    const { request } = event;
    if (request.method !== 'GET' || !ours(request.url)) return undefined;
    return caches.open(plan.cacheName).then(async (cache) => {
      if (request.mode === 'navigate') return fromNetwork(request, cache, absolute('./'), true);
      if (shell.has(request.url) && plan.byContent)
        return (await cache.match(request)) ?? fromNetwork(request, cache);
      if (shell.has(request.url)) return fromNetwork(request, cache, undefined, true);
      return fromNetwork(request, cache);
    });
  };
}

export interface ShareTargetHandlerOptions {
  /** The manifest's `share_target.action`; default `share-target` */
  action?: string;
  /** The page that takes shares, relative to the scope; default the start page `./` */
  page?: string;
}

/** The share target: keeps what was shared and opens the page with `?share=<id>` */
export function shareTargetHandler(options: ShareTargetHandlerOptions = {}): FetchHandler {
  return (event) => {
    const { request } = event;
    if (
      request.method !== 'POST' ||
      request.url !== absolute(options.action ?? DEFAULT_SHARE_ACTION)
    ) {
      return undefined;
    }
    return (async () => {
      const page = new URL(options.page ?? './', scopeUrl());
      try {
        page.searchParams.set('share', await putShare(parseSharedForm(await request.formData())));
      } catch {
        page.searchParams.set('share', 'failed');
      }
      return Response.redirect(page.href, 303);
    })();
  };
}

/** Answers with the first handler that takes the request */
export function handleFetch(event: FetchEventLike, handlers: FetchHandler[]): boolean {
  for (const handler of handlers) {
    const response = handler(event);
    if (response) {
      event.respondWith(response);
      return true;
    }
  }
  return false;
}

/** Takes over when the page asks (`PWA_MESSAGE.skipWaiting`, after the user chose to reload) */
export function onUpdateMessage(event: MessageEvent): void {
  if (event.data === PWA_MESSAGE.skipWaiting) void scope().skipWaiting();
}

/** The address a notification names, if it is one of the app's */
const urlOf = ({ url = './' }: NotificationData): string => {
  const at = URL.canParse(url, scopeUrl()) ? absolute(url) : '';
  return at.startsWith(scopeUrl()) ? at : scopeUrl();
};

/**
 * A pressed notification: brings the app's window to the front, the one used last, and tells it
 * (`notificationClick`); without one, opens the app at the notification's `url`
 */
export function onNotificationClick(event: NotificationEventLike): void {
  const data = (event.notification.data ?? {}) as NotificationData;
  event.notification.close();
  const { clients } = scope();
  const show = async () => {
    const windows = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = windows.find(({ url }) => url.startsWith(scopeUrl()));
    if (!open) return clients.openWindow(urlOf(data));
    open.postMessage(notificationClick(data));
    return open.focus();
  };
  event.waitUntil(show());
}

export interface ServiceWorkerOptions {
  /** The shell to keep (`precachePlan`); the `/vite` plugin passes it */
  plan: PrecachePlan;
  /** Names the app's caches; default `app` */
  app?: string;
  /** Receive shares (the manifest's `share_target`); `false` for none */
  shareTarget?: ShareTargetHandlerOptions | false;
  /** The app's own handlers, asked first */
  handlers?: FetchHandler[];
  /**
   * Other sites the app loads files from (URL prefixes, e.g. the stufftr CDN), kept for
   * offline like its own; the plan may list their files too (they must send CORS headers)
   */
  sites?: string[];
}

/** A whole service worker: shell offline, shares, updates when the user says, pressed notifications */
export function startServiceWorker(options: ServiceWorkerOptions): void {
  const sw = scope();
  const handlers = [
    ...(options.handlers ?? []),
    ...(options.shareTarget === false ? [] : [shareTargetHandler(options.shareTarget)]),
    appShellHandler(options.plan, options.sites),
  ];
  sw.addEventListener('install', (event: ExtendableEventLike) => {
    event.waitUntil(precache(options.plan));
  });
  sw.addEventListener('activate', (event: ExtendableEventLike) => {
    event.waitUntil(deleteOldCaches(options.plan, options.app).then(() => sw.clients.claim()));
  });
  sw.addEventListener('fetch', (event: FetchEventLike) => {
    handleFetch(event, handlers);
  });
  sw.addEventListener('message', onUpdateMessage);
  sw.addEventListener('notificationclick', onNotificationClick);
}

/** The plan the `/vite` plugin wrote into the built worker (for an app's own worker) */
export const builtPrecachePlan = (): PrecachePlan | undefined =>
  (globalThis as { __NOSTR_POST_PRECACHE__?: PrecachePlan }).__NOSTR_POST_PRECACHE__;

export { precachePlan } from './precache';
export { putShare } from './shareStore';
