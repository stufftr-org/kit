# @stufftr/wiki

NIP-54 collaborative wiki entities (`kind:30818`) for the stufftr toolkit.

---

## Table of contents

- [What are wiki entities?](#what-are-wiki-entities)
- [Quick start (CDN)](#quick-start-cdn)
- [Installation](#installation)
- [Entity manifest](#entity-manifest)
  - [Templates, derived links and other manifest keys](#templates-derived-links-and-other-manifest-keys)
  - [Unknown and newer fields](#unknown-and-newer-fields)
- [Entity manifest references and the venue hub](#entity-manifest-references-and-the-venue-hub)
- [Review manifest](#review-manifest)
- [Two-hop review queries](#two-hop-review-queries)
- [Web components](#web-components)
- [React wrappers](#react-wrappers)
- [API reference](#api-reference)
- [Architecture](#architecture)
- [Resolver customisation](#resolver-customisation)

---

## What are wiki entities?

| Feature        | NIP-78 (kind:30078)         | NIP-54 (kind:30818)               |
| -------------- | --------------------------- | --------------------------------- |
| Purpose        | App-private structured data | **Collaborative wiki pages**      |
| Authorship     | Single pubkey               | **Any pubkey** can contribute     |
| Resolution     | Latest event wins           | Custom resolver (newest, WoT, …)  |
| Content format | JSON in content             | **Djot** prose + structured table |
| Discovery      | `#d` filter                 | `#d`, `#t`, `#i` (external IDs)   |

A wiki entity is a collaborative document where **many pubkeys each publish their own version** of a `kind:30818` event with the same `d-tag` slug.
Clients run a _resolver_ to pick the canonical version.
A review or rating then cites the entity via `["a", "30818:<pubkey>:<dTag>"]` tags.

---

## Quick start (CDN)

```html
<!-- 1. Load the bundle (registers all custom elements) -->
<script
  type="module"
  src="https://stufftr-org.github.io/kit/stufftr.js"
></script>

<!-- 2. Define your post type -->
<script type="module">
  import { builtInPost } from "https://stufftr-org.github.io/kit/stufftr.js";

  const field = (type, props) => ({ type, props, children: [] });
  const BEER_ENVELOPE = {
    $schema: "stufftr:manifest@0.1.0",
    id: "beer-entity-v1",
    version: "1.0.0",
    metadata: { name: "Beer" },
    body: [
      {
        format: "json-render@0.24",
        spec: {
          root: "post",
          elements: {
            post: { type: "StrPost", props: {}, children: ["title", "style", "abv", "description"] },
            title: field("StrText", {
              label: "Name",
              type: "string",
              required: true,
              mapTo: [{ kind: 30818, target: "tag", tagName: "title" }],
            }),
            style: field("StrText", {
              label: "Style",
              type: "string",
              mapTo: [{ kind: 30818, target: "tag", tagName: "t" }],
            }),
            abv: field("StrNumber", {
              label: "ABV %",
              type: "number",
              mapTo: [{ kind: 30818, target: "table" }],
            }),
            description: field("StrTextarea", {
              label: "Description",
              type: "string",
              mapTo: [{ kind: 30818, target: "content" }],
            }),
          },
        },
      },
    ],
  };
  const BEER = builtInPost(BEER_ENVELOPE);
  document.getElementById("view").manifest = BEER;
  document.getElementById("composer").manifest = BEER;
</script>

<!-- 3. Drop in the elements -->
<str-wiki-view id="view" entity-id="pliny-the-elder"></str-wiki-view>
<!-- or by address, e.g. from a link: address="30818:<pubkey>:pliny-the-elder" (the entity, any author's version) -->
<str-wiki-composer id="composer" auto-publish></str-wiki-composer>
```

---

## Installation

```bash
# pnpm
pnpm add @stufftr/wiki

# npm
npm install @stufftr/wiki
```

### Subpath exports

| Import                   | Contents                                                     |
| ------------------------ | ------------------------------------------------------------ |
| `@stufftr/wiki`       | Coordinator functions, `publishWikiPage` (with plugins' publish steps), types |
| `@stufftr/wiki/web`   | `<str-wiki-view>` and `<str-wiki-composer>` Lit elements; registers `<str-wiki-view>` as the kind view of 30818, so posts linking a page (`nostr:naddr…`) show it |
| `@stufftr/wiki/react` | `<WikiView>` and `<WikiComposer>` React wrappers             |

---

## Entity manifest

Define the shape of your entity.
Each field's `mapTo.target` determines where its data lives:

| `target`    | Where data is stored                                | Use for                                               |
| ----------- | --------------------------------------------------- | ----------------------------------------------------- |
| `'tag'`     | Nostr event `tags` array only — relay-filterable    | `title`, `t` (style), `a` (cross-refs), `i` (ext IDs) |
| `'table'`   | A row in a Djot pipe table in `content` — not a tag | Numeric/structured fields: ABV, IBU, city, country    |
| `'content'` | Prose text appended after the table in `content`    | Description, notes, free text                         |

Each field goes to exactly one location — no duplication.

Manifests are envelopes around a json-render spec ([MANIFEST.md](../../MANIFEST.md#the-envelope)); the views and composers take the post `loadEnvelope` or `builtInPost` gives:

```typescript
import type { Envelope, SpecElement } from "@stufftr/manifest/envelope";
import { builtInPost } from "@stufftr/manifest/envelopeLoader";

const field = (type: string, props: Record<string, unknown>): SpecElement => ({ type, props, children: [] });

export const BEER_ENVELOPE: Envelope = {
  $schema: "stufftr:manifest@0.1.0",
  id: "beer-entity-v1",
  version: "1.0.0",
  metadata: { name: "Beer" },
  body: [
    {
      format: "json-render@0.24",
      spec: {
        root: "post",
        elements: {
          post: {
            type: "StrPost",
            props: {},
            children: ["title", "style", "abv", "ibu", "external_ids", "description"],
          },
          title: field("StrText", {
            label: "Beer Name",
            type: "string",
            required: true,
            mapTo: [{ kind: 30818, target: "tag", tagName: "title" }],
          }),
          style: field("StrSelect", {
            label: "Style",
            options: [
              { value: "ipa", label: "IPA" },
              { value: "double-ipa", label: "Double IPA" },
              { value: "stout", label: "Stout" },
              { value: "lager", label: "Lager" },
            ],
            mapTo: [{ kind: 30818, target: "tag", tagName: "t" }],
          }),
          abv: field("StrNumber", { label: "ABV %", type: "number", mapTo: [{ kind: 30818, target: "table" }] }),
          ibu: field("StrNumber", { label: "IBU", type: "number", mapTo: [{ kind: 30818, target: "table" }] }),
          external_ids: field("StrText", {
            label: "External IDs",
            placeholder: "untappd:beer:4892",
            type: "string",
            mapTo: [{ kind: 30818, target: "tag", tagName: "i" }],
          }),
          description: field("StrTextarea", {
            label: "Description (Djot)",
            type: "string",
            mapTo: [{ kind: 30818, target: "content" }],
          }),
        },
      },
    },
  ],
};

export const BEER_MANIFEST = builtInPost(BEER_ENVELOPE);
```

### Templates, derived links and other manifest keys

`StrPost`'s `titleTemplate` and `dTagTemplate` scope slugs (`"{name}-(beer)"` → `bitcoin-beer`, so a beer doesn't collide with the article about Bitcoin); `wikiConfig` declares links derived from the entity's data, and a lead (`lead`: tag-only fields as `Label: value` lines before the infobox, for clients that show only the text).
Publishing a page goes through `publishPost` of `@stufftr/posts` like any post; the wiki's kind publisher for 30818 (`publishedWikiPage`, registered with `@stufftr/wiki/components`) gives the event it built the page's Djot content (`manifestToWikiEvent`), keeping its other tags.
All manifest keys, including the picker's and the venue field's, are documented in [MANIFEST.md](../../MANIFEST.md#wiki-entity-manifests).
Functions for them: `entityDTagFor`, `entityTitleFor`, `checkEntityDTag`, `checkEntitySlug` (a taken slug's first free qualifier among candidates), `distinguishingSuggestions` (other fields' values, with fields' own qualifiers first, e.g. a profile handle from the plugins' `qualifiers` hook), `entityTypeAffixes`, `manifestLinks`.

`wikiConfig` is this package's part of the manifest format: importing `@stufftr/wiki` registers its JSON Schema (`WIKI_CONFIG_SCHEMA`) with `registerManifestPart`, so `loadEnvelope` checks it on `StrPost`; each derived link needs an `id`.
The template functions (`interpolateTemplate`, `templateText`, `templateFieldIds`) are `@stufftr/manifest/template`'s, exported here too.

### Unknown and newer fields

Readers may have an older manifest than the writer.
`wikiEventToManifestData` reads the fields the manifest knows; `addToFormData(formData, additions)` adds values to them (new list items, empty fields), as the composer's `additions` does.
`unmappedTableRows(event, manifest)` returns the infobox rows it doesn't, and `<str-wiki-view>` shows them under "All data".
Nothing is lost.

`<str-wiki-view>` shows the page's text with its field's plugin (Markdown formatted), loading the manifest's plugins where the app has `@stufftr/web` (`loadPluginsFor`); its "Links" row leaves out links a field shows already (e.g. "Listen" with its players).

### Generated Nostr event

```json
{
  "kind": 30818,
  "tags": [
    ["d", "pliny-the-elder"],
    ["title", "Pliny the Elder"],
    ["t", "Double IPA"],
    ["i", "untappd:beer:4892"]
  ],
  "content": "| Field | Value |\n|-------|-------|\n| ABV % | 8.0 |\n| IBU   | 100   |\n\nA legendary West Coast Double IPA brewed by Russian River Brewing Company."
}
```

A [group](../../MANIFEST.md#groups) (`StrGroup`, target `table`) is a table of its own after the infobox: a column per field of the group, entities as wikilinks, and a tag per row for the fields that map to one.
Fields shown by a [rule](../../MANIFEST.md#showing-and-hiding) are written and required only while it holds.

The table's separator row has no inner spaces (`|---|---|`): Djot reads `| --- |` as a data row.
Tables written that way by older versions are still read correctly.

---

## Entity manifest references and the venue hub

Pickers and venue fields refer to an entity manifest by a published `30078:` address, an inline object or a registered id: `resolveManifestRef(ref)` (`@stufftr/manifest/registered`) fetches and remembers it, `getManifest(ref)` returns a known one, `registerManifest(manifest)` registers one.
An entity manifest's `extends` parents are merged in: registered ids first, else fetched from relays (`getManifest` returns undefined until `resolveManifestRef` has looked them up).
`@stufftr/plugin-venue` uses a wiki entity as the hub for a venue's data, filled from OpenStreetMap when a review is published.
See [MANIFEST.md](../../MANIFEST.md#referencing-entity-manifests) and [the venue hub](../../MANIFEST.md#venue-hub).

---

## Review manifest

Reviews cite the wiki entity with the `StrEntity` field (`@stufftr/plugin-wiki-entity`).
The picker emits an `["a", "30818:<pubkey>:<dTag>"]` tag and copies all `i` (external ID) tags from the entity for cross-platform discovery.

```typescript
// Envelope and field() as in the entity manifest above
export const BEER_REVIEW_ENVELOPE: Envelope = {
  $schema: "stufftr:manifest@0.1.0",
  id: "beer-review-v1",
  version: "1.0.0",
  metadata: { name: "Beer review" },
  body: [
    {
      format: "json-render@0.24",
      spec: {
        root: "post",
        elements: {
          post: { type: "StrPost", props: {}, children: ["beer", "rating", "review_text"] },
          // StrEntity is registered by @stufftr/plugin-wiki-entity; entityManifest is the entity type:
          // its manifest's 30078: address, a registered id, or the manifest itself
          beer: field("StrEntity", {
            label: "Beer",
            type: "ref[]",
            schema: { maxItems: 1 },
            entityManifest: "beer-entity-v1",
            required: true,
            mapTo: [{ kind: 1, target: "tag", tagName: "a" }],
          }),
          rating: field("StrStars", {
            label: "Rating",
            type: "number",
            schema: { maximum: 5 },
            mapTo: [{ kind: 1, target: "tag", tagName: "rating" }],
          }),
          review_text: field("StrTextarea", {
            label: "Review",
            type: "string",
            required: true,
            mapTo: [{ kind: 1, target: "content" }],
          }),
        },
      },
    },
  ],
};
```

---

`<str-wiki-view>` draws the page's post type with its values (#698): `<str-post-form mode="view">` from `@stufftr/web/render`, which the app loads (the CDN bundle does; the wiki package doesn't depend on render), with the page's versions as `/host/event`.
So its fields show with their view elements, and its lists (see [MANIFEST.md](../../MANIFEST.md#lists-on-an-entity-page)), e.g. a brewery's beers, a venue's reviews, photos and videos and upcoming events, list the posts linking the page, with "Add" (`composeLinked`) linking it.
The standard wiki type has no post view: its only field is the article text.

The page's header has the "⋯" menu posts have (copy its address, raw data, Embed / Share, …) when `@stufftr/web` is loaded; `hide-menu` leaves it out.

The picker's props (`entityManifest`, `relays`, `minSearchLength`, `emitExtraTags`) are listed in [MANIFEST.md](../../MANIFEST.md#component-props); fields that reference entities in roles (e.g. a beer's breweries and where it was brewed) in [References with a role](../../MANIFEST.md#references-with-a-role).
`pickedEntities(value)` lists the picked entities of a field (`ref[]`, one with `maxItems: 1`, or a single one read back).
`takesSeveral(field)` says whether it takes several, `pickerValue(field, entities)` shapes them as the field holds them (a list for `ref[]`).

"+ Create" (also "Create page" on a picked entity without one) opens `StrPost` composing the entity type, prefilled with the name (its `StrWikiSlug` asks for a detail when the name is taken).
It doesn't publish: its `publisher` hands the page to the picker, so its "Add" picks the filled-in page as an entity without a page yet, and the page is published together with the post (a checkbox next to the publish button, like the [venue hub](../../MANIFEST.md#venue-hub)'s), one more event to sign.
When the post then fails (a relay, the signer), publishing again links the pages already made instead of making them again: those made in this browser session, and after a reload the user's own page with the entity's name and links at its slug.
That's unless a plugin registered its own form for that type as an action at the place `entity-create` (`registerAction({ id, place: 'entity-create', tagName, matches })`, `@stufftr/plugins/actions`): a custom element with `manifest`, `query` and `relays` properties that dispatches `wiki-entity-created` with `{ dTag, pubkey, displayName }` once the entity exists.
`@stufftr/plugin-venue/web` registers one for venue pages (entity manifests with `sources.osm` fields): search OpenStreetMap, then create or link the page.
Without `entityManifest` the picker searches all wiki articles and can't create entities.

Plugins add controls to pages: an action at `event-header` (`registerAction({ id, place: 'event-header', tagName, matches })` of `@stufftr/plugins/actions`, re-exported here) names a custom element with `target` (the shown version's address, `30818:<pubkey>:<d-tag>`) and `manifest` properties, which `<str-wiki-view>` shows next to the title for the manifests `matches` accepts (`actionsFor('event-header', manifest)` lists them).
Entity manifests resolve with `@stufftr/manifest/registered`, so plugins don't depend on this package, see [PLUGINS.md](../../PLUGINS.md#actions).

---

## Two-hop review queries

Because **many pubkeys** can each publish a `kind:30818` for the same slug, a review might cite any of their `a` tags.
Use `collectEntityATags` to aggregate all canonical `a` values before querying:

```typescript
import { fetchEvents } from "@stufftr/signer";
import { collectEntityATags } from "@stufftr/wiki";

// Step 1 — find all pubkeys that published this entity
const entities = await fetchEvents({
  kinds: [30818],
  "#d": ["pliny-the-elder"],
});

// Step 2 — collect every "30818:<pubkey>:<dTag>" string
const aTags = collectEntityATags(entities);
// => ["30818:ab12…:pliny-the-elder", "30818:ef34…:pliny-the-elder", …]

// Step 3 — fetch all reviews that cited any version
const reviews = await fetchEvents({ "#a": aTags });
```

---

## Web components

### `<str-wiki-view>`

Displays a resolved wiki entity and its article, with:
- its post type's fields and lists, drawn by `<str-post-form mode="view">` (`@stufftr/web/render`, loaded by the app) with the winning version's values: each field by its view element (links as players, a venue with its map, stars, hashtags);
- a Links row: external IDs (OpenStreetMap, Google Maps, …), `r` URL tags and the manifest's [derived links](../../MANIFEST.md#derived-links);
- the attribution line from a `source` tag;
- contributors and all versions;
- a collapsed "All data" section: table rows the manifest doesn't know, all tags and the source;
- next to the title, plugins' controls for the manifest (actions at `event-header`), e.g. Save to lists for manifests with [`lists`](../../MANIFEST.md#saving-to-lists) (`@stufftr/list/web`).

| Attribute / Property        | Type                        | Description                                                   |
| --------------------------- | --------------------------- | ------------------------------------------------------------- |
| `entity-id` / `entityId`    | `string`                    | Entity d-tag (slug) to load                                   |
| `entity-i-id` / `entityIId` | `string`                    | External ID to look up (`i` tag) — triggers two-hop query     |
| `manifest`                  | `NostrPostManifest`         | The post type (the post `loadEnvelope` or `builtInPost` gives). Without it, the page's own manifest is looked up ([how](../../MANIFEST.md#which-manifest-an-event-was-made-with)), else `STANDARD_WIKI_MANIFEST` |
| `event`                     | `WikiEvent`                 | Show this version instead of fetching (property only)         |
| `relays`                    | `string[]`                  | Override relay list (property only)                           |
| `resolver`                  | `WikiResolverFunction`      | Custom resolver (property only)                               |
| `messages`                  | `Partial<WikiViewMessages>` | Override user-facing text, e.g. translations (property only)  |

The English defaults are exported from `@stufftr/wiki/web` as `DEFAULT_WIKI_VIEW_MESSAGES` and `DEFAULT_WIKI_COMPOSER_MESSAGES` (types `WikiViewMessages`, `WikiComposerMessages`).

**Slots:**

| Slot      | Shown when      |
| --------- | --------------- |
| `loading` | Fetching events |
| `empty`   | No events found |
| `error`   | Fetch failed    |

### `<str-wiki-composer>`

A form for creating or editing a wiki entity.
Pre-fills from the resolved event when `entityId` is set.

| Attribute / Property           | Type                | Description                               |
| ------------------------------ | ------------------- | ----------------------------------------- |
| `entity-id` / `entityId`       | `string`                        | Existing entity to pre-fill and fork                          |
| `manifest`                     | `NostrPostManifest`             | Field definitions (property only)                             |
| `baseEvent`                    | `WikiEvent`                     | Edit from this version instead of the newest (property only)  |
| `prefill`                      | `Record<string, unknown>`       | Initial values for a new entity (property only)               |
| `additions`                    | `Record<string, unknown>`       | Values added to the loaded version (`addToFormData`: lists get the new items, empty fields the value), e.g. links a post has that the page lacks; set with `entityId` (property only) |
| `relays`                       | `string[]`                      | Relays to load from and publish to (property only)            |
| `auto-publish` / `autoPublish` | `boolean`                       | Publish automatically using NIP-07 signer                     |
| `messages`                     | `Partial<WikiComposerMessages>` | Override user-facing text, e.g. translations (property only)  |
| `manifest-ref` / `manifestRef` | `string`                        | The published manifest's address; pages link it with an `a` tag (they always carry its label) |

Publishing goes to `relays` plus the author's own relays (NIP-65).
The publish actions' summaries (e.g. the venue's "Also create/update the venue's wiki page") and the consent tickboxes of settings that send data elsewhere show next to the publish button, as in `<str-post-composer>`, and `beforePublish` actions run before the event is signed.
For a new entity the composer checks that the slug is free.
When it isn't, it picks the first distinguishing detail whose slug is free (fields' plugin `qualifiers` first, e.g. a profile's handle, then other fields' values such as a genre), until the user edits the detail themselves.
While the signer has a pending request (e.g. an approval in a remote signer like Amber), "Waiting for your signer to approve…" shows next to the button (`SIGNING_EVENT` from `@stufftr/signer`; text: `waitingForSigner`).

**Events emitted:**

| Event                     | `detail`             | Description                                        |
| ------------------------- | -------------------- | -------------------------------------------------- |
| `str-wiki-submit`       | `{ event, dTag, formData, manifest }` | Unsigned event ready (when `autoPublish` is false); the publish actions haven't run: call `runBeforePublish` and add its tags, and `runAfterPublish` once it's published |
| `str-wiki-published`    | `{ event, results, dTag }` | Event signed and published, and plugins' after-publish steps ran (one that failed is shown, the page stays published); `event` is the unsigned event, `results` `{ signedEvent, publishResults }` |
| `str-wiki-error`        | `{ error }`          | Error during sign/publish                          |
| `str-wiki-field-change` | `{ fieldId, value }` | A field value changed                              |

---

### The page's parts (#698)

`@stufftr/wiki/components` registers what a wiki post type's spec places (see [MANIFEST.md](../../MANIFEST.md#wiki-entity-manifests)), each with its element in `@stufftr/wiki/web`:

| Type | Element | What it draws |
| --- | --- | --- |
| `StrWikiArticle` (field `wiki-article`) | `<str-wiki-article>` (view), the Markdown editor (input) | The page's text as its article, without the field's label |
| `StrWikiHeader` | `<str-wiki-header>` | Title, contributors, plugins' `event-header` controls, the `<str-post-menu>` (`hideMenu`) |
| `StrWikiInfobox` | `<str-wiki-infobox>` | A box around its children, beside the article on wide screens |
| `StrWikiLinks` | `<str-wiki-links>` | External links (`i`, `r`, the post type's links) and `source` attributions |
| `StrWikiVersions` | `<str-wiki-versions>` | Every author's version; all the shown one's data (other infobox rows, tags, source); while editing, "Edit from this version" sets the `StrPost`'s `event` to that version |
| `StrWikiSlug` | `<str-wiki-slug>` | While composing: whether the page's d-tag is free; when taken, a distinguishing detail (suggestions from the fields) that sets the `StrPost`'s `dTag` to the qualified d-tag. Only warns for now (Q23 on #698); text in `DEFAULT_WIKI_SLUG_MESSAGES` (`messages`) |

The slug reads the values of the `<str-render>` drawing it and checks with `checkEntitySlug` (main entry), taking `relays`.
The header, links and versions take `address` (any version's, on a page `/host/event/address`) and `relays`, and read the page with `wikiPageAt(address, relays)` (main entry; `wikiPageOf(dTag, relays)` from a d-tag, e.g. an app's route): every author's version of its d-tag and the resolver's pick, fetched once per page while it is open (`forgetWikiPages()` after publishing).
Their text is in `DEFAULT_WIKI_PAGE_MESSAGES` (`messages` property).
The same entry registers the wiki's kind reader for 30818 (`registerKindReader`, so `StrPost` with a page's address shows that page) and `STANDARD_WIKI_ENVELOPE` as the post type of pages made without one (`registerKindPostType`).
Parts: `header`, `title`, `badge`, `infobox`, `links`, `sources`, `data`, `versions`, `article`.

### `StrEntities` and `<str-entity-list>`

`StrEntities` (registered by `@stufftr/wiki/components`) lists wiki pages of one type linking the viewed page, e.g. a brewery's beers: props `label`, `kind` (default 30818), `dTagSuffix` (pages of one type, by the end of their d-tag, e.g. `-beer`), `role` (only pages whose role row, this field id, links the viewed page), `links` (`{ "$state": "/host/event/links" }`), and the other lists' props (`authors`, `limit`, `lockFilters`, …).
Its element is `<str-entity-list>` (`@stufftr/wiki/web`): a `<str-post-feed>` of `@stufftr/web`, which the app loads (the CDN bundle does), with the list's own rule as its `itemFilter`; the role prop is `roleField` there (an element's `role` is ARIA's).
The rule is in the main entry: `entityListMatches(event, rule)`, `entityListFilters(source)`, `linkedPageTags(links)`.

## React wrappers

```tsx
import { WikiView, WikiComposer } from "@stufftr/wiki/react";

function App() {
  return (
    <>
      <WikiView entityId="pliny-the-elder" manifest={BEER_MANIFEST} />
      <WikiComposer
        entityId="pliny-the-elder"
        manifest={BEER_MANIFEST}
        autoPublish
        onPublished={(event) => console.log("Published!", event)}
      />
    </>
  );
}
```

---

## API reference

### `manifestToWikiEvent(manifest, formData, config?)`

Converts a manifest + user-filled form data into an unsigned `kind:30818` Nostr event.

```typescript
function manifestToWikiEvent(
  manifest: NostrPostManifest,
  formData: Record<string, unknown>,
  config?: WikiEventConfig,
): UnsignedNostrEvent;

interface WikiEventConfig {
  dTag?: string; // override the d-tag slug (default: from the post's templates, else the title)
  title?: string; // override the title tag
  pubkey?: string;
  createdAt?: number;
}
```

### `wikiEventToManifestData(event, manifest)`

Parses a `kind:30818` event back into a plain object keyed by field IDs.
Each field is read from its canonical location — `target: 'tag'` fields from the event tags, `target: 'table'` fields from the Djot table in `content`, `target: 'content'` fields from prose.
Also returns `__dTag` for building `a` tags.

```typescript
function wikiEventToManifestData(
  event: WikiEvent,
  manifest: NostrPostManifest,
): Record<string, unknown>;
```

### `unmappedTableRows(event, manifest)`

Infobox rows whose key is neither a field id nor a label of the manifest's `table` fields, as `[key, value]` pairs.

```typescript
function unmappedTableRows(event: WikiEvent, manifest: NostrPostManifest): Array<[string, string]>;
```

### `buildWikiATag(pubkey, dTag)`

```typescript
function buildWikiATag(pubkey: string, dTag: string): string;
// => "30818:<pubkey>:<dTag>"
```

### `extractExternalIds(event)`

Returns all `i` tag values from a wiki event.

```typescript
function extractExternalIds(event: WikiEvent): string[];
```

### `normalizeDTag(input)`

Converts a human-readable title into a URL-safe d-tag slug.

```typescript
function normalizeDTag(input: string): string;
// "Pliny the Elder!" => "pliny-the-elder"
```

### `defaultResolver(events)`

Returns the newest non-deferred event.
Falls back to all events if all are deferred.

```typescript
const defaultResolver: WikiResolverFunction;
// type WikiResolverFunction = (events: WikiEvent[]) => WikiEvent | null;
```

### `collectEntityATags(events)`

Builds `"30818:<pubkey>:<dTag>"` strings from a list of wiki events — for second-hop review queries.

```typescript
function collectEntityATags(events: WikiEvent[]): string[];
```

### Constants

```typescript
const WIKI_KIND = 30818;
const DEFAULT_WIKI_RELAYS: string[]; // wikifreedia.xyz, nos.lol, relay.damus.io
const STANDARD_WIKI_ENVELOPE: Envelope; // article text only, for plain NIP-54 articles
const STANDARD_WIKI_MANIFEST: NostrPostManifest; // its post, as headless code reads it
```

---

## Architecture

### Storage strategy (single source of truth)

Each field maps to exactly **one** storage location — no dual-write:

| `mapTo.target` | Written to                              | Read from               |
| -------------- | --------------------------------------- | ----------------------- |
| `'tag'`        | Nostr event `tags` array                | `tags` array            |
| `'table'`      | Djot pipe table row in `content`        | Djot table in `content` |
| `'content'`    | Prose text after the table in `content` | Prose in `content`      |

The Djot table makes structured (`table`) fields readable in any wiki client that doesn't know about your manifest.
Relay-filterable fields (`t`, `i`, `title`, `a`) use `'tag'` so they can be queried via relay filters.
Apps that write via `manifestToWikiEvent` are losslessly round-trippable via `wikiEventToManifestData`.

### d-tag normalisation

`normalizeDTag` lowercases, converts spaces to hyphens, strips non-letter/digit characters (preserving Unicode letters), collapses consecutive hyphens, and trims.

### Resolver and `defer` / `fork`

Events with a `["a", "...", "", "defer"]` or `["e", "...", "", "defer"]` marker signal that the author defers to another version.
`defaultResolver` excludes these unless all events are deferred (in which case it falls back to all of them, newest first).

---

## Resolver customisation

```typescript
import type { WikiResolverFunction } from "@stufftr/wiki";

// Web-of-Trust example: prefer events from followed pubkeys
function makeWotResolver(followedPubkeys: Set<string>): WikiResolverFunction {
  return (events) => {
    const trusted = events.filter((e) => followedPubkeys.has(e.pubkey));
    const pool = trusted.length > 0 ? trusted : events;
    return pool.reduce(
      (newest, e) => (e.created_at > newest.created_at ? e : newest),
      pool[0],
    );
  };
}

// Wire it to the web component
const view = document.getElementById("wiki-view");
view.resolver = makeWotResolver(new Set(myFollows));
```
