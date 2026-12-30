# @stufftr/pwa

<!-- #region intro -->
Making a stufftr app installable: its web app manifest (colors from the `@stufftr/ui`
tokens), a service worker that keeps the app for offline and receives shares from other apps
(links, text, photos), and the elements that offer installing, a new version and say when the
device is offline. For an app where stufftr is the whole app (the default service worker), and
for one where it's a part (use the service worker's parts in your own).

```bash
npm install @stufftr/pwa
```

| Entry | What |
| --- | --- |
| `@stufftr/pwa` | The manifest, shares and the offline shell as data and pure functions. No DOM. |
| `@stufftr/pwa/sw` | The service worker's parts, and a whole one (`startServiceWorker`). |
| `@stufftr/pwa/browser` | In the page, without UI: registering the worker and its updates, installing, taking shares. No Lit. |
| `@stufftr/pwa/web` | The elements (install, update, offline), on `/browser`. |
| `@stufftr/pwa/vite` | The Vite plugin: writes the manifest and the worker into the build. |

The CDN has the page side in `split/pwa.js` (and `stufftr.js`), and the service worker's parts
as a classic script, `pwa-sw.js`, for plain-HTML apps.
<!-- #endregion intro -->

## Main entry

- `buildWebManifest(options)`: the manifest as data: `name`, `shortName`, `description`, `icons`,
  `startUrl` and `scope` (default `./`, so the app works from any folder), `display`
  (`standalone`), `categories`, `lang`, `id`, `tokens` (the app's own token colors), `shareTarget`
  (`true`, or `{ action, accept }`: the file types, default images; `[]` for links and text only),
  `extra` (other members as they are: shortcuts, screenshots). `theme_color` and
  `background_color` are the tokens' surface color. A standard manifest, so wrappers that read it
  (an Android TWA with Bubblewrap) work too.
- `themeColorMeta(tokens?)`: `<meta name="theme-color">` for light and dark (the manifest has one
  color); `appColors(tokens?)`, `shareTargetEntry(options?)`, `SHARE_FIELDS`.
- Shares: `SharedPayload` (`title`, `text`, `url`, `files` with `name`, `type` and the `blob`), the
  same whatever brought it (the share target, a native wrapper, a paste). `parseSharedForm(form)`,
  `sharedText(payload)` (title, text and the link once, as one text), `sharedLinks(payload)` (the
  link and those in the text), `isEmptyShare(payload)`.
- Share actions: `registerShareAction({ id, label, description?, accepts?, search?, run })` registers
  places a share can go; `shareActionsFor(payload, lastUsedId?)` returns matching actions with
  the last-used choice first.
- Offline shell: `precachePlan(urls, version, app?, { byContent? })` (the files kept at install,
  in a cache named by `version`; `byContent`: the version is a hash of their contents, as the
  `/vite` plugin makes it, so they're served from the cache; otherwise, a version written by hand,
  they come from the network first, past the browser's HTTP cache, and from the cache offline, so
  a deploy that renames files never leaves an installed app on old ones), `shellFiles(files, exclude?)` (a build's files without maps, the worker and the
  manifest), `cachePrefix(app?)`, `PWA_MESSAGE`.

## `/sw`: the service worker

`startServiceWorker({ plan, app?, shareTarget?, handlers?, sites? })` is a whole worker:

- **Offline**: keeps `plan`'s files at install; pages load from the network first (fresh when
  online), the kept start page when offline; other files of the app (and of `sites`, URL prefixes
  such as a CDN) are kept as they're used. Relays (WebSockets) and other sites aren't touched.
- **Shares**: a share from another app (`share_target`, a POST to `share-target`) is kept in
  IndexedDB, files too, and the page opens with `?share=<id>`.
- **Updates**: a new version waits until the page says to take over (`<str-post-update>`'s
  Reload), so nothing reloads under the user.
- **Notifications**: a pressed one (`registration.showNotification`, the only kind Android shows)
  brings the app's window to the front, and the page gets a message (`isNotificationClick` of
  `@stufftr/core/helpers/notificationClick`); without a window, the app opens at the `url` in the
  notification's `data`.

