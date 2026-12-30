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
- [`/react`](#react)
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
  src="https://stufftr.org/kit/stufftr.js"
></script>

<!-- 2. Define your post type -->
<script type="module">
  import { registerManifestAt } from "https://stufftr.org/kit/stufftr.js";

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
  // Known by its id without relays (or use a published manifest's 30078: address)
  registerManifestAt(BEER_ENVELOPE.id, BEER_ENVELOPE);
</script>

<!-- 3. Drop in the elements -->
<str-wiki-page entity-id="pliny-the-elder" post-type="beer-entity-v1"></str-wiki-page>
<!-- or by address, e.g. from a link: address="30818:<pubkey>:pliny-the-elder" (the entity, any author's version) -->
<str-post mode="compose" post-type="beer-entity-v1"></str-post>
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
| `@stufftr/wiki`       | Coordinator functions, `publishWikiPage` (with plugins' publish steps), `WIKI_ARTICLE_FIELD` (the field of a page's text) and `wikiArticleInput` (its input: the Markdown field's, described as the article), types |
| `@stufftr/wiki/web`   | `<str-wiki-page>` and the page's parts (Lit elements); registers `<str-wiki-page>` as the kind view of 30818, so posts linking a page (`nostr:naddr…`) show it |
| `@stufftr/wiki/components` | Registers the page's parts as components, `str-wiki-page`, the kind reader and the kind publisher of 30818 |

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

Manifests are envelopes around a json-render spec ([Manifest reference](https://stufftr.org/kit/docs/reference/manifest#the-envelope)); headless code takes the post `loadEnvelope` or `builtInPost` gives, `StrPost` the envelope by its id (registered) or address (published):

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
All manifest keys, including the picker's and the venue field's, are documented in [Manifest reference](https://stufftr.org/kit/docs/reference/manifest#wiki-entity-manifests).
Functions for them: `entityDTagFor`, `entityTitleFor`, `checkEntityDTag` (`taken`, `free` or `unknown` by `@stufftr/local`'s quorum rule: free when at least 2 relays answered without one, #717), `wikiPageCheck` (the check before publishing a page, registered for 30818), `checkEntitySlug` (a taken slug's first free qualifier among candidates), `distinguishingSuggestions` (other fields' values, with fields' own qualifiers first, e.g. a profile handle from the plugins' `qualifiers` hook), `entityTypeAffixes`, `manifestLinks`.

`wikiConfig` is this package's part of the manifest format: importing `@stufftr/wiki` registers its JSON Schema (`WIKI_CONFIG_SCHEMA`) with `registerManifestPart`, so `loadEnvelope` checks it on `StrPost`; each derived link needs an `id`.
The template functions (`interpolateTemplate`, `templateText`, `templateFieldIds`) are `@stufftr/manifest/template`'s, exported here too.

### Unknown and newer fields

Readers may have an older manifest than the writer.
`wikiEventToManifestData` reads the fields the manifest knows; `addToFormData(formData, additions)` adds values to them (new list items, empty fields).
`unmappedTableRows(event, manifest)` returns the infobox rows it doesn't, and `StrWikiVersions` shows them with the shown version's data.
Nothing is lost.

`StrWikiArticle` shows the page's text formatted (Markdown); `StrWikiLinks` leaves out links a field shows already (e.g. "Listen" with its players).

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

A [group](https://stufftr.org/kit/docs/reference/manifest#groups) (`StrGroup`, target `table`) is a table of its own after the infobox: a column per field of the group, entities as wikilinks, and a tag per row for the fields that map to one.
Fields shown by a [rule](https://stufftr.org/kit/docs/reference/manifest#showing-and-hiding) are written and required only while it holds.

The table's separator row has no inner spaces (`|---|---|`): Djot reads `| --- |` as a data row.
Tables written that way by older versions are still read correctly.

---

## Entity manifest references and the venue hub

Pickers and venue fields refer to an entity manifest by a published `30078:` address, an inline object or a registered id: `resolveManifestRef(ref)` (`@stufftr/manifest/registered`) fetches and remembers it, `getManifest(ref)` returns a known one, `registerManifest(manifest)` registers one.
An entity manifest's `extends` parents are merged in: registered ids first, else fetched from relays (`getManifest` returns undefined until `resolveManifestRef` has looked them up).
`@stufftr/plugin-venue` uses a wiki entity as the hub for a venue's data, filled from OpenStreetMap when a review is published.
See [Manifest reference](https://stufftr.org/kit/docs/reference/manifest#referencing-entity-manifests) and [the venue hub](https://stufftr.org/kit/docs/reference/manifest#venue-hub).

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

`<str-wiki-page>` draws the page's post type with its values (#698): `<str-post mode="view">` from `@stufftr/web/render`, with the page's versions as `/host/event`.
So its fields show with their view elements, and its lists (see [Manifest reference](https://stufftr.org/kit/docs/reference/manifest#lists-on-an-entity-page)), e.g. a brewery's beers, a venue's reviews, photos and videos and upcoming events, list the posts linking the page, with "Add" (`composeLinked`) linking it.
The standard wiki type has no post view: its only field is the article text.

The page's header (`StrWikiHeader`) has the "⋯" menu posts have (copy its address, raw data, Embed / Share, …) when `@stufftr/web` is loaded; `hideMenu` leaves it out, and in a post's card, whose own menu has these items and Edit, it isn't there.

The picker's props (`entityManifest`, `relays`, `minSearchLength`, `emitExtraTags`) are listed in [Manifest reference](https://stufftr.org/kit/docs/reference/manifest#component-props); fields that reference entities in roles (e.g. a beer's breweries and where it was brewed) in [References with a role](https://stufftr.org/kit/docs/reference/manifest#references-with-a-role).
`pickedEntities(value)` lists the picked entities of a field (`ref[]`, one with `maxItems: 1`, or a single one read back).
`takesSeveral(field)` says whether it takes several, `pickerValue(field, entities)` shapes them as the field holds them (a list for `ref[]`).

"+ Create" (also "Create page" on a picked entity without one) opens `StrPost` composing the entity type, prefilled with the name (its `StrWikiSlug` asks for a detail when the name is taken); an inline envelope is drawn as written, and a flat manifest (no body) says it has no form to fill in instead of composing a note (`drawnAs`). Nothing is published or uploaded from it: the page goes with the post.
It doesn't publish: its `publisher` hands the page to the picker, so its "Add" picks the filled-in page as an entity without a page yet, and the page is published together with the post (a checkbox next to the publish button, like the [venue hub](https://stufftr.org/kit/docs/reference/manifest#venue-hub)'s), one more event to sign.
When the post then fails (a relay, the signer), publishing again links the pages already made instead of making them again: those made in this browser session, and after a reload the user's own page with the entity's name and links at its slug.
That's unless a plugin registered its own form for that type as an action at the place `entity-create` (`registerAction({ id, place: 'entity-create', tagName, matches })`, `@stufftr/plugins/actions`): a custom element with `manifest`, `query` and `relays` properties that dispatches `wiki-entity-created` with `{ dTag, pubkey, displayName }` once the entity exists.
`@stufftr/plugin-venue/web` registers one for venue pages (entity manifests with `sources.osm` fields): search OpenStreetMap, then create or link the page.
Without `entityManifest` the picker searches all wiki articles and can't create entities.

Plugins add controls to pages: an action at `event-header` (`registerAction({ id, place: 'event-header', tagName, matches })` of `@stufftr/plugins/actions`, re-exported here) names a custom element with `target` (the shown version's address, `30818:<pubkey>:<d-tag>`) and `manifest` properties, which `StrWikiHeader` shows next to the title for the manifests `matches` accepts (`actionsFor('event-header', manifest)` lists them).
Entity manifests resolve with `@stufftr/manifest/registered`, so plugins don't depend on this package, see [Plugins](https://stufftr.org/kit/docs/guide/plugins#actions).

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

### `<str-wiki-page>`

A wiki page (`StrWikiPage`), drawn by `StrPost` in view mode with every author's version and the resolver's pick; the page's post type is `postType` when given, else the one the shown version names, else the standard wiki type.
It is the kind view of 30818 (posts linking a page show it) and the dashboard component `str-wiki-page` (props `address`, `entityId`, `relays`, `manifestRelays`: `false` passes it to its `<str-post>`, so the relays its post type names aren't used).

| Attribute / Property     | Type                        | Description                                                   |
| ------------------------ | --------------------------- | ------------------------------------------------------------- |
| `address`                | `string`                    | Any version's address (`30818:<pubkey>:<d-tag>`)              |
| `entity-id` / `entityId` | `string`                    | The page's d-tag, by any author (when there's no `address`)   |
| `post-type` / `postType` | `string`                    | The post type to draw it with, over the one the shown version names (an id or a manifest's address) |
| `relays`                 | `string[]`                  | Override relay list                                           |
| `messages`               | `Partial<WikiPageMessages>` | Override user-facing text, e.g. translations (property only; `DEFAULT_WIKI_PAGE_MESSAGES`) |

Parts: `message`, and the post's own (forwarded).

Composing or editing a page is `StrPost` with the entity's post type: `<str-post mode="compose" post-type="…">`, or `mode="edit"` with the `event`; the page's parts are placed in the post type's spec, `StrWikiSlug` checks a new page's slug while composing, and the wiki's kind publisher writes the page content when `publishPost` publishes kind 30818.

### The page's parts (#698)

`@stufftr/wiki/components` registers what a wiki post type's spec places (see [Manifest reference](https://stufftr.org/kit/docs/reference/manifest#wiki-entity-manifests)), each with its element in `@stufftr/wiki/web`:

| Type | Element | What it draws |
| --- | --- | --- |
| `StrWikiArticle` (field `wiki-article`) | `<str-wiki-article>` (view), the Markdown editor (input) | The page's text as its article, without the field's label |
| `StrWikiHeader` | `<str-wiki-header>` | Title, contributors, plugins' `event-header` controls, the `<str-post-menu>` (`hideMenu`) |
| `StrWikiInfobox` | `<str-wiki-infobox>` | A box around its children, beside the article on wide screens |
| `StrWikiLinks` | `<str-wiki-links>` | External links (`i`, `r`, the post type's links) and `source` attributions |
| `StrWikiVersions` | `<str-wiki-versions>` | Every author's version; all the shown one's data (other infobox rows, tags, source); while editing, "Edit from this version" sets the `StrPost`'s `event` to that version and clears the `values` the app gave, so the form shows that version |
| `StrWikiSlug` | `<str-wiki-slug>` | While composing: whether the page's d-tag is free; when taken, a distinguishing detail (suggestions from the fields) that sets the `StrPost`'s `dTag` to the qualified d-tag and its `eventTitle` to the title with the detail in its name part (`entityTitleFor`), at once when the values change, and clears both while there's no name. Publishing asks the same again: the wiki's kind publisher refuses a new page whose d-tag is taken (`wikiPageCheck(messages?)`, `DEFAULT_WIKI_CHECK_MESSAGES`; Q23 on #698); text in `DEFAULT_WIKI_SLUG_MESSAGES` (`messages`) |

`<str-wiki-enhance>` ("Enhance with AI", #509) is the action `wiki-enhance` at `event-menu`: a wiki page's "⋯" menu has it where the app imports `@stufftr/ai/web`.
The menu's dialog has the page to edit, with AI fill in its `improve` mode: what other people's versions have, then what the AI suggests, each ticked by the user, who then publishes their own version.
A page an AI filled in parts of has the badge "Drafted with AI, checked by the author" (ADR-0029). It is ranked like any other version.

The slug reads the values of the `<str-render>` drawing it and checks with `checkEntitySlug` (main entry), taking `relays`.
The header, links and versions take `address` (any version's, on a page `/host/event/address`) and `relays`, and read the page with `wikiPageAt(address, relays)` (main entry; `wikiPageOf(dTag, relays)` from a d-tag, e.g. an app's route): every author's version of its d-tag and the resolver's pick, fetched once per page while it is open (`forgetWikiPages()` after publishing).
`registerWikiDraft(event)` gives them a page that isn't published, by its address, until the function it returns is called; it has no versions.
Their text is in `DEFAULT_WIKI_PAGE_MESSAGES` (`messages` property).
The same entry registers the wiki's kind reader for 30818 (`registerKindReader`, so `StrPost` with a page's address shows that page) and `STANDARD_WIKI_ENVELOPE` as the post type of pages made without one (`registerKindPostType`).
Parts: `header`, `title`, `badge`, `infobox`, `links`, `sources`, `data`, `versions`, `article`.

### `StrEntities` and `<str-entity-list>`

`StrEntities` (registered by `@stufftr/wiki/components`) lists wiki pages of one type linking the viewed page, e.g. a brewery's beers: props `label`, `kind` (default 30818), `dTagSuffix` (pages of one type, by the end of their d-tag, e.g. `-beer`), `role` (only pages whose role row, this field id, links the viewed page), `links` (`{ "$state": "/host/event/links" }`), and the other lists' props (`filters`, `place`, `limit`, `lockFilters`, …).
Its element is `<str-entity-list>` (`@stufftr/wiki/web`): a `<str-post-feed>` of `@stufftr/web`, which the app loads (the CDN bundle does), with the list's own rule as its `itemFilter` (`manifestRelays`, `envelope` and `refresh()` are passed on to the feed); the role prop is `roleField` there (an element's `role` is ARIA's).
The rule is in the main entry: `entityListMatches(event, rule)`, `linkedPageTags(links)`.

## `/react`

- `StrWikiPage` (`<str-wiki-page>`): A wiki page: its article, infobox, versions and what links to it
- `StrWikiArticle` (`<str-wiki-article>`): A page’s text
- `StrWikiEnhance` (`<str-wiki-enhance>`): “Enhance with AI” on a page, in apps with AI fill
- `StrWikiHeader` (`<str-wiki-header>`): A page’s title and actions
- `StrWikiInfobox` (`<str-wiki-infobox>`): A page’s facts
- `StrWikiLinks` (`<str-wiki-links>`): The pages and posts that link to a page
- `StrWikiSlug` (`<str-wiki-slug>`): A new page’s address, and whether it is taken
- `StrWikiVersions` (`<str-wiki-versions>`): A page’s versions by different authors
- `StrEntities` (`<str-entity-list>`): The wiki pages of a type, e.g. all venues

Use `StrPost` of `@stufftr/react` with the entity's post type, e.g. `<StrPost mode="compose" postType="beer-entity-v1" />`.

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
The page's `d` isn't among them (it's no field): read it with `dTagOf(event)` of `@stufftr/core/nostr/tags`, e.g. for
`buildWikiATag`.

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

Returns the ids an entity is known by elsewhere: its `i` tag values, without those of the country it only names (`subjectIds` of `@stufftr/core/nostr/nip73`).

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
const WIKI_KIND = 30818; // @stufftr/core/nostr/nip54's
const DEFAULT_WIKI_RELAYS: string[]; // wikifreedia.xyz, nos.lol, relay.damus.io (`<str-wiki-page>` without `relays` reads its page here, and its post type here and at the signer's `DEFAULT_RELAYS`)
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

// Show its pick: StrPost in view mode with the versions and the one shown
// (<str-wiki-page> uses defaultResolver)
const post = document.querySelector("str-post");
post.mode = "view";
post.events = versions; // every author's version of the page, e.g. (await wikiPageOf(dTag, relays)).events
post.shown = makeWotResolver(new Set(myFollows))(versions);
```
