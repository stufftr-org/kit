# @stufftr/cdn

<!-- #region body -->

A single-file CDN bundle that includes **all** stufftr web components and plugins — no npm install, no bundler required — and the same split into modules for smaller pages ([split build](#split-build-smaller-pages-esm)).
Works like [nostr-login](https://github.com/nicknstr/nostr-login), or [window.nostr.js](https://github.com/fiatjaf/window.nostr.js/): add one `<script>` tag and start using components.

## Quick Start

### ESM (recommended)

```html
<script
  type="module"
  src="https://stufftr.org/kit/stufftr.js"
></script>

<str-post mode="compose"></str-post>
```

### Classic `<script>` (IIFE)

```html
<script src="https://stufftr.org/kit/stufftr.iife.js"></script>

<str-post mode="compose"></str-post>
```

The IIFE build exposes a global `Stufftr` object for programmatic access.
The page needs `<meta charset="utf-8">` before it (or a server that says UTF-8): read in another encoding, the script fails.

**Before the rename** (#648) the bundle was `nostr-post.js` (global `NostrPost`) at `saintego.github.io/nostr-post/`, with elements and classes named `nostr-*` and `np-*`.
A frozen copy stays there for pages that still load it; new pages use the addresses above, with `str-*` elements, `str-*` classes and `--str-*` tokens.

### Split build (smaller pages, ESM)

The same, as one module per part, for pages that need only some of it.
The parts share their code (loaded once), and a field plugin's code loads only when a manifest uses that field (the map only with a map field):

```html
<script type="module">
  import { registerField } from 'https://stufftr.org/kit/split/base.js';
  import 'https://stufftr.org/kit/split/calendar.js';
</script>
```

| Module | Contains | Loads at start (gzipped; `+`: on top of `base.js`) |
| --- | --- | --- |
| `split/base.js` | composer, view, feed, sections, outbox, post menu, dialog and menu buttons; core, signer, posts, ui (kind-1 notes and NIP-78 manifest posts) | about 255 KB |
| `split/plugins.js` | the field plugins' functions (geohashes, people, link players, dates, `renderMarkdown`, media upload and galleries, QR codes, payments, links); their inputs and views load on demand without it | +91 KB |
| `split/wiki.js` | wiki pages (NIP-54), the entity picker, venues | +78 KB |
| `split/calendar.js` | calendars (NIP-52): agenda, event, RSVP, iCalendar | +57 KB |
| `split/article.js` | long-form articles (NIP-23) | +3 KB |
| `split/list.js` | bookmark lists (NIP-51) | +7 KB |
| `split/map.js` | maps: `<str-map>` with places from Nostr, OpenStreetMap and lists; Leaflet and the vector tiles load with the first map | +25 KB (+about 60 KB with the first map, +410 KB for vector tiles) |
| `split/dashboard.js` | manifests: `<str-dashboard>`, `<str-render>`, and an app's menu made from them, `<str-app-nav>`; each component they place loads on demand. Load `split/base.js` too when posts made with manifests show | +9 KB |
| `split/dashboard-editor.js` | writing manifests: `editManifest` (a `<str-post>` of the manifest form), the spec field and `<str-spec-editor>`, `checkManifest`; loads `split/dashboard.js`'s elements (import its names from there). A page that only shows pages leaves it out | +14 KB on top of `split/dashboard.js` |
| `split/pwa.js` | an installable app: install, update and offline elements, the service worker's registration, shares from other apps | +4 KB |
| `split/ai.js` | "Fill with AI" in every form's menu, and `StrAiSettings` for pages (the reader's AI and key); the dialog, the settings and the AIs load when somebody opens one (`loadAi()` gives them to your own code: `askFill`, `registerAiProvider`, `rememberedKey`, `rememberedProvider`, `rememberKey`). Keys go to the page's sync, if it has one, where the user keeps them. Not in `stufftr.js` | +2 KB (+18 KB when opened, +about 100 KB when Claude or Gemini is asked) |
| `split/sync.js` | drafts and settings synced between the user's devices (`startEvolustrSync`, `<str-post-sync>`); Evolu loads only when sync turns on | +85 KB (+about 1.5 MB at turn-on) |
| `split/chat.js` | private chats, groups and public channels, several accounts, `<str-notice>` ([Chat](#chat)) | +149 KB |

The all-in-one `stufftr.js` is about 545 KB gzipped.
Each part exports its own names (the lists below, by part); `stufftr.js` exports all of them.
Use either the all-in-one file or the split modules on a page, not both: the components would be defined twice.
The IIFE build stays all-in-one (classic scripts can't share code).

#### The manifest format as one JSON Schema

`https://stufftr.org/kit/manifest.schema.json` describes everything a [manifest](https://stufftr.org/kit/docs/reference/manifest) can hold: the envelope, every component and field with its props, slots and events, and the actions' params.
Each build makes it from the contracts the packages register, so it matches the code of the same build, and the build fails when a component has no contract.

Use it to check a manifest with any JSON Schema (draft 2020-12) validator, or give it to an AI that writes manifests.
It checks the shape only: `checkManifest` (`split/dashboard-editor.js`) also checks what a schema can't, such as fields that clash or a parent that doesn't load.
An app's own components aren't in it; `manifestJsonSchema(registeredCatalog())` of `@stufftr/render` makes the same for what an app registers.

#### Sync from the CDN

Sync is in the split build only (`split/sync.js`): Evolu, the database it syncs, runs SQLite in workers with a wasm file, which the single-file builds can't carry.
They're files of their own in `split/chunks/` (`Db.worker.js`, `Shared.worker.js`, `sqlite3.wasm`), loaded when the user turns sync on:

```html
<str-post-sync></str-post-sync>
<script type="module">
  import 'https://stufftr.org/kit/split/base.js';
  import { startEvolustrSync } from 'https://stufftr.org/kit/split/sync.js';
  document.querySelector('str-post-sync').sync = startEvolustrSync();
</script>
```

Where `split/chunks/sqlite3.wasm` doesn't load from where the page got the split build (an nsite whose Blossom servers refuse `.wasm` files), the worker loads the main CDN's copy, used only if it's the same build (its SHA-256; `@stufftr/local/build`).

Browsers start a worker only from the page's own site, so on a page elsewhere than the CDN each worker starts through a one-line `blob:` worker that imports it (the CDN must send CORS headers: GitHub Pages, jsDelivr and unpkg do).
The app's tabs share Evolu's shared worker: the others start the worker from the first tab's `blob:` URL, and agree on another when the browser ended the worker.
Where they can't (no `SharedWorker` or Web Locks, or two tabs starting at the same moment), one tab syncs at a time: the other waits, and `<str-post-sync>` says so, until that tab closes.
An app built with npm (Vite) serves the files from its own site and needs none of this.

### Chat

```html
<link rel="stylesheet" href="https://stufftr.org/kit/ui.css" />
<script type="module" src="https://stufftr.org/kit/stufftr-chat.js"></script>
<str-chat-panel style="height: 600px"></str-chat-panel>
```

- `stufftr-chat.js`: the chat alone, also next to `stufftr.js`.
  Marmot and Concord's communities load with the first chat.
- `stufftr-chat.iife.js`: the same for a classic `<script>`, all in one file (about 940 KB gzipped), as `StufftrChat`, without Concord.
- `split/chat.js`: shares its code with the other split modules.
  Private posts need it.

They register `<str-chat>`, `<str-chat-list>`, `<str-chat-panel>` and `<str-account-switcher>`.
Exports: `accountChat`, `addChatTransport`, `addDraftFiles`, `allowNotifications`, `browserChatSigner`, `bunkerBackend`, `canSaveChat`, `CHAT_STORES`, `chatRef`, `chatSearch`, `closeChat`, `connectBunker`, `createAccounts`, `createChat`, `DEFAULT_CHAT_MESSAGES`, `fetchProfiles`, `followColorScheme`, `followPageSigner`, `forgetChat`, `keepChatInAddress`, `leaveChat`, `personChatLink`, `setChatAddress`, `setInviteBase` (only `stufftr-chat.js` and `split/chat.js`), `setLeavePrompt`, `groupSpace`, `isMuted`, `makeRumor`, `messageActionsFor`, `nameOf`, `notificationsAllowed`, `notifyMessages`, `openConversation`, `pageBackend`, `pageChat`, `pictureOf`, `pubkeysFromText`, `registerAction`, `saveChat`, `setPageChat`, `shareIntoChat`, `showNotifications`, `startChatHistory`, `startOfflineCache`, `textMessage`, `threadReply`, `typedContent`, `typedMessage`.
See [@stufftr/chat](../chat/README.md).

## What's Included

Loading the bundle automatically registers every custom element:

| Component | Tag                     |
| --------- | ----------------------- |
| Post      | `<str-post>` (`StrPost`: composes, edits and shows posts; `mode`: `compose`, `edit`, `view`; see [@stufftr/web](../web/README.md#str-post)) |
| Fields    | `<str-post-fields>` (a manifest's fields as a form, without publishing or sign-in: `manifest` or `manifest-ref`, `.value`, `change`; e.g. a preset's values and a post's options) |
| Feed      | `<str-post-feed>` (`manifest-ref`: the post type its posts are drawn with, by address or a registered id, e.g. `MANIFEST_LISTING_ID` of `@stufftr/render/manifestListing`; else each the type it names; `.manifest`: the post type it reads, never drawn; `.envelope`: a post type as written, drawn for the posts that name it (by label or `a` tag), e.g. the one an editor is writing; `.commentManifest`: the reply box's, an envelope drawn as written, a flat one by its id; `.manifestRelays=false`: relays the post types name aren't used) |
| Post menu | `<str-post-menu>` (the "⋯" menu of every post and wiki page, venues' pages too; `hideParts: ["menu"]` on a post, `hide-menu` on the feed or the wiki page's header turns it off; a post in the test-mode log also gets "Publish for real…"; "On this device" and "Embed / Share" open their dialogs, `no-local`, `no-embed` and `no-edit` leave them out; with `.edit` it has "Edit", which calls it) |
| Dashboard | `<str-dashboard address="30078:…">` or `.dashboard` (a manifest that isn't a post type; see [Manifest reference](https://stufftr.org/kit/docs/reference/manifest#dashboards)), written with `editManifest(postForm, manifest?)` (a `<str-post>` with the manifest's keys and its body as the spec field, Form / JSON in its ⋯ menu, Publish as kind 30078; preview it with `<str-dashboard .manifest>`; `split/dashboard-editor.js` in the split build) |
| Embed | `<str-post-embed>` after `loadEmbed()` (a component as a snippet or a page to share; see [@stufftr/embed](../embed/README.md)) |
| Outbox | `<str-post-outbox>` (posts published later: drafts, timed posts, upload later; see [@stufftr/local](../local/README.md)) |
| Storage | `<str-post-storage>` (what is kept on the device and how much space is left; free space; see [@stufftr/local](../local/README.md)) |
| Backup file | `<str-post-backup>` (saves posts, drafts, private chats and settings kept here in an encrypted file, and loads one back; `split/chat.js`, and in `<str-post-local>`; see [@stufftr/local](../local/README.md#webbackup)) |
| Sync | `<str-post-sync>` (drafts and settings between the user's devices; `split/sync.js` only, see [Sync from the CDN](#sync-from-the-cdn)) |
| Installable app | `<str-post-install>`, `<str-post-update>`, `<str-post-offline>` (install, a new version, offline; see [@stufftr/pwa](../pwa/README.md)) |
| Relay health | `<str-post-relay-health>` (relays that dropped the user's events: send them again, use another relay; see [@stufftr/local](../local/README.md)) |
| Publish a test post | `<str-dry-run-publish event-id="…">` (a post from the test-mode log with the logged events it links, e.g. the pages it created: lists them, sends them for real, fires `dry-run-published`; `messages`: `DEFAULT_DRY_RUN_PUBLISH_MESSAGES`) |

Every component shares the look of `@stufftr/ui` (Material 3 style tokens and primitives) and follows the page's `--str-*` tokens, `::part()` rules and the `dark` class: see [packages/ui](../ui/README.md).
For your own elements, load its stylesheet too: `<link rel="stylesheet" href="…/@stufftr/ui/dist/ui.css">` gives `str-button`, `str-input`, ….
This site serves it at `ui.css` (and the tokens alone at `tokens.css`), the latest, and each release pinned at `ui/<version>/ui.css` with its SHA-256 sums and SRI hashes:

| File | SRI hash (`integrity`) |
| --- | --- |
| `ui/0.2.0/ui.css` | `sha384-48FPSD76Qc5my6BaoDAoOOWdJQDnwyNehqfMUeO4CdiYCrxU5v7EmaB3ZG75T/X8` |
| `ui/0.2.0/tokens.css` | `sha384-95AJ63bHA/T2MANvWXnb5WCW0kRlU7yeEQDW/syBrQIIegWYqbdOwU/GHkqbLDrg` |
| `ui/0.1.0/ui.css` | `sha384-U3qaZCw2hGtXjlNyEnIVrYL4Xi94O6W13jh25q+Z3dU9R5Rgi1jcRUAupr9jH43K` |
| `ui/0.1.0/tokens.css` | `sha384-zG78LBMm/vHrpzhf/tP3cqtcHzaXeYexrjU8CWZ5OMON+T9MNVmXSk9ObzucQX9E` |

0.1.0 has the old `np-` class and token names.
See [Pinned stylesheets](../ui/README.md#pinned-stylesheets).

The plugins and their UI elements are also registered:

- **Stars** — `@stufftr/plugin-stars`
- **Group** — `@stufftr/plugin-group`: a field made of fields, once or as rows
- **Spec** — `@stufftr/plugin-spec`: a manifest's body, as a stub (its editor loads when a manifest uses it)
- **Geo** — `@stufftr/plugin-geo`
- **Date** — `@stufftr/plugin-date`: dates and times, NIP-52 date tags
- **Map** — `@stufftr/map`: `<str-map>` and its search, place card and settings
- **Calendar** — `@stufftr/calendar`: `<str-calendar-agenda>`, `<str-calendar-event>`, RSVP, Add to calendar and `.ics` on calendar events
- **Profile** — `@stufftr/plugin-profile`: people picker (`p` tags with roles)
- **Venue** — `@stufftr/plugin-venue`
- **Media** — `@stufftr/plugin-media`
- **Markdown** — `@stufftr/plugin-markdown`
- **Hashtag** — `@stufftr/plugin-hashtag`
- **QR** — `@stufftr/plugin-qr`: `<str-qr text="lightning:…">`, QR codes made locally
- **Payment** — `@stufftr/plugin-payment`: `<str-lightning target="alice@getalby.com">` (zaps, NIP-57, and invoices, WebLN or a QR code), `<str-zap to="npub1…">` and "Zap" in posts' menu, on-chain Bitcoin QR codes, methods apps add
- **Links** — `@stufftr/plugin-links`: `<str-link url="…">`, links as players, sites' buttons, QR codes or links by JSON rules, with a ⋯ menu
- **Shared components** — `<str-dialog-button label="…">` (its children in a dialog), `<str-menu-button>` (a ⋯ menu of its children), `<str-split-button label="…">` (one action with its options in ▾: the `menu` slot; `str-press`), `<str-reorder>` (↑ ↓ ✕ for a list item; `str-move`, `str-remove`), `<str-confirm-dialog>` (asks before an action; `str-confirm`, `str-cancel`), `<str-prompt-dialog>` (asks for one value; `str-submit`, `str-cancel`), `<str-copy text="…">` (copies and says so), `<str-segmented>` (one of a few options as a row of buttons; `str-segmented-change`), `<str-popover-panel anchor="…">` (a panel beside its button; `str-popover-panel-close`), `<str-search-list for="…">` (a search's results under a text field, ↑/↓ and Enter; `str-search-list-pick`, `str-search-list-close`), `<str-theme-editor apply>` (edits a theme, live on the page; `mode="compact"`: a light/dark/presets switch with Customize; `apply="page"` keeps it on after the editor leaves, `keep="device"` keeps it on the device, `keep="nostr"` adds "Use for all apps"; `str-theme-change`), `<str-keep-prompt>` (asks before a value first leaves this device: `.question`, `str-keep-answer`), `<str-kept-data>` (where the user keeps their data, a switch each: `.items`, `str-kept-change`), from `@stufftr/ui`; `<str-kept-settings>` (`<str-kept-data>` with the user's choices, from `@stufftr/local/web/keep`), `<str-kept-place>` (where a page's community values go: "Shared with: <group> ▾"; `str-kept-place-change`, from `@stufftr/local/web/kept-place`) ([packages/ui](../ui/README.md#shared-components))
- **Layout and controls** — `<str-split>`, `<str-drawer>`, `<str-tabs>`, `<str-section>`, `<str-section-menu>`, `<str-grid>`, `<str-date-picker>`, `<str-combo>` ([packages/ui](../ui/README.md#layout-and-controls)).
  The library behind them loads from `ignite/` (or `split/chunks/`) next to the bundle when one is on the page
- **Lists** — `@stufftr/list`: the `list` field, `<str-list-save target="30818:<pubkey>:<d-tag>">` (Save to the user's lists; also on events made with manifests that have `lists`) and `<str-list-view>` (the user's lists, or one list by `address`; its owner adds, removes and renames, and with `create` makes new ones of people, events, calendars, venues; `LIST_TYPES`, `PEOPLE_LISTS`, `renameList`)

## Programmatic API

The bundle re-exports utilities for advanced usage:

### ESM

```html
<script type="module">
  import {
    getField,
    signAndPublish,
    getUserRelays,
    validateManifest,
    encodeGeohash,
  } from "https://stufftr.org/kit/stufftr.js";

  const relays = await getUserRelays();
  console.log("User relays:", relays);
  console.log("NYC geohash:", encodeGeohash(40.7128, -74.006, 6));
</script>
```

### IIFE

```html
<script src="https://stufftr.org/kit/stufftr.iife.js"></script>
<script>
  const { getField, signAndPublish, getUserRelays, decodeGeohash } =
    Stufftr;

  console.log(decodeGeohash("dr5reg"));
</script>
```

### Available Exports

**Core**

- `validateManifest`, `getFieldsByKind`, `getUsedKinds`, `findFieldById`, `getRequiredFields`
- `fieldLabel(field)`, `fieldDescription(field)`: a field's label and description (see [Manifest reference](https://stufftr.org/kit/docs/reference/manifest#fields))
- `fieldOptionLabel(field, value)`, `groupFieldOptions(field)`, `matchFieldOption(field, text)`: an enum field's option labels and groups, and the option a stored text stands for (see [Manifest reference](https://stufftr.org/kit/docs/reference/manifest#enum-options))
- `coordinateEvents`, `validateFormData`
- `loadEnvelope(raw, { parents })`, `loadEnvelopeJson(text)`: a manifest (an envelope) checked and merged over its parents, with its issues and, for a post type, its `post` as composers and views take it; `resolveEnvelope(raw, resolve)` looks the parents up first; `builtInPost(envelope)`: the post of one written in code; `envelopeToEvent(envelope)`, `eventToEnvelope(event)`, `isPostType(envelope)` (see [Manifest reference](https://stufftr.org/kit/docs/reference/manifest#loading-and-issues))
- `loadManifest(raw)`: a post (`NostrPostManifest`) checked, with its issues; `composable(manifest)`: whether a composer may publish with it; `registerManifestPart(part)`
- `evaluateRule(rule, data)`: a [rule](https://stufftr.org/kit/docs/reference/manifest#rules) (JSON Logic subset); `aggregate(aggregations, rows)`: [aggregations](https://stufftr.org/kit/docs/reference/manifest#aggregations)

**Plugins** (fields, views, actions, components by id; see [Plugins](https://stufftr.org/kit/docs/guide/plugins))

The bundle registers every built-in field as a stub: a field's input and view load when a manifest uses it.

- `registerField`, `getField`, `listFields`, `loadField`, `loadFieldsFor(manifest)`: field plugins (a stub with `load`, or the whole plugin; a later registration wins)
- `registerView({ id, target, tagName })`, `viewForKind`, `viewForLink`: how events of a kind and links show
- `registerAction({ id, place, tagName, matches?, … })`, `getAction`, `loadAction`, `actionsAt(place)`, `actionsFor(place, manifest)`: controls and menu items (`event-header`, `event-menu`, `message-menu`, `entity-create`, …)
- `registerComponent`, `getComponent`, `loadComponent`: components by registry id
- `registerAll(plugins)`, `addSort(sort, register)`: plugins as data (`{ sort, id, … }`)

**Form data as JSON** (e.g. an AI's structured output; see [Plugins](https://stufftr.org/kit/docs/guide/plugins#a-post-s-form-data-as-json))

- `formJsonSchema(manifest)`: the JSON Schema of a manifest's form data, with the registered plugins' schemas
- `parseFormJson(manifest, input)`: a `Result` with `{ formatId?, formData, suggestions }` from JSON in that shape, as text (also wrapped in prose or code fences, as AIs answer) or parsed (e.g. performer names turned into their wiki pages)
- `PUBLISH_FORMAT_KEY`: the property holding the chosen publish format
- `findJsonObject(text)`: a `Result` with the JSON object in text (also inside prose or code fences), without the citation markers AI apps leave in copied answers (Gemini's `[span_0](start_span)`, `[cite: 1]`, ChatGPT's `【4:0†source】`)

**Geo helpers**

- `geoPlugin`
- `encodeGeohash(lat, lon, precision?)`
- `decodeGeohash(hash)`
- `GeoPluginConfig`, `GeoCoordinates`

**People helpers** (see [plugin-profile](../plugin-profile/README.md))

- Links: `viewLink(link, rules)` (how a link shows: player, button, QR code, link), `linkRules(field?)`, `DEFAULT_LINK_RULES`, `configureLinks({ rules, showUrl, embedHosts })` (the app's link rules; `showUrl: false`: players without their link under them; `embedHosts`: hosts whose players manifests may use, default `DEFAULT_EMBED_HOSTS`), `normalizeLink(text)`, `linkEntries(value)`, `LinkEntry`, `LinkRule`; `embedFor(link)` (a link's player), `linkProvider(link)`, `linksPlugin`, `Embed`; `profileLink(link)`: the profile a link points to; `canonicalLink(link)`: a profile's link in one form, any other as it is; `linkFromEmbedCode(text)`; `checkLink(link)`, `isCheckableLink(link)`, `namesMatch(name, names)`: whether a Spotify, SoundCloud or YouTube link exists, and whose it is; `linksInText(text)`, `keepKnownLinks(value, text)`, `checkSuggestedLinks(candidates, text)`: keep only links a source text has (e.g. in what an AI read from it), check the others
- `profilePlugin`, `personFromText(text)`, `peopleFromTags(tags)`, `personTag(person)`, `Person`
- `mentionsIn(text)`: the people in a text's `nostr:npub…` mentions; the composer completes `@name` in text fields with an attached `profile` field (the standard kind 1 post has one)
- `searchProfiles(query, { relays? })`, `profileName(pubkey, profile?)`, `DEFAULT_SEARCH_RELAYS`, `FoundProfile`
- `findPeople(query, sources?)`, `nearPeople(query, sources?)`, `fetchFollows(pubkey)`, `PeopleSources`: people the user knows and follows first, then found by name; `peopleSearch(options?)` gives them to a `<str-search-box>`

**Payments** (see [plugin-payment](../plugin-payment/README.md), [plugin-qr](../plugin-qr/README.md))

- `qrSvg(text, options?)`: a QR code as SVG, made locally; `isQrPayload(text)`, `QR_SCHEMES`
- Methods: `detectPayment(text)`, `paymentMethods()`, `registerPaymentMethod(method)`, `PaymentMethod`, `DetectedPayment`; `bitcoinAddress(text)`
- Lightning: `parseLightningTarget(text)`, `lightningAddressUrl(address)`, `resolvePayee(text, owner, deps)`, `requestPayment(payee, request, deps)`, `findZapReceipt(payee, payment, deps)`, `canZap(payee)`, `fetchPayParams(url)`, `requestInvoice(params, amountMsat, options)`, `checkInvoice(invoice, amountMsat)`, `buildZapRequest(options)`, `isZapReceiptFor(receipt, check)`, `bolt11AmountMsat(invoice)`, `hasWebln()`, `payWithWebln(invoice)`, `LightningTarget`, `Payee`, `Payment`
- Who zapped something: `fetchZaps(target, defaultPayDeps())`, `zapTotal(zaps)`, `Zap`, `ZapTarget`

**Date field** (see [plugin-date](../plugin-date/README.md))

- `datePlugin`, `formatDateValue(value, locale?)`, `dateValueFromTags(tags, tagName?)`, `dayNumbers(value, precision)`, `DateValue`
- `guessTimeZone({ country?, lat?, lon? })`, `guessTimeZoneOfTags(tags)`: the zone of a timed event that doesn't say its own, from its country and geohash (offline)
- `ALL_DAY_EVENT_KIND` (31922), `TIMED_EVENT_KIND` (31923)

**Articles** (NIP-23, see [article](../article/README.md))

- `renderMarkdown(text)`: Markdown as safe HTML (raw HTML shown as text, no script links), as `<str-markdown-view>` shows it
- `formatMarkdown({ text, start, end }, format)`: a text box's selection made bold, italic, … in Markdown (or not anymore); `shortcutFormat(keyEvent)` gives the format of Ctrl/⌘ B, I, E, K, Shift X
- `MARKDOWN_FORMATS`, `MARKDOWN_FORMAT_INFO`, `DEFAULT_MARKDOWN_TOOLBAR_MESSAGES`: the formats, each one's icon, shortcut and group, and their names, for a toolbar of your own (`<str-markdown-toolbar>` is the elements' one)

- `ARTICLE_ENVELOPE`, the article manifest, and `ARTICLE_MANIFEST`, its post as headless code reads it: a long-form article (kind 30023): title, summary, image, Markdown text, topics, `published_at` (the first publishing, kept by edits)
- `<str-article address>`: one article by address, formatted (also how a post linking one shows it); `thread` for its comments and reactions
- `articleFilter({ authors?, topics?, limit? })`, `articleCard(event)`, `isArticleAddress`, `ARTICLE_KIND`
- `<str-post-address address post-type .envelope>` (web): any addressable event by address (or another event by its id), drawn with `post-type`, or `.envelope` when the event names it (a feed's rule), else the type it names or its kind's; in both modes, with and without `thread`; `thread`, `editable`, `exclude-fields`, `show-tags`, `show-kind`, `.trustedEditors`, `.manifestRelays`, `.menuMessages`

**Maps** (see [map](../map/README.md))

- `<str-person>`, `<str-follow>`, `<str-person-scan>`: a person's card, the button that follows them, and scanning their QR code
- `<str-map>`, `<str-map-search>`, `<str-map-place>`, `<str-map-settings>`; `<str-place-detail>`, a place's whole page (`place-type` on the map; in the split build load `split/base.js` too)
- Sources: `nostrSource`, `overpassSource`, `listSource`; `eventToItem`, `osmToItem`, `overpassQuery`, `queryOverpass`, `readPlaceReview` (another app's place review, kind 30360), `venueOf`
- Search: `defaultProviders`, `ownProvider`, `osmProvider`, `googleProvider`
- State and links: `createMapStore`, `linkFromParams`, `paramsForView`; `mountMap`, `locateUser`
- Servers and keys: `configureMap`, `mapConfig`, `setUserMapConfig`, `keepMapSettingsIn`; `DEFAULT_MAP_MESSAGES`

The one-file bundles load the vector tiles from `map/vectorTiles.js` beside them: host that folder too when you host the bundle.

**Calendars** (NIP-52, see [calendar](../calendar/README.md))

- `CALENDAR_EVENT_ENVELOPE`: the calendar event manifest, all-day or timed by publish format; `CALENDAR_EVENT_MANIFEST`: its post, as headless code reads it
- Agenda: `resolveAgenda({ filters, place }, options?)`, `agendaFilters(resolved, window)` (an agenda's relay filters), `isInAgenda(event, resolved)` (whether what they find is the agenda's), `agendaFilter(window)`, `groupEventsByDay(events, window)`, `eventTiming(event)`, `eventDates(timing, tzid?)`, `eventTimeZone(event, window)` (with the window's `eventZones`, events in their own zone, or the one guessed from their place), `windowDates(window)`, `shiftWindow(window, steps)`, `AgendaWindow`
- Months: `monthWindow(month)`, `monthGrid(month)`, `shiftMonth(month, steps)`, `formatMonth(month)`
- RSVP (kind 31925): `fetchRsvps(addresses)`, `publishRsvp(address, status)`, `summarizeRsvps(events, address)`, `rsvpEvent(address, status, pubkey)`, `RsvpStatus`; `rsvpsByFilter(pubkeys)`, `fetchRsvpsBy(pubkeys)`, `answersByAddress(events)`: one person's answers by event address
- Calendars (kind 31924): shown with `$list` in an agenda's `filters`; edited with the list functions and `{ listKind: CALENDAR_LISTS }`
- Events suggested for a calendar ([ADR-0035](../../adr/0035-suggested-items.md)): `<str-calendar-suggestions address>`, `<str-calendar-suggest>`; `fetchSuggestions(address)`, `suggestEvent(calendar, address)`, `declineSuggestion(calendar, suggestion)`, `hideSuggestion(calendar, suggestion, label)`, `fetchCalendar(address)`
- iCalendar: `eventsToIcs(events, { name?, rsvp?, deletions?, refreshHours? })`, `icsToDrafts(text)` (an `.ics` file as drafts for CALENDAR_EVENT_MANIFEST, d-tag `ics:<UID>`), `icsDTag(uid)`, `fetchEventsAsIcs(addresses)` (linked pages, e.g. performers, as names), `fetchIcsRefs(addresses)`
- Duplicates: `similarEvents(draft, events)`, `titleSimilarity(a, b)`; events imported from the same page: `importedFilter(urls)` (relays by `#r`), `fromSource(events, url)` (NIP-48 proxy or link); both, with places, for a form's values or an import: `eventFacts(postType, values)`, `findEventDuplicates(facts[])`, `eventDuplicates`, `isLikelyDuplicate`; in forms `<str-event-duplicates>`
- Importing an `.ics` file: `<str-calendar-import>`; without it: `createImportStore(options)` with `importRows(state)` (an import without its UI), or in steps: `loadImportTarget({ postType, tags })`, `findImportEntries(target, drafts, user)`, `importStep(entry, choice)`, `publishImport({ target, entries })`, and a form's or file's values against an event: `eventDifferences(postType, values, event)`
- Sharing: `agendaWindowFor(from, days, tzid, view)` (an agenda element's window), `agendaSummary(events, window)`, `agendaText(events, window, { title, link })` (a message), `agendaImage(summary, { title, footer, dark })` (a PNG), `drawAgendaImage` (the canvas)

**NIP-19**

- `encodeNaddr(address, relays?)`, `decodeNaddr(naddr)`: an address (`kind:pubkey:d-tag`) as `naddr1…` and back
- `encodeNevent(id, { relays, author, kind })`: an event id as `nevent1…`
- `followColorScheme(scheme)`: the page `light`, `dark` or as the `system`; returns a function that stops following
- `encodeNpub(pubkey)`, `decodeProfile(npubOrNprofile)`: a hex pubkey as `npub1…` and back (`{ pubkey, relays }`)
- `decodeLnurl(lnurl)`, `encodeLnurl(url)`: an LNURL (LUD-01, e.g. a profile's `lud06`) as its `https:` URL and back

**Imported events (NIP-48)**

- `proxyTag(id, protocol?)`: `["proxy", <id>, "web" | "activitypub" | "rss" | "atproto"]` (`PROXY_PROTOCOLS`), marking an event as coming from elsewhere; `proxyOf(tags)`: its `{ id, protocol }`; `sourceUrl(source)`: a link a browser opens; `siteOf(url)`: `facebook.com`.
  A post's card shows "Imported from <site>" (`messages.importedFrom`)

**Signing & Relays**

- `signEvent`, `signAndPublish`, `publishToRelay`, `publishToRelays` (`signAndPublish` without relays publishes to `getPublishRelays` of the signer's pubkey).
  `publishToRelays` resolves as soon as one relay accepted the event; the other relays keep going, and its `all` resolves with every relay's answer
- `RELAYS_PENDING_EVENT` (`'stufftr:relays-pending'`): `window` gets it while events are still being sent to relays and when the last send ends (detail `{ pending, sent, failed }`); `getRelaysPending()` reads it.
  `<str-activity>` shows it
- `knownPublicKey()`: who is signed in as far as the app knows, without asking the signer (set by `getPublicKey`'s answer, nostr-login's `nlAuth`, or the app: `setKnownPublicKey(pubkey)`); `onKnownPublicKeyChange(listener)`, `KNOWN_PUBKEY_EVENT`.
  `<str-rsvp>` marks the user's answer by it
- `getPublicKey` (gives up after `PUBKEY_TIMEOUT_MS`, 30 s, when the signer doesn't answer: `isSignerTimeout(error)`), `hasNostrSigner`, `fetchEvents`, `fetchEventsFromRelay`, `relaysSeenOn(id)` (the relays an event was fetched from this session)
- Loading: one shared connection per relay, for reading and publishing (on applesauce-relay); a relay that asks for a login gets one on a connection of its own per account.
  Every event fetched is kept for the session (`cachedEvents(filters)`, `clearEventCache()`).
  `fetchEvents` answers from that cache first and still asks the relays (newer and more events follow through `onUpdate`); `waitForAll` ends when every relay answered or `settleMs` (2.5 s) after the first did, `complete: true` waits for every relay (for reads a write builds on, e.g. a list or a page's newest version)
- Read sources: `addReadSource({ name, query, keep? })` adds a store every `fetchEvents` also asks beside the relays (offline: alone) and that keeps what relays return and the user publishes; `matchesFilter(event, filter)` tells whether an event matches a relay filter (for a source's `query`); `sourcesFoundIn(id)` names the sources an event came from.
  `@stufftr/local`'s `readThrough(store)` adds an event store this way
- Offline cache: `startOfflineCache({ plan?, precache?, budget?, name? })` keeps in IndexedDB what the user reads (their own events, what they answered, the people they follow; `plan.kinds` narrows it to the app's kinds), and every read goes through it, offline too.
  Loading the user's own events ahead is off unless `precache` asks (on wifi by default).
  Returns `{ store, budget, setBudget, precache, stop }`.
  Also `cacheStore`, `indexedDbCache`, `precacheOwnEvents`, `KeepPlan` (see `@stufftr/local`)
- Sync between the user's devices, in `split/sync.js` only ([Sync from the CDN](#sync-from-the-cdn)): `startEvolustrSync(options?)`, `watchSignIn`, `whoIsSignedIn`, `registerStores`, `chooseStore`, `placesOf`, `goesToDevices`, `readStoreChoices` ([where the user keeps what](../local/README.md#where-the-user-keeps-what)), `evoluItemStore`, `evoluSettingsStore`, `localSyncSchema`, `<str-store-settings>` and `<str-post-sync>` (see `@stufftr/local/evolustr`)
- Private spaces, posts only a group can read: `addSpace`, `spaces`, `spaceOf`, `publishToSpace`, `makePublic`; `evoluRows`, `openSpaceDatabase` and `spaceRows` in `split/sync.js` (see [@stufftr/local](../local/README.md#private-spaces))
- Storage budget: `applyBudget(store, budget)`, `budgetFromQuota(quota)` (the default: a share of the browser's quota) (`startOfflineCache({ budget })` applies it; `<str-post-storage>` shows it and lets the user change it)
- Relay health: `runRelayHealth(store, pubkey)`, `healthCheckDue`, `planReupload(report, { relays? })`, `reupload(plan)` (shown by `<str-post-relay-health>`)
- `getUserRelays`, `getDefaultRelays`
- `setDryRun(on)`, `isDryRun()`: test mode.
  Events are still signed, but publishing only logs them (every relay reports success), and reads (`fetchEvents`, feeds, pickers) also return logged events that match.
  `getDryRunEntries()` lists `{ event, relays }` newest first, `clearDryRunEntries()` empties the log, `removeDryRunEntries(ids)` removes some; `window` fires `DRY_RUN_CHANGE_EVENT` (`'stufftr:dry-run'`, detail `{ enabled, entries }`) on every change.
  The log is kept in the browser (localStorage, the newest 300 entries), so a reload keeps it.
  Uploaded files stay on the device too; clearing the log removes them.
- Publishing logged events for real (they're signed, so they go as they are): `dryRunEvents()` (the log, each event once with all its relays), `dryRunBundle(id)` (a logged post and the logged events it links by `a`/`A`/`e`/`E` tags, transitively), `newerOnRelays(entries)` (ids that relays have in a newer version), `publishDryRunEntries(entries, fallbackRelays?)` (sends them, linked events first, also in test mode; removes the published ones from the log; `DryRunPublishResult[]`).
  `publishToRelay(s)` take `{ ignoreDryRun: true }` for the same.
  `publishSignedEvents(entries, { fallbackRelays?, ignoreDryRun? })` sends any signed events that way; `setPublishCapture(handler?)` hands every publish to `handler` instead of the relays (the outbox's capture)
- `resolveLists(addresses, tags, { relays?, onChange? })`: what is on Nostr lists (NIP-51, follow lists, calendars) under those tags, the lists on them opened; `resolvePeople(source, options?)`: the pubkeys of a people source, which may name lists. A newer version of a list that comes while it loads is followed, before it returns without `onChange`, else told to `onChange`
- `toPubkey(text)`: a person's hex pubkey from a hex key, `npub` or `nprofile` (also as a `nostr:` link or after `@`), else undefined
- `fetchUserRelays(pubkeys, relays?)`: the NIP-65 relays of one or more users plus `relays` (default: `DEFAULT_RELAYS`); falls back to `relays` when no list is found.
  Of other people's lists only public `wss://` relays are used, so showing their posts never connects to the reader's device or network; the signed-in user's own (`knownPublicKey`) counts as it is
- `getPublishRelays(pubkey, relays?)`: where to publish: the signer's write relays, the user's NIP-65 write relays and `relays` (default: `DEFAULT_RELAYS`)
- `SIGNING_EVENT` (`'stufftr:signing'`): `window` gets it when `signEvent` starts or stops waiting for the signer (detail `{ pending, kind? }`, `pending` 0 when done), e.g. to show "waiting for approval"; the composer uses it
- `fetchProfile(pubkey, { relays?, hints? })`, `fetchProfiles(pubkeys, { relays?, hints? })`: user profiles (newest kind 0) from `relays` (default: `DEFAULT_RELAYS`), the `INDEXER_RELAYS` (`wss://purplepag.es`) and up to 4 `hints` (e.g. an `nprofile`'s relays; public `wss://` ones only, of those `setRelayHintFilter`'s filter keeps: `@stufftr/local/browser` sets it to the device's "Relays named by pages", with `ask` those of relays the reader connected).
  Shared cache: lookups in one tick go out as one request, a pubkey being fetched isn't asked for twice, and one that wasn't found is tried again next time.
  `getCachedProfile(pubkey)` reads the cache.
  The view and feed use them for author and mention names

**Background activity**

- `<str-activity>`: uploads with their progress and relay sends still running, in a corner of the page, which stays usable.
  Added to the page by itself when something starts; place one yourself (e.g. inside your `dark` container) to choose where it lives.
  While relay sends run, leaving the page asks first (`beforeunload`; mobile browsers may not ask)
- `startActivity(label, { detail?, blocksPublish?, warnOnLeave?, hidden?, cancel? })` → `{ update({ label, detail, progress }), done(label?), fail(detail) }`, `getActivities()`, `subscribeActivities(listener)`, `dismissActivity(id)`: report your own background work to it.
  `blocksPublish`: the composer waits for it before publishing (an upload whose link goes into the form) and stops if it failed; `warnOnLeave`: the browser asks before the user leaves the page while it runs (relay sends have it); `hidden`: not listed, for a component showing it itself; `cancel`: shown as ✕ while it runs; your code aborts and calls `dismissActivity(id)`, and a dismissed publish blocker no longer holds publishing.
- `onSignInNeeded((reason) => …)`: called when an upload or the composer needs a signed-in user and there's none (`reason`: `'upload'` or `'publish'`), e.g. to open your signer's login; `requestSignIn(reason)` asks for it from your own code.
  `publishBlockers()`, `waitForPublishBlockers()`: what the composer waits for
- `DEFAULT_ACTIVITY_MESSAGES`, `setActivityMessages(messages)`: its text; `DEFAULT_MEDIA_MESSAGES`, `setMediaMessages(messages)`: the media upload's text (Add media, photo quality, progress, retries)
- Uploads go to the user's Blossom servers (their kind 10063 list), then a field's `blossomServers`, then nostr.build (NIP-98): the next server is tried when one refuses or fails.
  A Blossom upload is authorized once per file (a kind 24242 event for its hash), so its retries don't ask the signer again.
  Location and other metadata are removed first (JPEG, PNG, WebP, HEIC and AVIF photos, MP4 and MOV videos; `withoutMetadata`), unless the field keeps them (`keepMetadata: true`).
  `uploadMedia(file, { config })` does the same from your own code and returns what's known about the file (url, type, sha256, size, dim); `fetchBlossomServers(pubkey)` reads a user's servers.
- Uploads cope with a bad connection: one with no progress for 30 s is aborted, and failed uploads (no connection, stalled, server error) are tried twice more, after 3 s and 10 s or once the browser is back online; with nostr.build each try signs a new NIP-98 token, so a remote signer may ask again.
  Running uploads can be cancelled (✕), and publishing then goes on without them
- Images from a Blossom server that fail to load are tried on the author's other servers by their hash
- Upload later: the media field's "Upload later, on wifi" (offered in a composer with `upload-later`, or in every composer after `setComposerDefaults({ uploadLater: true })`, unless the field sets `uploadLater: false`; remembered in the browser) prepares a photo instead of uploading it: shrunk, hashed, its Blossom authorization signed for 7 days, its final URL known (a Blossom server's: the user's first, else the field's).
  Without a Blossom server (nostr.build chooses the URL) the photo gets a placeholder URL (`pending:<sha256>.<ext>`) and nothing is signed: the post is queued unsigned and signed once the photos are up (the signer is asked then).
  Publishing queues the post with its files in the outbox (`<str-post-outbox>`, composer event `str-post-queued`), which uploads them on wifi or on "Upload now" and publishes the post after.
  The choice is one setting with the post's ▾ "On Wi-Fi only"; the text's "Add media" shows it in its panel, and paste and drop follow it too (`prefersUploadLater`, `rememberUploadLater` of `@stufftr/local/browser`).
  `prepareUploadLater(file, config)` and `uploadPrepared(upload, file)` (the outbox's upload job, registered by the media plugin) do it from your own code
- Photos of a private space: "Encrypt, for a private space" at the media field and in "Add media" (shown while a space is open): they upload when the post is published, encrypted, and only who has the post can open them

**Drafts and posts published later** (the outbox; [@stufftr/local](../local/README.md#the-outbox))

- In composers: `setComposerDefaults({ drafts?, schedule?, uploadLater?, sendWaiting? })` turns "Save draft", "Publish at" and "Upload later, on wifi" on for every composer the page creates (drafts are on by default, the others off; a composer's own attributes still decide), and with `sendWaiting: false` pages don't send what waits by themselves; `composerDefaults()` reads them.
  `publishOrQueue(composer, formData, pubkey, publish, { sendAt? })` publishes, or queues the post in the browser outbox (files that upload later, a later time; in a private space only files can wait), `saveDraft(options)` saves the form as a draft, `openDraft(item)` gives what a composer needs to edit one, `removeDraft(id)` removes it once published.
- Without the components ([@stufftr/posts](../posts/README.md)): `queuePost(outbox, formData, pubkey, publish, { sendAt?, signLater?, space? })`, `saveDraftItem(outbox, { pubkey, manifest, formData, dTag?, space?, draftId? })`, `draftForComposer(outbox, item)`, `draftTitle(formData)` (the form's first text), `signQueuedPost(item)` (the outbox's `sign` job for a post signed after its files are up).
- The outbox itself: `createOutbox(storage, jobs?)`, items `signedItem(…)` and `draftItem(…)`, `captureEvents(publish)` (collects what a publish would send instead of sending it), `nextStep(item)`, `itemActions(item)`, `withState(item, state)`, `isLate(item)`, `waitingFor(item)`, `pendingBytes(item)`, `isInterrupted(item)` (no progress for `INTERRUPTED_AFTER_SECONDS`), `CANCELLED` (a cancelled item's error); storage `memoryStorage()`, `combineStorage(items, files)`.
- In the browser: `browserOutbox()` (the page's one outbox, in IndexedDB), `indexedDbStorage(name?)`, `setBrowserOutboxItems(store)`, `registerOutboxJobs(jobs)`, `startOutboxRunner(outbox?, options?)`, `ensureOutboxRunner()` (call it at the start of a page without posts, so timed posts go out), `connectionConditions()` (`{ wifi }`), `requestPersistentStorage()`; `<str-post-outbox>`'s texts `DEFAULT_OUTBOX_MESSAGES`.
- Event stores beside the relays: `relayStore({ relays?, publishRelays? })`, `memoryStore(name?)`, `publishTo(store)` (the outbox's `publish` job sending to a store)

**Shared into a composer**

- `shareIntoPost({ text?, files? }, { postType?, heading? })`: what was shared from another app into a note, or a post of any post type, to publish or save as a draft; as a share action beside `shareIntoChat`
- `addFilesToComposer(composer, files)`: files into the composer's media field, as if dropped (e.g. shared from another app); false when its manifest has none
- `openComposerItem(composer, id, properties?)`: opens an item of the composer's "⋯" menu from the page's own button, e.g. `openComposerItem(post, 'ai-fill', { text })`; false when the menu doesn't have it
- `hasComposerItem(id)`: whether the page has that item
- `post.restart(values?)` (`<str-post>`): starts the form again from `values` (another preset, a new share); a plain `prefill` change keeps what the user typed
- Post presets ([@stufftr/posts](../posts/README.md#post-presets)): a post type and `StrPost`'s properties under a name.
  `presetOptions`: the `StrPost` properties a preset may set.
  `newPreset`, `duplicatePreset`, `validatePreset`, `presetHiddenRequired(postType, preset.composer)` (the labels of required fields it hides with no value, which can't be published), `presetFromForm`, `sharedFormData`, `presetFormData`, `settingsPresetStore(settings)` (on `localStorageSettings()` for this device, or a sync's `settings`), `PRESET_STORES` (what of them is stored, for the user to choose the place of)
- `applyPreset(post, preset?, shared?)` (async): sets a `<str-post>` up as a preset says (none: back as it was, a kind 1 note): its post type, its properties, and a new start with the preset's values and what was shared (not into fixed fields)
- `postOptionsManifest(postType?)`: `StrPost`'s properties as a manifest, read from the element itself (a property added later shows up by itself) as a contract (`postOptionsSchema`) made a form by `propsForm` (`postOptionsForm`): a checkbox per yes/no one, a text input per text one, a list one per line, "Hide" choosing parts of `PRESET_PARTS` (`hideParts`), and with a post type "Fixed" and "Hidden" choosing its fields (`readonlyFields`, `hideFields`); per-post ones stay out (`NOT_PRESET_OPTIONS`).
  Show it with `<str-post-fields>`; `postOptionsFromForm(value, postType?)` and `postOptionsToForm(options, postType?)` turn its values into a preset's `composer` and back (with the same post type).
  Labels: `POST_OPTION_LABELS`, else the property's name.
  `presetPost(manifest)`: the post type a preset names, as headless code reads it (for its values form).
  `STANDARD_KIND1_POST_ENVELOPE`: the plain note's manifest; `STANDARD_KIND1_POST_MANIFEST`: its post, as headless code reads it

**Installable app** (`split/pwa.js`; [@stufftr/pwa](../pwa/README.md))

- `registerServiceWorker(url?)`, `pwaUpdates()`, `onShare(listener)`, `takeSharedPayload()`, `shareIntoPage(payload)`, `SHARE_EVENT`, `sharedText`, `sharedLinks`, `isEmptyShare`, `registerShareAction`, `installState()`, `promptInstall()`, `isStandalone()`, `buildWebManifest`, `shareTargetEntry`, `themeColorMeta`, `DEFAULT_INSTALL_MESSAGES`, `DEFAULT_UPDATE_MESSAGES`, `DEFAULT_OFFLINE_MESSAGES`
- `pwa-sw.js`: the service worker's parts as a classic script, for an app's own `sw.js`: `importScripts('https://stufftr.org/kit/pwa-sw.js')`, then `StufftrPwa.startServiceWorker({ plan: StufftrPwa.precachePlan([...], 'v1') })` (see `examples/pwa-share`).
  For a worker of your own make, its parts: `appShellHandler(plan, sites?)`, `shareTargetHandler({ action?, page? })`, `handleFetch(event, handlers)`, `precache(plan)`, `deleteOldCaches(plan, app?)`, `onUpdateMessage(event)`, `onNotificationClick(event)`, `putShare(payload)`, `builtPrecachePlan()` (see [@stufftr/pwa](../pwa/README.md))

**Post text**

- A post's text (button, running step, errors) is overridden through its `messages` (`DEFAULT_POST_MESSAGES` of `@stufftr/web/render`)
- `DEFAULT_EDIT_MESSAGES`: the post card's Edit button and edit form (e.g. the note that a non-author's changes go out as a suggestion); set `post.messages` to override any of it
- `DEFAULT_SUGGESTION_MESSAGES`: the card's list of others' suggested changes ("Show with this change"), also through `post.messages`
- `DEFAULT_FEED_MESSAGES`: the feed's text (loading, empty); set `feed.messages` to override any of it

**Publishing a post yourself** (`StrPost`'s `publisher`)

- `runBeforePublish(manifest, formData, { pubkey, publish, choices? })`: runs the publish actions (e.g. the venue's wiki page; `publish` signs and publishes their events, each checked against the action's output contract first), returns `{ tags, formData }`: tags for the post, and the form data with each field's linked wiki page, to build the post again before signing
- `withTags(bundle, tags)`: adds them to every event of the post's bundle
- `setConsentPolicy({ trusts(manifest, ref) })`: which manifests the app trusts; their settings that send data elsewhere (upload servers, search relays) start ticked.
  Default: none (a general app)
- `setConsentMessages({ [settingId]: { label?, withheld?, disabled? } })`: the consent tickboxes' text
- `runAfterPublish(manifest, formData, { pubkey, events })`: once the post is published, runs plugins' after-publish steps (e.g. the list field saving the venue to lists) with the form data `runBeforePublish` returned; returns the errors of those that failed
- `extractPrefillFromEvent(event, manifest)`: an event's values as form data (a `StrPost` in edit mode with the `event` reads them itself)
- `rawEventData(event, relays?)`: what a post's "⋯" menu (`<str-post-menu>`) copies and shows: npub, kind, d tag, tags, naddr/nevent with relay hints, the relays it was found on (`relaysSeenOn(id)`), JSON, signature; `eventTitle(event)` a short name for lists (title, name, d tag or text)

**Posts without the components** (see [@stufftr/posts](../posts/README.md))

- `validateAndCoordinate`, `publishWithHooks`, `signAndPublishBundle`, `DEFAULT_PUBLISH_MESSAGES`, `PublishMessages`: publishing a post made with a manifest
- `manifestRelaysMode()`, `setManifestRelaysMode('allow' | 'ask')`, `relayAnswers()`, `setRelayAnswer(url, answer?)`, `setRelayAnswers(answers)`, `onManifestRelaysChange(listener)`: whether relays named by manifests are asked about per relay on this device (`ask`, the default; not those your site lists in the element's `relays`), or used without asking (`allow`) (#705; also in `<str-post-local>`)
- `advancedMode()`, `setAdvancedMode(on)`, `onAdvancedModeChange(listener)`: the device's advanced mode, which every composer follows (manifests may publish any kind); `DEFAULT_ADVANCED_MODE_MESSAGES`: a switch's text and the warning to show before turning it on
- `buildReply`, `ReplyTarget`, `buildReplyTarget`, `buildThreads`, `FeedThread`, `buildReactionEvent`, `publishReaction`: replies, threads, reactions
- `resolveFeed(query, options?)` (a feed's relay filters, `matches(event)` and `posts(events)`, its lists read), `interactionFilters`, `fetchFeedEvents`: feeds and their interactions
- `formatPrefillAsUpdateComment`, `fieldsNotInUpdates`, `fieldUpdates`, `appliedUpdates`, `withUpdates`: editing with update comments

**Design system**: see [packages/ui](../ui/README.md)

- `registerStyles(tag, css, { mode })`, `unstyled(tag?)`, `clearStyles(tag?)`: add CSS to a component (or `'*'`, every component), or replace all its styles
- `installTokens(document?)`: put the `--str-*` tokens into a document (components do it when they connect)
- `applyTheme(theme, target?)`, `applyPageTheme(theme)` (the page's theme, one at a time), `parseTheme(value)`, `themeCss(theme, selector?)`, `designSystems`: a [theme](../ui/README.md#themes) (design system, seed colors, font, roundness, …) on the page
- `themeJson(theme)`, `parseThemeJson(text)`: a theme as JSON text and back (`{ ok, theme }` or `{ ok: false, error }`), e.g. to keep one
- `publishTheme(theme, { d, title, relays? })`, `fetchTheme(src, relays?)`: [themes on Nostr](../ui/README.md#themes-on-nostr) (kind 36767)
- `readKept(target, key)`, `writeKept(target, key, value)`, `writeKeptAll(target, values)`, `removeKept(target, key)`, `registerKeeper(target, { read, write })`, `keeperOf(target)`: [keeping values](../local/README.md#keeping-values) where the app says (`@stufftr/local`) (`device` built in); `registerNostrKeeper()` (`nostr`: evolustr's settings event all the user's apps share, encrypted to them, written only on their action through a component's own button, only keys a component registered with `registerSharedSetting(key, description)` (listed by `sharedSettings()`), never a page's values) and `registerSettingsKeeper(settings)` (`private`; `startEvolustrSync()` registers its own) from `@stufftr/local/browser`; `ensureCommunityKeepers()` and `registerCommunityKeeper(space)` (`community:<id>`, `communityTarget(id)`: a group space's members share a page's `community` values there, when the page's `host` names the space, `host: { space: { id, name } }`)
- [The user's say](../local/README.md#the-users-say-keepconsent): `writeKeptValue(target, key, value, options?)` and `readKeptValue(target, key)` (asked before a value first leaves this device; a target with no keeper falls back, `community` to the private space while sync runs, else this device), `keepPlace`, `keepPlaces` (one question per page), `keptPlaces()` and `keptFallback()` (where a page's community values can go), `shareKept` ("Use for all apps"), `keepChoices()`, `setKeepChoice(key, keep)`, `setKeepPrompt(prompt)`, `ensureKeepPrompt()` (`@stufftr/local/web/keep`, which the bundle loads: the prompt, `<str-kept-settings>` and the theme editor's `keep`), `KeepChoice`, `KeepQuestion`; a theme: `readKeptTheme`, `shareKeptTheme`, `themeSettings`, `registerThemeSettings()` (its two shared settings; registered when the bundle loads)
- `setLocale(tag)`, `getLocale()`: the language of dates and of the wrapped components' own texts
- `tokensCss()`, `primitivesCss()`, `uiCss()`: the token and primitive stylesheets as text
- `resolveTokens(mode, overrides?)`: every token as a plain value (for canvas or other UI libraries)
- `strClass`, `strPart`: the primitives' class names and the components' part names
- `strIcons`, `NP_ICON_VIEW_BOX`, `iconSvg(name)`: the icon set's SVG paths (Material Symbols), their viewBox, and an icon's markup (class `str-icon`)
- `<str-dialog heading open backdrop-close>`: a modal dialog with a title, Close and its children; `showModal()`, `close()`, a `close` event; parts `dialog`, `header`, `button`
- `<str-lightbox .slides>` with `open(index)`: photos and videos large, with previous/next (buttons, arrow keys, swiping), zoom, full screen and close (the media gallery, `<str-media-view>` and a chat's photos open in it; parts `dialog`, `button`)

**Wiki (NIP-54)**: see [packages/wiki](../wiki/README.md)

- `WIKI_KIND`, `DEFAULT_WIKI_RELAYS`, `STANDARD_WIKI_ENVELOPE` (the standard wiki post type) and `STANDARD_WIKI_MANIFEST` (its post)
- `manifestToWikiEvent`, `wikiEventToManifestData`, `unmappedTableRows`, `buildWikiATag`, `extractExternalIds`, `externalIdLink`, `entityLinks`, `manifestLinks`, `normalizeDTag`
- `defaultResolver`, `collectEntityATags`, `fetchEntityVersions`, `checkEntityDTag`
- `registerManifest`, `getManifest`, `resolveManifestRef`: entity manifests by id, inline, or by a published manifest's `30078:` address
- `pageLinkValue(page)`: a field value linking a wiki page; the posts linking a page are those linking one of `hostLinks(versions)`, and `hostEventOf(versions)` is the page as an entity page's `/host/event` (#698)
- `loadPageNames(links)`: pages' names from their titles (the pages "Add" offers, `composeLinked`); `newestItems(events)`: the newest version of each post
- `selectedFormatFor(manifest, formData)`: the publish format the files picked choose (a format's `select`, the plugins' `describeMedia`); the composer switches to it until the author picks one
- `MEDIA_POST_ENVELOPE`: the photos and videos post type (`media-post-v1`; a NIP-68 picture or a NIP-71 video, its kind chosen by the files picked), for post types of photos of something to `extends`
- `REVIEW_ENVELOPE`: the general review (`review-v1`, kind 34259: stars, a text and photos about anything), for reviews of one sort of thing to `extends`
- `eventMedia(event)`, `mediaOfEvents(events)`: the photos and videos of posts, wherever their kind keeps them (`imeta`, `image`, `r`, links, JSON), each file once; `fetchReferences(targets)`: the posts referencing addresses or event ids (comments included), `referenceFilters(targets, { kinds?, limit? })` its relay filters; `<str-media-gallery>` shows their media (`StrGallery`, texts `DEFAULT_MEDIA_GALLERY_MESSAGES`); the kinds `PICTURE_KIND` (20, NIP-68), `VIDEO_KIND` (21) and `SHORT_VIDEO_KIND` (22, NIP-71); a photo opens in `<str-lightbox>` (see the design system)
- `entityCreatorFor(manifest)`: a plugin's own "+ Create" form in the entity picker for the types it can fill, an action at `entity-create` (the venue plugin creates venue pages from OSM)
- An app's menu (`dashboard`, #718): `<str-app-nav>`; `registerMenuEntries`, `registerMenuSearch`, `manifestMenuSearch`, `ownPostTypeSearch` (the reader's own post types, for a share action's `search`), `navKey`. `split/chat.js` adds the chats to it, and `chatEntryTarget`, `chatEntryId` for what they open
- Manifests that put components together (`dashboard`, #696): `<str-dashboard>`, `<str-render>`; `envelopeToEvent`, `eventToEnvelope`, `isPostType`, `loadForRender` (to draw), `loadManifestAt`, `loadEventPostType`, `fetchManifestAt`, `registerManifestAt`, `manifestLink`, `readManifestLink`, `registerManifestOpener`, `followManifestDrafts`, `manifestDrafts`, `saveManifestDraft`, `keepState`, `registerAddressKeeper`, `mergePersist`, `persistKey` (keeping a page's state, `persist`), and the components they place: `registerComponent`, `getComponent`, `loadComponent`, `listComponents` (see [Plugins](https://stufftr.org/kit/docs/guide/plugins#components)); texts `DEFAULT_DASHBOARD_MESSAGES`, `DEFAULT_MANIFEST_MESSAGES` (`issue(issue)`: a problem `loadForRender` found, as a sentence)
- Writing them (`dashboard-editor`, #697, Q40.2 on #560): `editManifest(post, manifest?, { relays, labels })` (a `<str-post>` becomes the editor of a manifest; one in edit mode given a manifest's own event does it by itself), `manifestOfEvent`, `manifestForm`, `manifestFormEnvelope`, `manifestFormJson`, `manifestOf`, `manifestPublisher`, `<str-spec-editor>`; `checkManifest` (checked too, before publishing), `outdatedComponents`, `unchangedOutdated`, `canMigrateComponent`, `migrateComponent` (components changed since a page was written, ADR-0024); texts `DEFAULT_MANIFEST_MESSAGES`, `DEFAULT_SPEC_EDITOR_MESSAGES`
- `buildEmbed`, `buildPage`, `EMBED_COMPONENTS`, `embedForEvent`, `loadEmbed` (see `@stufftr/embed`); `deploySite(files, options)` (see `@stufftr/nsite`)
- An item in posts' "⋯" menu is an action at `event-menu`; a control shown with events made with a manifest (in a post's card and the wiki page's header, the list plugin's Save button) one at `event-header` with `matches` (see [Plugins](https://stufftr.org/kit/docs/guide/plugins))
- `searchEntities`, `entityTypeAffixes`
- `setEntityPageHref((entity, manifest) => href)`: where an entity's own page opens in your app; a post's view (`<str-wiki-entity-view>`, e.g. a gig's performers) links each page there ("Open page")
- `entityJsonSchema(manifest)`, `resolveEntities(items, { entityManifest, relays })`: entities in form JSON (name and links) and their wiki pages, found by link (`#i`) or name; the others as unlinked values
- `createsPage(entity)`, `createEntityPage(entity, field)`: the picker's publish hook: an unlinked entity's page is created when the post is published (ticked next to the publish button by default when it has links), and the post links it
- `withPageLinks(values, relays?)`: an edited event's picked entities with their own links (`i` tags) back, from their pages, so removing one removes its links; the picker does it on edit

**Venues and the venue hub**

- `searchNominatim`, `fetchOsmElement`, `findVenueEntity`, `syncVenueEntity`
- `configureVenuePlugin({ googleMapsEmbedKey })`: the app's Google Maps Embed API key (free, restrict it to your domain); venues with a Google link then show Google's place card (name, address, rating), loaded when opened, nothing stored.
  Keep keys out of manifests: they're public on Nostr
- `configureVenuePlugin({ createPages: false })`: publishing creates or updates no venue pages unless the author ticks it (over manifests' `input.createPage`), e.g. for automatic imports; existing pages are still linked
- `configureVenuePlugin({ getGooglePlacesKey: async () => key })`: the user's Google Places API key, asked only when a Google Maps short link (`maps.app.goo.gl`, what phones share) is pasted.
  The place is searched by the share text's name and address (or a name the author types), the author picks among several, and it's matched on OpenStreetMap like a long link.
  Only Google's place id is kept (`i gplace:`); Google's point only centres the search and the map (Google's terms allow keeping coordinates 30 days at most).
  The key is never stored, published or logged by stufftr.
  Also `parseGoogleMapsUrl(text)` (a link or a share text), `lookUpShortLink(link)`, `searchGooglePlaces(query, key)`, `googlePlaceIdForVenue(venue)`

**Bookmark lists (NIP-51)**

- `fetchMyLists({ relays? })`, `fetchLists(pubkey, { relays? })`: the bookmarks list (kind 10003, empty until first used) and bookmark sets (kind 30003), without deleted ones
- `addToList(list, item)`, `removeFromList(list, item)`, `createList({ title, description?, items? })`, `deleteList(list)`: publish through the signer (test mode applies); they return a `Result`
- `itemFor(addressOrId)` (also a place's id, `osm:node:1`), `hasItem(list, item, pages?)`: wiki entities count as one item whichever author's version was saved, and with `pages` (`await fetchItemPages([item])`) a place's page and ids too
- `BOOKMARK_LISTS` (default), `CALENDAR_LISTS`, `ListKind`: pass `{ listKind }` to the functions above for another kind of list, e.g. NIP-52 calendars (31924)
- `listField({ saveField, label })`: a `list` field for a manifest
- `itemsToSave(field, { formData, events, manifest? })`, `saveToChoices(choices, items)`: what a `list` field saves after publishing, and saving it (its `afterPublish` hook); `unsavable(field, value, formData, manifest?)`: ticked lists it can't save to yet (neither a page nor an id); `onListPublished(listener)`: lists this page publishes

**Manifest helpers (preload & cache)**

- `fetchManifestByATag(aTag, relays?, fallbackToD?)` — Resolve a NIP-78 `a:` tag (also `<address>#<element id>`, a post type a manifest places inline) and return a `StoredManifest` (cached); another author's at the same d tag only for a bare id or with `fallbackToD: true`.
- `fetchManifestsByATags(aTags[], relays?, fallbackToD?)` — Batch fetch many aTags.
- `fetchManifestForEvent(event, { relays?, registered? })` — The manifest a post or wiki page was made with: its `a` address, else by its manifest label (`registered(id)`, then any author's, only when it fits the event); `{ manifest, source, pubkey? }` or undefined.
- `getCachedManifest(aTag)` — Synchronously read the in-memory manifest cache.
- `clearManifestCache(aTag?)` — Clear cache for a specific `aTag` or the whole cache.

These are re-exported from `@stufftr/signer` and are available from both the ESM and IIFE CDN bundles.

### Preloading a manifest (recommended)

If your page programmatically inserts a `<str-post-feed manifest-ref>` (for example when using `innerHTML` or client-side rendering), preload the manifest first.

ESM example (recommended):

```html
<script type="module">
  import { fetchManifestByATag } from "https://stufftr.org/kit/stufftr.js";

  // Optional: preload the manifest into the in-memory cache so the feed
  // can resolve it synchronously from `manifest-ref` when created.
  await fetchManifestByATag("30078:..." /* aTag */);
  document.body.appendChild(el);
</script>
```

IIFE/global example:

```html
<script src="https://stufftr.org/kit/stufftr.iife.js"></script>
<script>
  const { fetchManifestByATag } = window.Stufftr;
  // Optional: preload into the cache first so the feed reads it from cache.
  fetchManifestByATag("30078:...");
</script>
```

Note: importing the same ESM bundle URL multiple times is safe — the browser will instantiate the module once and reuse it for subsequent imports.
Avoid loading both the ESM and IIFE bundles simultaneously.

## Full Example

```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>stufftr CDN Demo</title>
    <script
      type="module"
      src="https://stufftr.org/kit/stufftr.js"
    ></script>
    <style>
      body {
        font-family: system-ui;
        max-width: 640px;
        margin: 2rem auto;
      }
    </style>
  </head>
  <body>
    <h1>Compose a Post</h1>
    <str-post mode="compose"></str-post>

    <h2>Recent Posts</h2>
    <str-post-feed kinds="[1]"></str-post-feed>
  </body>
</html>
```

## Self-Hosting

Build the bundle locally:

```bash
pnpm install
pnpm build            # build all workspace packages
cd packages/cdn
pnpm build            # outputs dist/stufftr.js + dist/stufftr.iife.js
```

Serve the whole `dist/` folder from any static host (`stufftr.js` loads parts of `<str-tabs>` and the like from `ignite/` beside it).
For sync, it must send `.wasm` files as `application/wasm`, and CORS headers if pages on other sites use it.
The GitHub Actions workflow (`.github/workflows/cdn.yml`) deploys automatically to GitHub Pages on every push to `main`.

<!-- #endregion body -->

## Local Pages Preview (Regression Check)

Build the same artifact that gets deployed to GitHub Pages, including all examples:

```bash
pnpm build:pages
```

This creates `.pages-local/` with:

- CDN bundles (`stufftr.js`, `stufftr.iife.js`)
- `manifest-creator/`
- `examples/basic/`
- `examples/react-demo/`
- `examples/nextjs-demo/`

Preview locally:

```bash
pnpm preview:pages
```

Then open:

- `/` (CDN landing)
- `/examples/` (examples index)
- `/manifest-creator/`

## PR Previews (nsite)

`.github/workflows/pr-preview.yml` deploys (through `nsite-deploy.yml`, below) the same `.pages-local/` tree for every pull request as a named [nsite](https://github.com/nostr-protocol/nips/blob/master/5A.md) (d tag `pr-<number>`), the docs as another (`pr-<number>-docs`), and comments their URLs on the PR.
Previews and the nsite of `main` are built with `NSITE_PACKED=1`, as relays refuse a site with too many files: the examples, the manifest creator, `split/` and `stufftr-chat.js` become about 600 files instead of 1,740 (relay.nsite.lol takes about 780).
Where the bundler would write a file only to pass on what a packed one exports, `scripts/inlineFacades.mjs` loads the packed one directly.
So a bug in loading parts on demand may not show there, and most pages load more at the start (gigs 1.3 MB instead of 0.6, compressed); GitHub Pages keeps the parts.
When no relay takes the preview, the comment says so and the check stays green: it says nothing about the code.
Closing the PR replaces the preview with a "preview removed" page (relay.nsite.lol, which the nsite.lol gateway reads, ignores deletion requests) and deletes it on relays that accept deletions; the gateway may cache pages for up to an hour.
It needs a key used only for previews: its signing secret (nsec or nbunksec) as the `NSITE_PREVIEW_SEC` secret, and its public key (npub or hex) as the `NSITE_PREVIEW_PUBKEY` variable; the workflow file lists the optional settings.
PRs from forks get no preview.

## nsite (main)

`.github/workflows/nsite.yml` publishes `main` on each push (not for Markdown-only changes) under its own key, as named sites whose addresses stay the same on every deploy: `kit` (`nostr-post` before the rename), the same `.pages-local/` tree, packed (examples at `examples/`, the manifest creator at `manifest-creator/`), and `gigs`, gigs on its own, not packed.
The run's summary lists the URLs; without its secret it's skipped.

Keys: previews use a throwaway key whose nsec is the `NSITE_PREVIEW_SEC` secret (every PR's run has it).
The sites on `main` use your sites' key, kept in a bunker: the `NSITE_SEC` secret is an nbunksec (run `nsyte ci`, connect it to the bunker, allow signing kinds 24242 and 35128, and 30078 for the manifests, below), one per repository so each can be revoked alone, and `NSITE_PUBKEY` is the key's public key (npub or hex).
The bunker must be online when the workflow runs.

## Deploying an nsite from another repository

Both workflows deploy through the reusable `.github/workflows/nsite-deploy.yml` (nsyte, pinned and checked against its SHA-256 before it runs), which other public repositories can call: build the site, upload it as an artifact, then

```yaml
deploy:
  needs: build
  uses: stufftr-org/kit/.github/workflows/nsite-deploy.yml@<commit sha>  # it runs with your secret
  with: { artifact: site, name: docs, pubkey: npub1… }  # name: the d tag; empty: the root site
  secrets: { sec: ${{ secrets.NSITE_SEC }} }
```

Inputs: `artifact`, `name`, `pubkey`, `mode` (`deploy`, or `remove`: a "removed" page, `removed-html`, then a deletion where relays accept them), `relays`, `servers`, `gateway`, `nsyte-version` and `nsyte-sha256` (empty: the defaults in the file; another version needs its SHA-256), `fail-on-missing` (fail when a file reached no Blossom server; otherwise each such file is a warning, as the gateway can't serve it; one that only some servers lack is a notice), `refused-ok` (only warn when no relay takes the site).
Outputs: `url`, `published` (`false` when no relay took the site, with `refused-ok`), `files` (how many the site has).

A site is one event that lists every file, about 120 bytes each, and relays refuse large ones: relay.nsite.lol takes 100,000 bytes, about 800 files (measured 2026-12-25); relay.primal.net takes more, but not always.
The workflow publishes again up to three times, and uploads files again that reached no server; against a refused size only fewer files help.

## Publishing manifests and other events from a repository

`.github/workflows/manifests.yml` publishes our manifests (the list is `tools/manifest-creator/publish/manifests.ts`) on each push to `main` that may change one, with the nsites' `NSITE_SEC` and `NSITE_PUBKEY`.
Where one names another of the list, by its id or by an older account's address, the published one names it by the address under `NSITE_PUBKEY`.

It signs and publishes through the reusable `.github/workflows/publish-events.yml`, which other public repositories can call with events of any kind: write one JSON file per event (`{ "kind": 30078, "tags": [["d", "…"]], "content": "…" }`), upload the folder as an artifact, then

```yaml
publish:
  needs: events
  if: github.ref == 'refs/heads/main'
  uses: stufftr-org/kit/.github/workflows/publish-events.yml@<commit sha>  # it runs with your secret
  with: { artifact: events, pubkey: npub1… }  # relays: comma separated, default the kit's
  secrets: { sec: ${{ secrets.NSITE_SEC }} }
```

An event that the relays have as it is isn't published again, so its id stays.
When half of the relays or fewer answer, the job fails and nothing is published.
The bunker must be online and allow signing the events' kinds.
An event you take out of the list stays published; nothing is deleted.

## Development

Watch mode rebuilds on file changes (ESM only, unminified):

```bash
cd packages/cdn
pnpm dev
```

## Bundle Size

| Format | Raw     | Gzipped |
| ------ | ------- | ------- |
| ESM    | ~1.7 MB | about 545 KB |
| IIFE   | ~1.7 MB | about 545 KB |

The library behind the layout and controls isn't in it: `ignite/` loads when one is on the page.

## Filtering <str-post-feed>

`<str-post-feed>` now forwards feed filters directly into Nostr `REQ` filters.

### Supported Filters

- `authors`: pubkeys, or addresses of lists of people (`30000:…`, NIP-51): [authors from lists](https://stufftr.org/kit/docs/guide/posts#authors-from-lists)
- `kinds: number[]`
- `ids: string[]`
- `since: number` (unix timestamp)
- `until: number` (unix timestamp)
- `limit: number`
- `search: string` (relay-dependent, NIP-50)
- `tagFilters: Record<'#tag', string[]>`
- `filter-tags` attribute (string form for tag filters)
- `filters`: several filters, of which a post matches any, with values from Nostr lists; `place`: around a place: [Filters](https://stufftr.org/kit/docs/reference/manifest#filters)

### Universal Tag Filters (`#<tag>`)

Use either `tagFilters` (object) or `filter-tags` (attribute string):

```html
<str-post-feed
  .tagFilters=${{ '#g': ['u09tvw'], '#i': ['osm:node:123'] }}
  limit="20"
></str-post-feed>
```

```html
<str-post-feed
  filter-tags="#g:u09tvw,#i:osm:node:123"
  limit="20"
></str-post-feed>
```

This rewrites to a relay query like:

```json
{ "kinds": [1], "limit": 20, "#g": ["u09tvw"], "#i": ["osm:node:123"] }
```

### Geohash and OSM Examples

```html
<str-post-feed filter-tags="#g:u09tvw" limit="20"></str-post-feed>
<str-post-feed filter-tags="#i:osm:node:123" limit="20"></str-post-feed>
```

### Agenda (NIP-52 calendar events)

`<str-calendar-agenda>` (from `@stufftr/calendar`, in the bundle) shows calendar events of a date window under day headings, sorted by when they start, or a month as a grid:

```html
<str-calendar-agenda from="2026-10-21" days="7"></str-calendar-agenda>
<str-calendar-agenda view="month" filters='[{ "#t": "punk" }]' place='{ "near": "u09t" }'></str-calendar-agenda>
<str-calendar-agenda filters='[{ "addresses": { "$list": "31924:<pubkey>:<d-tag>" } }]'></str-calendar-agenda>
```

The days become a `#D` filter, the day tags `@stufftr/plugin-date` writes, and a calendar's events are asked for by address.
See the [calendar README](../calendar/README.md) for its attributes.
Events keep their comments, reactions and actions: RSVP, Add to calendar and `.ics`.
A post linking a calendar event (`nostr:naddr…`) shows it as `<str-calendar-event>`.

`<str-post-feed>` itself takes `layout` (how posts are laid out; the agenda is one) and `trustedEditors` (whose update comments apply besides each post's author and named editors).

### Advanced: Multiple REQ Filters

```html
<script type="module">
  const feed = document.querySelector("str-post-feed");
  feed.filters = [
    { kinds: [1], "#g": ["u09tvw"], limit: 20 },
    { kinds: [30023], "#t": ["review"], limit: 20 },
  ];
</script>
```

Relays receive one `REQ` with multiple filter objects:

```json
[
  "REQ",
  "subId",
  { "kinds": [1], "#g": ["u09tvw"] },
  { "kinds": [30023], "#t": ["review"] }
]
```

See [plugin-geo](../plugin-geo/README.md) and [plugin-venue](../plugin-venue/README.md) for details on emitted tags.