Its parts, for an app's own worker (beside its other code, or Workbox): `appShellHandler(plan,
sites?)`, `shareTargetHandler({ action?, page? })`, `handleFetch(event, handlers)` (the first
handler that answers), `precache(plan)`, `deleteOldCaches(plan, app?)`, `onUpdateMessage(event)`,
`onNotificationClick(event)`, `putShare(payload)`, `builtPrecachePlan()` (the plan the Vite plugin wrote into the worker).

```js
// sw.js of a plain-HTML app: the parts from the CDN
importScripts('https://stufftr.org/kit/pwa-sw.js');
StufftrPwa.startServiceWorker({
  app: 'my-app',
  // The files the app starts with; change 'v1' for a new version
  plan: StufftrPwa.precachePlan(['index.html', 'icon-192.png'], 'v1', 'my-app'),
  sites: ['https://stufftr.org/kit/'],
});
```

## `/browser`: in the page

Browser APIs only, no Lit and no elements: for the `/web` elements, or an app's own UI (React, a
native wrapper's page).

- `registerServiceWorker(url?, { type?, scope? })`: registers the worker (default `./sw.js`,
  classic) and watches for new versions; `pwaUpdates()`: `state()` (`none`, `available`,
  `applying`), `subscribe`, `apply()` (takes the new version and reloads), `check()` (also done by itself: when the app comes back to the screen or online, and every half hour while it's open). Without
  service workers (http, some wrappers) the page works as it is.
- `onShare(listener)`: each share: the one the page was opened with (`takeSharedPayload()`), then
  any dispatched later as `SHARE_EVENT` (`shareIntoPage(payload)`: a native wrapper, the page's
  own paste or drop). `followShareActions(onChoose)` routes shares to registered actions
  (`registerShareAction`), auto-running when one matches and remembering the last-used choice
  (`runShareAction`, `lastShareActionId`, `rememberShareAction`).
- `installState()` (`installed`, `available`, `manual-ios`, `unavailable`), `promptInstall()`,
  `onInstallChange`, `isStandalone()`. Import `/browser` (or `/web`) early: the browser offers
  installing once, soon after the page loads.
- Into a composer: `sharedText(share)` as its `prefill`, the files with `addFilesToComposer`
  (`@stufftr/web`): to its media field, as if dropped.

## `/web`: the elements

On `/browser` (`@stufftr/ui` primitives, `messages` objects with English defaults, light and
dark):

| Element | What | Parts |
| --- | --- | --- |
| `<str-post-install>` | "Install app": the browser's prompt, or on iOS how to add it to the home screen. Hidden once installed or where it can't be. `variant` (`tonal`, `filled`, `outlined`, `text`); fires `installed`. `DEFAULT_INSTALL_MESSAGES` | `button` (`dialog`, `header` in the iOS how-to) |
| `<str-post-update>` | "A new version is available" with Later and Reload, at the bottom of the screen (`str-snackbar`). `DEFAULT_UPDATE_MESSAGES` | `container`, `button`, `primary` |
| `<str-post-offline>` | Offline, and how many of the user's posts wait in the outbox (`@stufftr/local`). Hidden online; `.outbox` for another outbox. `DEFAULT_OFFLINE_MESSAGES` | `container` |
| `<str-share-chooser>` | Routes incoming shares (`onShare`) to registered actions (`registerShareAction`): auto-runs if one matches, or asks in a `<str-dialog>` with the last-used choice first; actions with a `search` (one of several chats, post types) share one search field there. `DEFAULT_SHARE_CHOOSER_MESSAGES` | `card`, `input`, `menu`, `avatar` (`dialog`, `header`) |

## `/vite`

```ts
import { nostrPostPwa } from '@stufftr/pwa/vite';

nostrPostPwa({
  name: 'Gigs on Nostr',
  shortName: 'Gigs',
  icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }],
  shareTarget: true,
});
```

Writes `manifest.webmanifest` and `sw.js` into the build and links the manifest, the theme colors
and the home-screen icon from `index.html`. The worker keeps at install what the app needs to start
(the entry, what it imports, styles, the public files; `precache: 'all'` for every file) in a
cache named by their hash, so each build is a new version; the rest is kept as it's used. Its own
worker: `serviceWorker: { entry: 'src/sw.ts' }` (bundled; `builtPrecachePlan()` gives the plan);
`serviceWorker: false` for the manifest only. The dev server serves the manifest, not the worker.

## Limits

- Shares from other apps: Android (Chrome, Edge) lists an installed app in the share sheet; iOS
  and desktop browsers don't. There, paste, or a native wrapper hands shares in (`shareIntoPage`).
- No push or background work while the app is closed: the outbox and relay checks run when it
  opens.
- iOS may clear a site's storage after weeks unused unless the app is installed.

## `/react`

- `StrPostInstall` (`<str-post-install>`, `onInstalled`): Offers to install the app
- `StrPostOffline` (`<str-post-offline>`): Says when the device is offline
- `StrPostUpdate` (`<str-post-update>`): Offers a new version of the app
- `StrShareChooser` (`<str-share-chooser>`): What to do with something shared to the app
