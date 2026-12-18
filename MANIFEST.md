# Manifest Reference

A manifest describes a kind of post or wiki entity: its fields, where each field is stored on Nostr, and which UI plugin edits and shows it.
Manifests are plain JSON, so they can be published on Nostr (NIP-78, kind 30078) and loaded by any app by address (`30078:<pubkey>:stufftr:<id>`).

A manifest documents itself: `metadata.description` says what it is for, and each field's `metadata.description` says what the field means and where its value comes from.
Composers show field descriptions as help text, and views show them as a tooltip on the label.
Write them for the people filling in and reading posts.
This file documents the keys; a manifest's own descriptions document its fields.

This is format 2 (`"format": 2`, #651; the decisions are in [ADR-0019](./adr/0019-manifest-format-2-keys.md)).
What changed from format 1 is [at the end](#changes-from-format-1).

Types: `NostrPostManifest`, `PostField`, `FieldInput` and `FieldMetadata` in `@stufftr/manifest/types`; `WikiManifest` in `@stufftr/wiki`.
Loading and checking: `loadManifest` in `@stufftr/manifest/loader`.

- [Manifest](#manifest)
- [Loading and issues](#loading-and-issues)
- [The envelope (json-render bodies)](#the-envelope-json-render-bodies)
- [Fields](#fields)
- [Value schemas](#value-schemas)
- [Field metadata](#field-metadata)
- [Enum options](#enum-options)
- [Plugin input](#plugin-input)
- [Rules](#rules)
- [Sections](#sections) and [aggregations](#aggregations)
- [Alt text](#alt-text)
- [Wiki entity manifests](#wiki-entity-manifests)
- [Dashboards](#dashboards)
- [Changes from format 1](#changes-from-format-1)

## Manifest

```typescript
{
  format: 2,                      // required when published
  id: "venue-review-v1",          // unique id; the d-tag when published
  version: "1.0.0",
  extends: "30078:<pubkey>:stufftr:base-review", // optional parent(s)
  publishFormats: [               // optional: which event kinds a post is published as
    { id: "note", label: "Note", kinds: [1], default: true },
    { id: "app-data", label: "App data", kinds: [30078], userSelectable: true,
      alt: "Review of {venue}: {rating}/5" },
  ],
  linkManifest: true,             // tag posts and wiki pages with this manifest (label, and `a` when published)
  fields: [/* see Fields */],
  rules: [/* see Rules */],
  constants: { maxScore: 5 },
  actions: [/* see Actions */],
  view: { layout: "list", order: ["rating", "review"], sections: [/* see Sections */] },
  metadata: { name: "Venue review", description: "Review a place", author: "…", tags: [] },
}
```

| Key              | Description                                                                                                                                              |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `format`         | `2`. A published manifest without it is not read (`manifestToEvent` writes it). A manifest written in code may leave it out |
| `id`, `version`  | Required. The id identifies the manifest; publish a new version under the same id                                                                        |
| `extends`        | A parent's address or bare id, or an array of them; fields, rules, sections and links are merged by `id` ([inheritance](./ARCHITECTURE.md#manifest-inheritance))  |
| `publishFormats` | Choices of event kinds (`kinds`), the `default` one, and whether the author can pick (`userSelectable`). Without it, kinds come from the fields' `mapTo`. `kinds: []` publishes no event of its own, only what its [publish actions](#actions) do, e.g. [save a place to lists](#lists). `select: { field, media, portrait? }` chooses a format by the files picked in `field` (all photos, all videos; `portrait`: all taller than wide), until the author picks one: e.g. photos a picture post (kind 20), a portrait video a short video (kind 22), another video a video (kind 21). `alt`: the [alt text](#alt-text) of its kinds |
| `linkManifest`   | Default `true`: events made with it carry its [label and address](#which-manifest-an-event-was-made-with). `false` for manifests that only preset the editor (e.g. hashtags) and need no custom view, like the standard post and wiki manifests |
| `rules`          | Checks across fields, see [rules](#rules)                                                                                                                |
| `constants`      | Named values rules and formulas read (`{ "var": "constants.maxScore" }`)                                                                                 |
| `actions`        | What runs besides publishing the post, e.g. creating a venue's wiki page, see [actions](#actions)                                                        |
| `alt`            | The default [alt text](#alt-text) template of every kind it publishes                                                                                    |
| `view`           | How views show events made with it: `layout`, `order`, `sections` (below)                                                                                |
| `metadata`       | `name`, `description` (shown in the composer's header), `author`, `tags`                                                                                 |
| `lists`          | Lists people save events made with it to, e.g. a venue type's "Want to go", see [lists](#lists) (`@stufftr/list`'s part of the format)                 |
| `listType`       | The type part of those lists' d-tags; default the manifest's `id`, see [lists](#lists)                                                                   |
| `wikiConfig`     | Wiki entity manifests only, see [below](#wiki-entity-manifests) (`@stufftr/wiki`'s part of the format)                                                   |

`view`:

| Key        | Description                                                                                                                                              |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `layout`   | `list` (default: each field a row with its label) or `cards`: text fields (Markdown) first without labels, the other plugin fields as one grid of cards, e.g. a support page's ways to pay |
| `order`    | Field ids in the order views show them, e.g. `["rating", "review"]` for the stars above the text; fields not listed follow in manifest order. A manifest extending another replaces it |
| `sections` | What the page of an event made with it lists: reviews, photos and videos, gigs…, each its way and with "Add", see [sections](#sections)                  |

### Which manifest an event was made with

Posts and wiki pages made with a manifest (`linkManifest` not `false`) say so in two ways:

- **Label** (NIP-32), always: `["L", "stufftr"]`, `["l", "<manifest id>", "stufftr"]`, also when the manifest isn't published (local or inline).
  Events and manifests from before the rename use `nostr-post` (label namespace, d-tag `nostr-post:<id>`); views read both.
- **Address**, when the manifest is published: `["a", "30078:<pubkey>:stufftr:<id>"]`, the exact manifest (the composers' `manifestRef` / `manifest-ref`).

A published manifest itself carries the type label `["L", "stufftr.type"], ["l", "manifest", "stufftr.type"]` (`manifestToEvent`), so apps list manifests on relays without reading other NIP-78 data (`MANIFEST_TYPE_FILTER`).

Relays can combine the label with other tags: a related section of one manifest asks for `#a` (the entity) and `#l` (the manifest), so a busy venue's beer reviews don't come with every other post linking it.
Posts from before labels existed (`a` tag only) don't show up in such a section.

`<str-post-view>` and `<str-wiki-view>` find the manifest themselves (`fetchManifestForEvent`): the address; else by the label's id (published manifests have the d-tag `stufftr:<id>`): one the app registered, then any author's published one.
A manifest found by id can differ from the one the event was made with (same id by another author, or a changed version), so it's used only when the event's tags fit its fields, and the view says when it's another author's; else the event is shown unformatted.

## Loading and issues

A published manifest is read with `loadManifest` (`loadManifestJson` for an event's content; `eventToManifest` and the lookups use it).
It checks the manifest against the format's JSON Schema (`MANIFEST_SCHEMA`) and the keys packages register (`registerManifestPart`: `wikiConfig` by `@stufftr/wiki`, `lists` and `listType` by `@stufftr/list`), fills in each field's `type` from its schema when only the schema is given, and collects the fields' own `rules` into `rules` (each with `field`).
A manifest with `extends` is first checked as a part (no `fields` needed), then merged with its parents (`resolveLoaded`) and checked again as one manifest; registering a part late (`registerManifestPart` after a manifest loaded) clears the cached results.
What it finds is a list of issues, each with a JSON pointer (`/fields/2/mapTo`) and a severity:

| Severity       | Means                                                                 | Composer               | View                  |
| -------------- | --------------------------------------------------------------------- | ---------------------- | --------------------- |
| `fatal`        | Not a format 2 manifest, or no `id` or `fields`                       | not loaded             | the event unformatted |
| `event`        | Something that changes the events: a field, `mapTo`, a rule, `publishFormats`, a duplicate id, a field whose plugin doesn't take its type (`plugin-type`) | won't publish with it  | shown                 |
| `presentation` | Text, `view`, an option of a plugin (`plugin-input`), `lists`         | publishes              | shown                 |
| `warning`      | Allowed but odd: a field with both `type` and a schema that replaces it | publishes            | shown                 |

Other `event` issues: `structure` (a field or section that the merged manifest leaves incomplete) `schema-ref` (a value schema whose `$ref` points nowhere or back to itself) and `schema-pattern` (a `pattern`, or a `patternProperties` key, that is over 512 characters, doesn't compile as a `u` regex, or repeats a group that repeats inside, like `(a+)+`, which can freeze the page; `detail` says which).
Such a pattern never runs: the value fails with a `pattern` issue instead.
Other warnings: `bare-ref` (`extends` or a manifest reference given as a bare id, which only resolves where an app registered it; publish with its `30078:` address) and `rule-object` (a rule comparing a field that holds an object or a list with `==`, `<` and the like: JSON Logic compares those by identity, so the rule never holds as meant).

Kinds outside the [normal mode](#kinds-in-normal-mode) allowlist (`kind-restricted`) and a custom `d` tag on kind 30078 (`d-restricted`) are `event` issues that an app's advanced mode lifts.
Declared [actions](#actions) give `action-trigger`, `action-input`, `action-output` (`event`) and `action-unavailable` (a `warning`: shown as unavailable).

So a view is lenient and a composer strict about what changes the events (`composable`, `composeIssues`; `validateAndCoordinate` of `@stufftr/posts` checks it with the field plugins registered then).
The manifest creator shows every issue.
Messages are not part of an issue: apps make them from `code`, `keyword` and `path` (`schemaIssueText` of `@stufftr/manifest/schemaMessages` has English defaults), so they can be translated.

## The envelope (json-render bodies)

The format that replaces format 2 (#691; [#699](https://github.com/stufftr-org/kit/issues/699) rewrites this file for it).
A manifest is an envelope around one or more bodies, each a spec in a format a renderer reads:

```json
{
  "$schema": "stufftr:manifest@0.1.0",
  "id": "gig",
  "version": "0.1.0",
  "metadata": { "name": "Gig" },
  "extends": "30078:<pubkey>:stufftr:event",
  "fields": [{ "id": "price", "type": "number", "mapTo": [{ "kind": 31923, "target": "tag", "tagName": "price" }] }],
  "rules": [{ "id": "lowRatingNeedsText", "check": { "or": [] }, "message": "Say why" }],
  "body": [{ "format": "json-render@0.24", "spec": { "root": "post", "elements": {} } }]
}
```

- `body`: specs by format (`<name>@<version>`).
  An app renders the first body in its most preferred format, in the version its renderer prefers, else the next one it lists as readable (`pickBody`).
- A field is an element with a contract: `type`, `schema`, `required`, `mapTo`, `mapBehavior`, `attachTo`, written in its props or in `fields` under its id.
  The loader spreads each `fields` entry into the props of the element with the same id; a contract written in both places is an issue (`contract-twice`), and so is an entry with no element (`field-unused`).
  With more than one body, contracts go in `fields` (`contract-inline`), so every body publishes the same events.
- A field's plugin is its type without `Str` (`StrStars` → `stars`).
  Without `type`, it comes from `schema`; `options` without a schema make an `enum`; a field with fields of its own (a group's rows) is `object[]` for an array schema.
- `rules`: JSON Logic checks by id; a field names one in its `checks` (`{ "type": "rule", "args": { "name": "…" } }`) and a post in its `rules`.
  Each rule is checked once, post-wide, before publishing, whether no field, one or several name it, and also while a field that shows it is empty: a rule is often an invariant across fields ("a low rating needs text").
  A field's `checks` only say where its error is shown.
  A name nothing defines is an `event` issue (`rule-unknown`).
- `extends` merges one way for everything: objects per key, `null` removes (an element, a prop), `body` entries by `format`, `fields` and `rules` by `id`, and a rule's `check` or an element's `visible` replace the parent's whole.
  In `children` and slots, `"..."` stands for the parent's ids; other arrays replace the parent's.
  A removed element is taken out of every `children` and slot; one still named elsewhere (the root, an `attachTo`, a `fields` entry, a rule's `var`) is an `event` issue (`removed-in-use`).
- Limits for manifests from anyone: 200 000 characters of JSON, 300 elements per spec, 30 levels below the root (`too-large`, `too-deep`: fatal).

`loadEnvelope` of `@stufftr/manifest/envelopeLoader` gives the merged envelope, the picked body and, when the body's root is a `StrPost`, the post as headless code reads it: its one field list (`fields`, each a `PostField`), the rules (post-wide, without `field`), and the post element's `publishFormats`, `actions`, `linkManifest`, `lists`, `listType`, `wikiConfig`, `constants`, `alt` and `output`.
The fields are checked as format 2's are (the issues above), with pointers into the body (`/body/0/spec/elements/rating/props/schema`).
`loadForRender` of `@stufftr/render` then loads the types' stubs and checks the spec against the catalog.

## Fields

```typescript
{
  id: "rating",
  type: "number",                 // short form: string | number | boolean | enum | geo | ref | date | profile | object
  uiPlugin: "stars",              // the input/view: a plugin id or a built-in input
  input: {                        // what the plugin's elements receive
    value: { schema: { minimum: 1, maximum: 5 } }, // the value's contract (JSON Schema)
    showNumber: true,             // a static option of the plugin
  },
  mapTo: [{ kind: 1, target: "tag", tagName: "rating" }],
  required: true,
  metadata: { label: "Rating", description: "Overall impression, 1–5" },
}
```

| Key            | Description                                                                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`           | Unique within the manifest; the key in form data                                                                                                  |
| `type`         | The short form of the value's schema, see [value schemas](#value-schemas). May be left out when `input.value.schema` says what the value is      |
| `uiPlugin`     | Built-in inputs: `text`, `textarea`, `number` (`input.step`, limits from the schema's `minimum`/`maximum`), `select` (with `input.options`). Plugins: see [below](#plugin-input). The view shows a built-in input's tag as text: `title` as the heading, others as "label: value", web links clickable |
| `input`        | `value.schema`: the value's contract; `options` of an `enum` field; every other key is a static option of the plugin, checked against its contract ([plugin input](#plugin-input)) |
| `mapTo`        | Where the value is stored: a list of places (one per kind, or several on one kind)                                                                |
| `mapBehavior`  | With several `mapTo` entries: `first-active` (default) or `all-active` (write to every published kind)                                            |
| `required`     | The post can't be published without a value (empty: none, `null`, or `''` in a field that isn't a `string`; an empty optional field isn't checked against its schema)                                                                                                       |
| `rules`        | The field's own [rules](#rules), shown at the field                                                                                               |
| `visibility`   | `{ edit: 'visible' \| 'hidden' \| 'readonly', view: 'visible' \| 'hidden' }`, or a JSON Logic rule instead of a fixed value, see [conditional fields](#conditional-fields) |
| `attachTo`     | Id of another field this one works on instead of showing its own input, e.g. hashtags extracted from the text field, with a button in its toolbar. Data on the field, read by its plugin's extraction (its `input` field actions); `null` in a manifest that `extends` another clears the parent's |
| `metadata`     | Human text only, see [below](#field-metadata)                                                                                                     |

`mapTo` targets:

| `target`    | Stored in                                                                     | Notes                                                   |
| ----------- | ----------------------------------------------------------------------------- | ------------------------------------------------------- |
| `'content'` | The event content. For NIP-78 (30078) posts a JSON object, at `path` if given | `path`: dot path, e.g. `"venue.address.city"`           |
| `'tag'`     | A tag named `tagName`: relay-filterable                                       | e.g. `t`, `a`, `i`, `g`, `title`, `rating`. `tagExtra`: fixed elements after the value, e.g. `{ tagName: "proxy", tagExtra: ["web"] }` writes NIP-48's `["proxy", <url>, "web"]` |
| `'table'`   | A row of the infobox table in a wiki entity's content (kind 30818); a [group](#groups) as a table of its own, on every kind with plain text | Wiki pages are written by `@stufftr/wiki`, not the core coordinator |

## Value schemas

A field's value is checked against a JSON Schema (draft 2020-12, `@cfworker/json-schema`), its `input.value.schema`, before it's published (`validateFieldValue`, by the coordinator).
The short form `type` stands for a schema, so most fields need none:

| `type`                           | Schema                                                                                   |
| -------------------------------- | ---------------------------------------------------------------------------------------- |
| `string`                         | `{ "type": "string" }`: one text                                                         |
| `number`, `boolean`              | `{ "type": "number" }`, `{ "type": "boolean" }`                                          |
| `enum`                           | `{ "enum": [...] }`, the values of `input.options`                                       |
| `geo`, `ref`, `date`, `profile`  | `{ "$ref": "https://stufftr.org/format/2/defs#/$defs/<type>" }`: a geohash or place, an entity reference or address, a `{ start, end?, tzid? }`, a person `{ pubkey, relay?, role? }` (`FORMAT_DEFS`) |
| `object`                         | one plugin object (`links` entries), or a [group](#groups)'s fields                      |
| `<type>[]`                       | a list of them: `{ "type": "array", "items": <the type's schema> }`, e.g. `string[]`, `geo[]`, `ref[]`, `profile[]` |

Each type is one value; a list is its `<type>[]`, limited by the schema's `maxItems`.
Plugins that take several values hold a list, also with `maxItems: 1` (one venue, one picked entity): `media`, `hashtag`, `list` (`string[]`), `profile` (`profile[]`), `qr`, `payment` (`string[]`), `venue` (`geo[]`), `entity` (`ref[]`), `reference` (`string[]`: a URL or NIP-21 URI each), `links` (`string[]` links or `object[]` entries).
A field whose type doesn't fit its plugin's is a load issue (`plugin-type`).
In a NIP-78 post's JSON content a list with `maxItems: 1` is written as its one value (the shape of format 1), any other list as a list; readers take both, also when a manifest later raises `maxItems`.
A given schema with `type`, `$ref`, `enum`, `const`, `anyOf`, `oneOf` or `allOf` replaces the short form; one without them refines it, e.g. `{ "maximum": 5 }` on a `number`, `{ "maxItems": 3 }` on a list.
The value's limits are in the schema only: plugins read them from it (a stars field's `maximum` is its number of stars, a media field's `maxItems` its most files), so they aren't repeated in `input`.
The default value is the schema's `default`.

## Field metadata

Human text, the keys every field understands (`FieldMetadata`); translations replace them:

| Key           | Description                                                                      |
| ------------- | -------------------------------------------------------------------------------- |
| `label`       | Shown in composers and views; default: the field id                              |
| `description` | What the field means and where its value comes from: help text and label tooltip |
| `placeholder` | Example input shown in an empty input                                            |
| `share`       | What shared into the app fills this field (a link, text or photo shared from another app, `@stufftr/pwa`; post presets): `"text"` or `"url"`. Without it, shared text goes to a field with id `content` |

Plugins' options are in `input`, not here.

## Enum options

An `enum` field's `input.options` are plain strings, or objects when the text people see differs from the stored value.
The schema's `enum` is made from their values:

```typescript
input: {
  options: [
    { value: "american-ipa", label: "American IPA", group: "21. IPA", code: "21A", category: "21" },
    { value: "kellerbier", label: "Kellerbier", group: "27. Historical Beer", code: "27A" },
    "other",
  ],
}
```

| Key           | Description                                                                               |
| ------------- | ----------------------------------------------------------------------------------------- |
| `value`       | Required, unique. What is published, through the field's `mapTo` like any field value. Also the stable id translations refer to |
| `label`       | Shown in selects and views; default: the value                                            |
| `group`       | Selects list the option under this heading (`<optgroup>`); the search list shows it beside the option |
| `description` | Tooltip on the option                                                                     |
| other keys    | Strings that aren't published, e.g. `code` and `category` in an external list. They may repeat; [link templates](#derived-links) read them as `{fieldId.key}` |

Composers show a select, or for more than 20 options a search input that filters the labels as you type (`input.searchable: true | false` overrides that).
Text that matches no option clears the value.

The value is published once, where `mapTo` says, so an event holds one piece of information per field.
Prefer readable values (`american-ipa` in a `t` tag) over codes few people know.
A wiki infobox row (`table` target) shows the label instead, for clients without the manifest.
Reading matches a stored text to the option by value, or by value or label ignoring case, so events written with an older list still load.

Long, shared lists belong in a base manifest that other manifests `extends`.
The manifest creator's `beer-style-bjcp-2021` example (`tools/manifest-creator/lib/manifests/beerStyleBjcp2021.json`) holds the 121 BJCP 2021 beer styles, mapped to `t` for posts and wiki entities; the beer entity extends it and links each style to bjcp.org with `https://www.bjcp.org/style/2021/{style.category}/{style.code}/`.

## Plugin input

Each field plugin declares what it takes as a JSON Schema (its `input` contract, see [PLUGINS.md](./PLUGINS.md)); a field's `input` keys besides `value` and `options` are checked against it when the manifest loads (`plugin-input`, a presentation issue).
Limits are in the value's schema:

| `uiPlugin`           | `type`   | Value schema limits      | `input` keys                                                                                                                                                                                                                  |
| -------------------- | -------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `stars`              | `number` | `minimum`, `maximum` (1–5) | `step`, `showNumber`                                                                                                                                                                                                         |
| `markdown`           | `string` | `minLength`, `maxLength` | `defaultMode` (`'wysiwyg'` \| `'raw'`: the editor it starts in, formatted or Markdown), `minHeight`                                                                                                                         |
| `hashtag`            | `string[]` | `maxItems` (20)        | `suggestions`, `autoExtract` (from the `attachTo` field, default `true`)                                                                                                                                                     |
| `media`              | `string[]` | `maxItems` (10)        | `accept` (MIME types), `maxSize` (bytes, after shrinking), `blossomServers` (Blossom servers to upload to, after the user's own kind 10063 list), `userServers` (`false`: not the user's own servers), `uploadUrl` (NIP-96 endpoint tried last, default nostr.build), `imeta` (`true`: an `imeta` tag per file next to the mapped tag; a field mapped to the `imeta` tag, e.g. NIP-68 pictures, always writes them), `keepMetadata` (`true`: keep JPEG photos' metadata, such as where they were taken; removed by default, and shrinking drops it anyway), `alt` (`true`: a description input under each photo, written to its `imeta` tag), `allowUrl`, `allowUpload`, `urlAutoExtract`, `quality` (`low`, `mid`: default, `full`: how much photos are shrunk on the device before upload, until the user picks; their pick is remembered), `qualityChoice` (`false`: no choice, always `quality`), `uploadLater` (`false`: never offer "Upload later, on wifi" here, even in a composer with `upload-later`) |
| `reference`          | `string[]` |                        | `urlDedupeMode` (`'normalized'` \| `'exact'` \| `'origin-path'`)                                                                                                                                                             |
| `identifier`         | `string` |                          | `prefix` (`i` tag namespace, e.g. NIP-73 `isbn`; others are [our own](./NOSTR_CONVENTIONS.md#external-ids-i-tags))                                                                                                          |
| `geo`                | `geo`    |                          | `precision` (geohash length 4-9, default 6), `defaultZoom`, `allowSearch`                                                                                                                                                    |
| `date`               | `date`   |                          | `precision` (`'day'` default \| `'time'`), on kinds other than NIP-52 calendar events; `defaultNow: true`: left empty, the value is the time of publishing (an article's `published_at`; an edit keeps the value it opened with), see [dates](#dates) |
| `links`              | `string[]` / `object[]` | `maxItems` (`1`: one link) | `rules` (the field's own link rules: buttons, QR codes, links, and players from the app's allowed hosts, see [plugin-links](./packages/plugin-links/README.md#rules)); `layout: 'cards'` (each link a card); `showUrl: false` (players without their link under them; default: the app's `configureLinks`, else shown). A link shows as its rule says: a player (YouTube, Spotify, SoundCloud, Vimeo, Bandcamp), a site's button, a QR code or a link. The type decides the items: links (`string[]`, e.g. mapped to `r` tags), or entries `{ url, label?, icon?, description? }` (`object[]`, in a NIP-78 post's content; the input then offers "Label and description") |
| `qr`                 | `string[]` | `maxItems` (`1`: one code) | Each value (a `lightning:`, `bitcoin:` or `nostr:` URI, or an `https:` link) shows as a QR code made locally, with Copy and an Open link                                                         |
| `payment`            | `string[]` | `maxItems` (`1`: one way to pay) | `amounts` (preset amounts in sats, default `[21, 100, 1000, 5000]`). A value is what a payment method recognises: a Lightning address, an LNURL or an npub (zaps or invoices), an on-chain Bitcoin address (a QR code, with an amount when set), or an app's method. The view zaps the event's author |
| `profile`            | `profile[]` | `maxItems` (most people) | `roles` (role suggestions, e.g. `['host', 'speaker']`), `searchRelays` (NIP-50 relays to search profiles; default `DEFAULT_SEARCH_RELAYS`). The value: `{ pubkey, role?, relay? }[]`, written as `["p", pubkey, relay, role]`. With `attachTo` a text field: `@` mentions in it (`nostr:npub…`), the people mentioned get `p` tags |
| `venue`              | `geo[]`  | `maxItems` (`1`: one venue) | Like `geo`, plus `providers` (`['osm']`; `'google'` with the app's Places key, see [Google Maps links](#google-maps-links)) and `levels` (`['country', 'city', 'place']`, default exact places, see [location levels](#location-levels)), `wikiEntity`: the venue's wiki page, see [venue hub](#venue-hub) (created by the `create-venue-page` [action](#actions)); `linkOnly` (only the page's `a` tag and role, no venue tags, see [roles in posts](#references-with-a-role-in-posts)). Several venues (no `maxItems: 1`) are edited as a list |
| `group`              | `object` / `object[]` | `minItems`, `maxItems` (rows) | `fields`: the group's own fields, see [groups](#groups) |
| `list`               | `string[]` |                        | `saveField`: the field whose wiki entity is saved (a `venue` field's page, an `entity` field's entity); without it, the post itself. `relays`. The value: list addresses and `new:<title>`. See [lists](#lists) |
| `entity`             | `ref[]`  | `maxItems` (`1`: one entity) | `entityManifest`: the entity type ([reference](#referencing-entity-manifests)), which limits search to it and enables "+ Create"; `relays`; `minSearchLength` (2); `emitExtraTags` (`false`: don't copy the entity's `i` tags). Without `maxItems: 1` it picks several. In a post's view, each linked page is a row that opens it; "+ Create" pages are published with the post, and the other pickers of the same `entityManifest` in the form offer them too (the same page, created once) |

## Groups

A field made of fields: `uiPlugin: "group"` (`@stufftr/plugin-group`), `type: "object"` for one, or `object[]` for a list of rows, e.g. a line-up.
The fields are in `input.fields`, written like a manifest's; their `mapTo` is optional.

```json
{
  "id": "lineup", "type": "object[]", "uiPlugin": "group",
  "metadata": { "label": "Line-up" },
  "mapTo": [{ "kind": 31923, "target": "table" }],
  "input": {
    "value": { "schema": { "maxItems": 20 } },
    "fields": [
      { "id": "band", "type": "ref", "uiPlugin": "entity", "required": true,
        "mapTo": [{ "kind": 31923, "target": "tag", "tagName": "a" }] },
      { "id": "start", "type": "string", "uiPlugin": "text" }
    ]
  }
}
```

Where it is stored, by the group's `mapTo`:

| Kind                                        | `target`    | Written as                                                             |
| ------------------------------------------- | ----------- | ---------------------------------------------------------------------- |
| 30078, 30079 (JSON content)                 | `'content'` | The object or list as it is, at `path`                                 |
| 1, 31922, 31923, … (plain text)             | `'table'`   | A table after the text, so any client shows it                         |
| 30818 (wiki)                                | `'table'`   | A table after the infobox, entities as wikilinks (`[Name][d-tag]`)     |

```
| band | start |
|---|---|
| nostr:naddr1… | 20:00 |
```

The columns are the ids of the group's fields, so renaming a label doesn't lose data; two groups of one kind can't have the same columns.
In the cells, options are their labels, people and pages `nostr:` references, dates ISO 8601, and line breaks become spaces.

Relays don't search content: what must be found gets a tag as well, from the `mapTo` of the group's field, once per row.
An `a` tag is marked with the group and field (`stufftr:lineup.band`; not on wiki pages), a person gets NIP-52's `p`, e.g. `"tagExtra": ["", "performer"]` for `["p", <pubkey>, "", "performer"]`.
A group's field can't have a place in the content of its own.

Rules, `required` and value schemas work in every row (messages name the row: `Band (2)`).
The publish actions of plugins don't run for a group's fields: a page created with "+ Create" in a row isn't published with the post.
Update comments leave groups out.

## Conditional fields

`visibility.edit` and `visibility.view` take a JSON Logic rule (the operators of [rules](#rules)) instead of a fixed value: true shows the field, false hides it.

```json
{ "id": "price", "type": "number", "uiPlugin": "number",
  "visibility": { "edit": { "==": [{ "var": "paid" }, true] } },
  "mapTo": [{ "kind": 1, "target": "tag", "tagName": "price" }] }
```

`var` reads the post's values by field id and `constants`; in a group, the row's values first, then the post's.
A field its `edit` rule hides has no value: it isn't required, isn't published and its plugin does nothing, and rules that read it find it empty.
What was typed comes back when the field shows again.
A `view` rule only changes what is shown: the value is still in the event for anyone to read.

## Rules

Checks across fields (or with constants) that a schema of one value can't say: the end after the start, a price under the manifest's maximum.
A rule is [JSON Logic](https://jsonlogic.com) over the post's values by field id and `constants`; publishing waits while one is false, and the composer shows its `metadata.message` at its field (else below the publish button).

```typescript
rules: [
  { id: "endAfterStart", check: { "<=": [{ var: "start" }, { var: "end" }] },
    metadata: { message: "The end comes after the start" } },
],
fields: [
  { id: "price", type: "number", uiPlugin: "number", mapTo: [/* … */],
    rules: [{ id: "underMax", check: { "<=": [{ var: "price" }, { var: "constants.maxPrice" }] },
              metadata: { message: "At most the maximum price" } }] },
],
```

| Key        | Description                                                                             |
| ---------- | --------------------------------------------------------------------------------------- |
| `id`       | Unique among the manifest's rules (a field's rules too); `extends` merges by it         |
| `check`    | JSON Logic; true (truthy) passes                                                        |
| `metadata` | `message`: what the author sees when it fails                                           |

A field's own `rules` don't run while that field is empty (no value, `''` or `[]`): whether a field is needed is its schema's say (`required`), so an optional price's "under the maximum" doesn't block a post without a price.
`var` reads only a value's own keys (`hasOwn`), never inherited ones.
| `field`    | Set by the loader on a field's own rules; not written                                   |

Operators (`RULE_OPERATORS`, a subset of JSON Logic with its semantics, checked against its shared tests): `var`, `==`, `===`, `!=`, `!==`, `<`, `<=`, `>`, `>=` (`<` and `<=` with three arguments: between), `+`, `-`, `*`, `/`, `%`, `min`, `max`, `and`, `or`, `if` / `?:`, `!`, `!!`.
A rule with another operator is an `event` issue: composers don't publish with it.
Single-field limits belong in the value's schema, not in rules.

## Actions

What runs besides publishing the post: an operation that may produce events (ADR-0009, ADR-0020).
The app registers actions (`registerAction` of `@stufftr/plugins`); a manifest declares the ones it uses, with their settings and when they run:

```typescript
actions: [
  { id: "venue-page", action: "create-venue-page", trigger: "beforePublish",
    input: { field: "location", default: true, required: false },
    output: { events: [{ kind: 30818, requiredTags: ["d", "title"] }] } },
],
```

| Key        | Description                                                                                        |
| ---------- | -------------------------------------------------------------------------------------------------- |
| `id`       | This use, unique in the manifest (one action can be declared twice); `extends` merges by it        |
| `action`   | The registered action. One the app hasn't registered is shown as unavailable, not an error         |
| `trigger`  | When it runs: `beforePublish`, `afterPublish`, `input` (while typing), `paste`, `drop`, `completion`, `resolve` |
| `place`    | Or where it's offered: `composer-menu`, `field-toolbar`, `event-header`, `event-menu`, `message-menu`, `entity-create`, or a component's own place `<prefix>:<name>` (`calendar:day`; lower-case words and dashes). A place nothing on the page shows offers nothing. A trigger or a place, not both |
| `input`    | Fixed values, checked against the action's `input` contract                                        |
| `output`   | `{ events: [{ kind, requiredTags }] }`: may only narrow the action's own contract                  |
| `metadata` | `label`, `description`: human text                                                                 |

`create-venue-page` (`@stufftr/plugin-venue`): `field` is the venue field whose page it creates or updates; `default: false` starts its tickbox unticked; `required: true` removes the opt-out.

Field plugins register **field actions** too, for every field of their plugin without a declaration: extracting from the text a field is attached to (`attachTo`), lookups when filling a post from JSON, completion, paste, drop, toolbar buttons, and publish steps that follow from a field's value (a picked wiki entity's new page, saving a place to lists).

Publishing is an action as well: its output contract is the kinds of `publishFormats` and `mapTo` (addressable ones with their `d` tag; a manifest that publishes notes may publish replies as NIP-22 comments, kind 1111).
Every event an action makes is checked **before signing** against the action's registered contract and the declaration's narrowing of it, both: an event outside them is never signed.

### Kinds in normal mode

In normal mode, `mapTo` and `publishFormats` may only name an allowlist of kinds: `1`, `1111`, `20`–`22`, `1063`, `9802` and `30000`–`39999` without the NIP-51 sets (`30000`–`30007`, `30015`, `30030`), `37375` (the old Cashu wallet) and `39000`–`39009` (NIP-29 group metadata).
New kinds fail closed.
Profiles, contacts, deletions, reactions, reposts, reports, zap requests, wallet and auth kinds are what registered actions make, under their own contracts (`@stufftr/list` saving to `10003`/`30003`), not form fields.
A `mapTo` may not write the `d` tag of kind 30078 either: such posts get `stufftr:<manifest id>:<uuid>`, so a hidden field can't overwrite a published manifest or another app's data.
Advanced mode lifts both: a setting of the device (`setAdvancedMode` of `@stufftr/posts/browser`; the manifest creator's "Advanced mode" switch) that every composer on the site follows, or `advanced` on one composer.
The signer is the last check (`allowedKind`, `kindIssues` of `@stufftr/manifest/kindPolicy`).

### Consent

Next to the publish button the composer shows a tickbox for each action that signs events of its own (from its `default`/`required`, then the last choice) and for each setting of the manifest that sends data elsewhere or lowers privacy: a media field's upload servers (`uploadUrl`, `blossomServers`, `userServers: false`) and `keepMetadata`, a profile field's `searchRelays`.
Those that send data before Publish (picking a file, typing a search) are also shown at their field, before first use.
Choices are remembered per manifest address and settings (changed servers ask again), with the last one as the next default (`@stufftr/plugins/consent`).

For a manifest the app doesn't trust (`setConsentPolicy`; a community app may trust its own, a general app none), the settings start unticked, whatever the manifest says.
Unticked, uploads go to the user's own servers, search uses the user's and the app's relays, and a photo's location is stripped; a field that allows nothing else (`userServers: false`) is turned off, with a line saying why.
Manifest relays never get an automatic NIP-42 AUTH. Kinds aren't part of consent.

## Lists

`lists` names the lists people save events made with the manifest to (see [`@stufftr/list`](./packages/list/README.md)): any events, posts as well as wiki pages.
They are offered first, before the user's other lists and a new one, by the Save button on those events (`<str-post-view>`, `<str-wiki-view>`, `<str-venue-view>`) and by `list` fields.
Without `lists` the events have no Save button.

```typescript
{
  id: "venue-entity-v1",
  lists: [
    { id: "want-to-go", label: "Want to go" },
    { id: "visited", label: "Visited" },
    { id: "favourites", label: "Favourites", dTag: "stufftr:favourites" }, // shared with other types
  ],
  listType: "venue",
}
```

| Key        | Description                                                                                    |
| ---------- | ---------------------------------------------------------------------------------------------- |
| `id`       | Short and free (`visited`). The user's list has the d-tag `stufftr:<listType>:<id>` (`stufftr:venue:visited`), so another manifest's `visited` is another list. A manifest extending this one replaces the entry with the same `id` (e.g. to translate its label) and inherits the others |
| `label`    | The list's title when it's created; the user's list keeps its own title afterwards             |
| `dTag`     | Optional fixed d-tag instead, to share one list across manifests (`stufftr:favourites`). Lists of other apps can clash with it; the `stufftr:` prefix makes that unlikely. A list the user creates by name gets `stufftr:<slug of the name>`, so creating "Favourites" is that same list |
| `listType` | Manifest key: the type part of the d-tags, default the manifest's `id`. Set it when the id has a version (`venue-entity-v1`), so later versions and extending manifests (they inherit it) share the user's lists |

Lists shown together with the same title get the type from their d-tag ("Liked (beer)", "Liked (venue)"), and typing the name of a list the user has ticks that list instead of creating another.

A `list` field saves to the lists the author ticks, once the post is published; it adds nothing to the post.
With `input.saveField` it saves that field's wiki entity (the venue field's page, which it may have just created) and offers that entity manifest's `lists`; without it, it saves the post itself and offers the post manifest's own `lists`.
A review can have both.
With a publish format of `kinds: []` a manifest only saves:

```typescript
publishFormats: [{ id: "save", label: "Save only", kinds: [], default: true }],
fields: [
  { id: "venue", type: "geo[]", uiPlugin: "venue", mapTo: [{ kind: 1, target: "tag", tagName: "g" }],
    input: { wikiEntity: "venue-entity-v1" } },
  // listField({ saveField: "venue", label: "Save to lists" }) from @stufftr/list
  { id: "venue_lists", type: "string[]", uiPlugin: "list", mapTo: [{ kind: 1, target: "tag", tagName: "lists" }],
    input: { saveField: "venue" }, metadata: { label: "Save to lists" } },
]
```

## Sections

`view.sections` lists, on the page of an event made with the manifest, the posts that reference it: a wiki page (`<str-wiki-view>`) and a calendar event's page (`<str-calendar-event thread>`) show them with `<str-post-sections>` (`@stufftr/web`), unless they have `hide-sections`.
Each section says which posts, how they show, and whether people can add one there.

```typescript
view: {
  sections: [
    { id: "media", label: "Photos and videos", view: "gallery", self: true,
      add: { manifest: "venue-media-v1", field: "venue" } },
    { id: "reviews", label: "Reviews", kinds: [1, 30078], manifests: ["venue-review-v1"],
      aggregate: [{ op: "count", as: "reviewsCount" }, { op: "mean", field: "rating", as: "reviewsMean" }],
      add: { manifest: "venue-review-v1", field: "venue" } },
    { id: "events", label: "Upcoming events", kinds: [31922, 31923], view: "agenda" },
  ],
}
```

**Which posts.** Those that reference the event: by its address (`a`, and `A` of NIP-22 comments; on a wiki page any author's version counts) or its id (`e`, `E`).
Without `kinds`, any kind but reactions, deletions and other wiki pages.

| Key          | Description                                                                                        |
| ------------ | -------------------------------------------------------------------------------------------------- |
| `id`         | Required, unique: a manifest extending this one replaces the section with the same `id`, e.g. to translate it |
| `label`      | The section's heading                                                                              |
| `kinds`      | Only these kinds, e.g. `[1, 30078]` for reviews, `[30818]` for wiki entities, `[31922, 31923]` for calendar events |
| `manifests`  | Only posts made with these manifests (their ids: the `l` label or the manifest's `a` tag)          |
| `tags`       | Only posts with these tag values, e.g. `{ t: ["punk"] }`                                            |
| `links`      | `true`: also posts with one of the event's `i` links, e.g. gigs naming an artist's profiles before the artist had a page |
| `self`       | `true`: the event itself first, e.g. a page's own photo in its gallery                             |
| `dTagSuffix` | Addressable items of one type, by the end of their d-tag, e.g. wiki entities `-beer`              |
| `role`       | Only wiki entities whose [role row](#references-with-a-role) (this field id) links the page        |

**How they show (`view`).**
- `list` (default): wiki entities in their newest version, opening their page on demand; posts as a short text and author, opening in full.
- `gallery`: the photos and videos of the posts (`<str-media-gallery>`, `@stufftr/plugin-media`), wherever each kind keeps them: `imeta` tags (NIP-92; NIP-68 pictures, kind 20; NIP-71 videos, kinds 21 and 22), `image` / `thumb` tags, `r` tags of image or video files, links in the text, URLs in JSON content.
  The same file shows once (by its hash).
- `agenda`: calendar events from today (`@stufftr/calendar`).
- Another view a package or app registers (`registerView({ id, target: { section: view }, tagName })`, an element with `items`, `section` and `relays`).
  A view that isn't loaded shows as a list.

| Key         | Description                                                                                         |
| ----------- | --------------------------------------------------------------------------------------------------- |
| `view`      | `list`, `gallery`, `agenda` or a registered view                                                    |
| `limit`     | Shown at first (20; galleries 12); "Show more" shows more                                           |
| `aggregate` | Numbers about the posts it lists, see [aggregations](#aggregations) ("12 in total · Rating 4.3 / 5") |
| `add`       | `{ manifest, field }`: an "Add" button opening that manifest's composer (its id, a published manifest's `30078:` address, or the manifest), with `field` linking the page where the page knows how (wiki pages: a picked entity's or a venue's value; calendar events: the event's address, e.g. for a hidden field mapped to an `a` tag; a field taking several gets a list). `also: [{ field, checked? }]`: fields of the page's or event's own manifest whose linked pages "Add" offers as "Also show on" checkboxes, ticked with `checked`; the ticked ones are linked too (`a` tags), so one post shows on each page's gallery, e.g. a gig's photo also on its venue's page (`{ field: 'location', checked: true }`) and, if the user ticks them, its performers' (`{ field: 'performers' }`) |

A section that aggregates, filters on the client (`dTagSuffix`, `role`) or shows a gallery reads up to 500 posts, and still lists `limit`; numbers are computed when shown, never stored.

## Aggregations

A section's `aggregate` is a list of numbers about the posts it lists, as data, so every client computes them the same way (`aggregate` of `@stufftr/manifest/aggregate`; `sectionAggregates` of `@stufftr/posts` reads a section's posts as rows).
Each entry is an operation over a field of the section's `add.manifest`, or a formula over the entries before it:

```typescript
aggregate: [
  { op: "count", as: "reviews" },
  { op: "mean", field: "rating", as: "rating" },
  { op: "mean", normalize: true, as: "score",
    fields: [{ manifest: "venue-review-v1", field: "rating" }, { manifest: "beer-review-v1", field: "score", weight: 0.5 }] },
  { op: "count", groupBy: "style", as: "byStyle" },
  { formula: { "*": [{ var: "rating" }, 20] }, as: "percent" },
]
```

| Key         | Description                                                                                         |
| ----------- | --------------------------------------------------------------------------------------------------- |
| `op`        | `count`, `sum`, `mean`, `median`, `min`, `max`, `distinct`                                          |
| `field`     | A field id (not for a plain `count`: then it counts the posts)                                      |
| `fields`    | Fields of several manifests, each with an optional `weight`                                         |
| `normalize` | `true`: each value scaled to 0–1 by its field's schema `minimum` and `maximum`, so values on different scales (stars 1–5, a score 1–10) compare |
| `groupBy`   | One result per value of this field (a list value counts in each of its groups)                      |
| `formula`   | JSON Logic ([rules](#rules)' operators) over the earlier results by `as` and `constants`, instead of `op` |
| `as`        | The result's name, unique in the whole manifest: views and formulas use it                          |

`<str-post-sections>` shows them on one line: `count` as "12 in total", others with their field's label and maximum ("Rating 4.3 / 5"), groups as "Style: ipa 3, stout 1" (`messages.count`, `aggregate`, `grouped`).

## Alt text

Events of kinds other clients may not know (NIP-78 data, wiki pages, calendar events) carry an `alt` tag (NIP-31): a short summary those clients show instead of nothing or raw JSON. The template of a kind comes from the selected publish format when it publishes that kind (else the first format that does), else the manifest's `alt`, in the `{fieldId}` syntax of [`titleTemplate`](#title-and-d-tag-templates) (`@stufftr/manifest/template`):

```typescript
alt: "Review of {venue}",
publishFormats: [{ id: "app-data", label: "App data", kinds: [30078], alt: "Review of {venue}: {rating}/5" }],
```

Where an event's `alt` comes from, first match wins:

1. **By hand:** a field mapped to the tag, e.g. a "Summary for other apps" field (`mapTo: [{ kind: 30818, target: "tag", tagName: "alt" }]`).
   An empty field falls back to 2 or 3.
2. **The manifest's template:** the publish format's `alt`, else the top-level `alt` (above).
3. **Generated** (below).

Kind 1 gets none: its content is the text.
Wiki pages built from a manifest (`manifestToWikiEvent`) get one the same way as the coordinator's events.
Outside manifests, a published manifest's `alt` is `Form for posts (stufftr manifest): <name>. <description>` (`manifestAlt`), and a site's (NIP-5A) `Website: <title>`.
Encrypted events of private spaces and chats get none, so they show nothing of what they hold.

Without a template, the `alt` is generated: the manifest's `metadata.name`, then the title (from `wikiConfig.titleTemplate`, else the first text field), then the other fields shown in views (`view.order`, else field order) as `label: value`, e.g. `Venue review: Great pub; Rating: 4/5; Place: U Fleků; Date: 2026-12-13`.
Each value is cut at 140 characters and the line ends at a whole field before 280.
Values are written for any language: numbers with a schema `maximum` as `4/5`, enum options by label, dates as ISO dates, references and places by name; media, bare geohashes and fields hidden in views (`visibility.view`) are left out.

### Dates

A `date` field's value is `{ start, end?, tzid? }`: wall-clock dates (`YYYY-MM-DD`) or times (`YYYY-MM-DDTHH:mm`) and an IANA time zone (default: the viewer's).
How it is stored depends on the kind it is written to:

| Kind            | `start` / `end`                                    | Also written                                  |
| --------------- | -------------------------------------------------- | --------------------------------------------- |
| 31922 (all-day) | `YYYY-MM-DD`; `end` is the day after the last day  | one `D` tag per day                           |
| 31923 (timed)   | unix seconds                                       | `start_tzid`, `end_tzid`, one `D` tag per day |
| any other       | its `mapTo` tag at `input.precision`, no `end`     | nothing                                       |

With `input.defaultNow`, an empty value becomes the time of publishing (today with `precision: 'day'`), e.g. NIP-23's `published_at`: the first publishing, kept by edits.

`D` tags are unix day numbers (`floor(unix / 86400)`), at most 366 per event.
NIP-52 defines them for timed events; on all-day events they are an extra tag, so relays can return those by day too.

`@stufftr/calendar` exports a ready calendar event manifest, `CALENDAR_EVENT_MANIFEST` (title, date, location, description, summary, image, tags).
A calendar event manifest maps the field to `start` on both kinds and offers them as two publish formats, so the composer's format picker chooses all-day or timed and the input follows:

```json
{
  "publishFormats": [
    { "id": "all-day", "label": "All-day", "kinds": [31922], "default": true, "userSelectable": true },
    { "id": "timed", "label": "Timed", "kinds": [31923], "userSelectable": true }
  ],
  "fields": [
    {
      "id": "when",
      "type": "date",
      "uiPlugin": "date",
      "required": true,
      "mapTo": [
        { "kind": 31922, "target": "tag", "tagName": "start" },
        { "kind": 31923, "target": "tag", "tagName": "start" }
      ]
    }
  ]
}
```

## Wiki entity manifests

Wiki entities (NIP-54, kind 30818) are pages many people edit, such as a beer, a brewery or a venue.
Their manifests map fields to `tag`, `table` (infobox rows) and `content` (the article), and add `wikiConfig` (type `WikiManifest`).
See [packages/wiki](./packages/wiki/README.md) for the components and API.

```typescript
wikiConfig: {
  titleTemplate: "{name} (Beer)",   // => "Bitcoin (Beer)"
  dTagTemplate: "{name}-(beer)",    // => "bitcoin-beer"
  links: [{ id: "untappd", label: "Untappd", url: "https://untappd.com/b/{i:untappd}" }],
  lead: ["styles", "links"],        // => "Styles: #ipa" before the infobox
}
```

### Sections of entity pages

An entity's page lists what its manifest's [`view.sections`](#sections) say, e.g. a brewery's beers (wiki entities `-beer` in the role `breweries`) or a beer's reviews.

Keep sections to the entity type itself; domain sections belong in a manifest that `extends` it, which only lists what it adds (sections and links merge by `id`, see [inheritance](./ARCHITECTURE.md#manifest-inheritance)).
Like any extending manifest it can add fields too, and create pages: they stay pages of the same type as long as it keeps the parent's title and d-tag templates, and a viewer using the parent shows the added fields among "all data".
An app can also define an extension in its code, unpublished, just to view pages its way.

The same works for translations: a manifest extending another with the same field ids and section or link ids, and only translated labels, shows the pages in another language:

```typescript
{ id: "venue-entity-v1-cs", extends: "venue-entity-v1",
  fields: [{ id: "name", metadata: { label: "Název" } }],
  view: { sections: [{ id: "reviews", label: "Recenze", kinds: [1, 30078], manifests: ["venue-review-v1"] }] } }
```

### Title and d-tag templates

Entity slugs share one namespace with every wiki article, so a beer called "Bitcoin" would collide with the article about Bitcoin.
Templates scope them:

- `{fieldId}` is replaced by the field's value.
  For a reference field (a picked entity) it's the entity's name.
  Static text is kept, and the d-tag is normalized.
- Without `dTagTemplate`, the d-tag is derived from the title.
- The fixed text around the first placeholder is the entity type: pickers search only d-tags with it (e.g. ending in `-beer`).
- When a new entity's slug is taken, the composer asks for a distinguishing detail.
  The detail goes into the name part of both the title and the d-tag, e.g. "Bitcoin (Moonshine Beer)", `bitcoin-moonshine-beer`.
  Slugs are never changed automatically.

### Derived links

`wikiConfig.links` adds links to external pages worked out from the entity's data when it's shown.
They aren't stored on the event, so a site changing its URLs needs only a manifest update.

| Key     | Description                                                                                                                           |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `id`    | Required, unique: a manifest extending this one replaces the link with the same `id`, e.g. to translate its label                     |
| `label` | Link text, e.g. the site's name                                                                                                       |
| `url`   | `{i:<namespace>}`: the entity's `i` tag value without the prefix (`{i:osm}` → `node:123`); `{fieldId}`: a field's value; `{fieldId.key}`: a key of the option selected in an enum field (`{style.code}`). Values are URL-encoded |
| `when`  | Optional: `{ field, equals }`, shown only when that field's value matches (case-insensitive)                                          |

A link is left out when a placeholder has no value, and when the filled-in URL doesn't start with `http://` or `https://` (the manifest schema asks the same of `url`), so a value can't turn a link into `javascript:`.
The wiki view shows these next to the links from `i` tags (OpenStreetMap, Google Maps) and `r` URL tags.

### Lead

Fields kept in tags only (genres as `t` tags, links as `r` tags) aren't in the page's text, so a client that shows only the text, e.g. a Nostr app showing wiki pages in its feed, would show just the infobox.
`wikiConfig.lead` lists such fields: the page starts with a paragraph per field, `Label: value` (the plugin's text for the value, e.g. `Genres: #punk #hardcore`), before the infobox.
The lead is written from the values each time the page is published, and reading the page builds it again from the tags and strips it, so it never becomes a field's text.
Leading paragraphs that start with a lead field's label (`Listen: …`) are stripped too, also when their values read otherwise (a plugin not loaded, another client, tags changed since): they're written again on the next publish.
The first table with a row for one of the manifest's infobox fields is the infobox, also after text.
Fields mapped to the infobox, the content, the `title` or `d` tag, and references are left out (the infobox shows them).

### References with a role

An entity can point to other entities in roles, e.g. a beer's breweries and the brewery it was brewed at.
Give each role its own `ref[]` field (`entity`, usually several) mapped to an `a` tag and to the infobox:

```typescript
{
  id: "brewed_at",
  type: "ref[]",
  uiPlugin: "entity",
  mapTo: [
    { kind: 30818, target: "tag", tagName: "a" },
    { kind: 30818, target: "table" },
  ],
  input: { entityManifest: "brewery-entity-v1" },
  metadata: { label: "Brewed at" },
}
```

- Every referenced entity is a plain `a` tag (`30818:<pubkey>:<d-tag>`), so `#a` queries find all entities that reference it, in any role.
- The infobox row lists the entities as NIP-54 wikilinks, `[Pivovar Z][pivovar-z-brewery]`, which any wiki client shows as links.
  Reading takes each role's entities from its row and their versions' pubkeys from the `a` tags.
- A `ref` field mapped only to an `a` tag gets the `a` tags no row claims.
  An entity written before its manifest had roles (plain `a` tags, no rows) reads into the first role field.
- One entity can have several roles (a collaboration brewed at one of its breweries); its `a` tag is written once.
- Other fields that write an `a` tag (e.g. a venue field linking its venue page) skip the `a` tags role rows claim, so a brewery's own location and its taprooms don't mix.
- A picker on venue pages (an entity manifest with `sources.osm` fields) creates missing ones from OpenStreetMap: "+ Create" searches OSM and runs the [venue hub](#venue-hub).
- Venues in a role can also be a `venue` field of several venues with `linkOnly` and `wikiEntity` mapped to an `a` tag and the infobox (the brewery's `taprooms`): the author searches OSM for each venue, the venue hub creates or links their pages when publishing, and the row lists them.
  The wiki composer builds the page again after its hooks, so the row names the linked pages.

### References with a role in posts

Posts reference entities in roles too, e.g. a beer review's beer, where it was tasted and where it was bought.
A `ref` field mapped to an `a` tag and to the content:

```typescript
{
  id: "tasting_at",
  type: "ref[]",
  uiPlugin: "entity",
  mapTo: [
    { kind: 1, target: "tag", tagName: "a" },
    { kind: 1, target: "content" },
    { kind: 30078, target: "tag", tagName: "a" },
    { kind: 30078, target: "content", path: "tasting_at" },
  ],
  input: { value: { schema: { maxItems: 1 } }, entityManifest: "venue-entity-v1" },
  metadata: { label: "Tasted at" },
}
```

- Kind 1 (plain text): after the text, a NIP-27 mention line per entity, `Tasted at: nostr:naddr1…`, which other clients show as a link.
  Reading matches the line's label to the field (or, if the label changed, the next role field in order); the view shows the text without these lines and a row per role that opens the entity's page.
  An entity without a page (e.g. a performer nobody created a page for) gets a text line instead, its name and web links, `Performers: Not Proven (https://notproven.bandcamp.com)`, also when the text names it; reading gives it back as an entity without a page, and the view lists it with its links, or as the page of its type that one of its links has (`i` tag) when a page was created for it later.
  A field its lines show isn't shown again from its tags (where the post's other `a` tags, e.g. its venue's page, would read as its entities).
- NIP-78 (JSON): the entity's address under the field's key, `{"tasting_at": "30818:…"}`.
- Every entity is also an `a` tag.
  On plain-text kinds a role's tag names the role in its fourth slot, `["a", "30818:…", "", "stufftr:tasting_at"]` (the `stufftr:` prefix keeps it apart from NIP-10 markers), and an entity in two roles gets a tag per role.
  Reading still goes by the lines' labels; reading by the marker, so the labels can be translated, comes with [#24](https://github.com/stufftr-org/kit/issues/24).
  A reference field without a content mapping (the reviewed beer) gets the `a` tags no role claims, and writes plain ones.
- A field's mappings on the kind being published all apply (here the `a` tag and the content).
- Venues in a role use a `venue` field with `linkOnly: true` and `wikiEntity` instead of a picker: the author searches OpenStreetMap, the [venue hub](#venue-hub) creates or links the venue's page when publishing, and the post gets only the page's `a` tag and the role, no `i`/`g`/`location` tags, so several venues (tasted at, purchased at) don't mix.
  The composer builds the post again after the hooks ran, with the linked page in its role (`runPublishHooks`).

### Referencing entity manifests

`entityManifest` (picker) and `wikiEntity` (venue) take an entity manifest reference:

- **A published manifest's address** (`30078:<pubkey>:stufftr:<id>`), fetched from relays.
  Works in any app without setup.
- **An inline manifest object.**
- **An id registered with `registerManifest(manifest)`**: app-local, e.g. for examples.

An entity manifest can `extends` others like any manifest; parents are looked up among registered ids first, then on relays.

Without a manifest, `<str-wiki-view>` uses `STANDARD_WIKI_MANIFEST`, which shows the article text.

### Google Maps links

Authors can paste a Google Maps link into a venue field's search.
The link is read from its text alone (no request to Google, whose terms don't allow taking data from its pages): its name, its point and its CID. The same place is then looked for on OpenStreetMap around that point: among the named places there (Overpass), by its name compared without case, accents, spaces or punctuation, also when one name contains the other ("Speakerbox" is OSM's "Speaker Box"); else with Nominatim's search by that name around the point.
When OSM doesn't have it, the author clicks the place on the map (it zooms to the link's point, without setting it), and the venue gets the author's point, OSM's address there and the link's name; its venue page is created from that.

The CID is kept as `["i", "gcid:<cid>"]` ([our namespace](./NOSTR_CONVENTIONS.md#external-ids-i-tags), not NIP-73); the Google Maps link (`https://maps.google.com/?cid=…`) is worked out from it when shown.
Venue pages are also found by it, so a page created without OSM is filled from OSM once a post picks the OSM place with the same link.
Short share links (`maps.app.goo.gl`) only Google can open: with the app's Places key (`configureVenuePlugin({ getGooglePlacesKey })`) the place is searched by the share text's name and address, else the author pastes the full link.
An AI draft's venue (`{ name, address }`) whose name isn't found is looked for the same way around its address's spot.

With an app's Google Maps Embed API key (`configureVenuePlugin({ googleMapsEmbedKey })`, free and unlimited; not a manifest key, since manifests are public), venues with a Google link show Google's place card in the venue view: name, address, rating and review count, rendered by Google in an iframe that loads when opened.
Nothing from it is read or stored.

### Location levels

A `venue` field with `input.levels` can stand for a country, a city or an exact place, e.g. a brewery's location: its brewery site, or only its city or country when it has no place of its own.
Search offers results of those levels (Nominatim's `addresstype`), and each gets:

| Level   | Tags                                                                                     |
| ------- | ---------------------------------------------------------------------------------------- |
| place   | `i` `osm:node:…`, `g` geohash and its prefixes, and the venue hub (below)                |
| city    | `i` `osm:relation:…`, `g` geohash of 4 characters and its prefixes                       |
| country | `i` `osm:relation:…`, no `g`                                                             |
| all     | `i` `iso3166:CZ` (NIP-73), `i` `wikidata:Q…` when OSM has one, `location` (the name)    |

So "everything in Czechia" is one `#i: ["iso3166:CZ"]` query, whatever level was picked.
Cities and countries get no wiki pages: their identity is ISO 3166, OSM and Wikidata, and disputed areas follow OpenStreetMap.

### Venue hub

A `venue` field with `input.wikiEntity` also creates the venue's wiki page from OpenStreetMap when a review (or a wiki page, e.g. a brewery's location) is published, or updates it when OSM has a newer version of the place; only for an exact place, not a city or country.
The review or page links to it with an `a` tag.
The manifest declares it as a `create-venue-page` [action](#actions) naming the field.
The author sees what will happen, an editable slug and an opt-out checkbox next to the publish button: a page is one more event to sign, and without it the post keeps the venue's own tags, so a page made later still finds it.
The action's `required: true` removes the opt-out; `linkOnly` fields always require it, as their post has nothing but the page's link.
The checkbox starts ticked; `default: false` starts it unticked, and an app overrides both with `configureVenuePlugin({ createPages })`, e.g. `false` for automatic imports.
Unticked, no page is created or updated, but an existing page of the venue is still linked.
A place OpenStreetMap doesn't have (placed by its address or the author's pin) gets a page too, with NIP-73's `i geo:<geohash>` as its id.
This runs when `<str-post-composer auto-publish>` or `<str-wiki-composer auto-publish>` publishes; apps that publish `str-post-submit` or `str-wiki-submit` themselves call `runBeforePublish` (see the [composer docs](./USAGE_GUIDE.md#str-post-composer)).

The venue manifest's fields declare their OSM source with `input.sources.osm`:

- an OSM tag key, e.g. `opening_hours`;
- alternatives separated by `|`, first present wins: `amenity|shop|craft`;
- `@name`, `@street`, `@city` from the picked place's address.

Updates replace only these fields; fields without a source (e.g. the article) belong to the community and are kept.
The entity carries every external ID as an `i` tag (`osm:node:123`), a geohash with its prefixes (`g`), and `["source", "OpenStreetMap", <copyright URL>, "node/123/v42"]` for attribution and the imported version.

The venue's page is found by its external IDs.
When none of them finds it (the venue was picked from another source, e.g. Google while the page came from OSM, or from a duplicate OSM entry), a venue page nearby (within 300 m) with the same name is used, compared without case, accents, spaces and the title's "(qualifier)": the post links it as it is, without syncing another element's OSM data.

Bitcoin payments are OSM tags too, the data [BTC Map](https://btcmap.org) shows: `currency:XBT`, `payment:lightning`, `payment:onchain`, `payment:lightning_contactless`, `check_date:currency:XBT`.
A venue manifest can map them to infobox rows and link to BTC Map with `{ id: "btc-map", label: "BTC Map", url: "https://btcmap.org/merchant/{i:osm}", when: { field: "bitcoin", equals: "yes" } }`.
The manifest creator's `venue-entity-v1` example does both.

## Dashboards

A page of components (#696) is a manifest whose body is a json-render spec without a `StrPost` at its root ([the envelope](#the-envelope-json-render-bodies)).
It replaces #684's dashboards (`root`, `state`, `$bind`, `output`), which were never published.
`<str-dashboard>` (`@stufftr/render/web`) draws one given inline (`.manifest`) or by its address (`src`), with its own state.

```json
{
  "id": "punk-scene",
  "version": "1.0.0",
  "metadata": { "name": "Punk scene" },
  "body": [
    {
      "format": "json-render@0.24",
      "spec": {
        "root": "page",
        "state": { "genre": "punk" },
        "elements": {
          "page": { "type": "StrSplit", "props": { "startSize": "30%" }, "children": [], "slots": { "start": ["genre"], "end": ["agenda"] } },
          "genre": {
            "type": "StrSelect",
            "props": { "label": "Genre", "value": { "$bindState": "/genre" }, "options": [{ "value": "punk", "label": "Punk" }, { "value": "ska", "label": "Ska" }] },
            "children": []
          },
          "agenda": {
            "type": "StrAgenda",
            "props": { "postType": "30078:<pubkey>:stufftr:gig", "authors": "30000:<pubkey>:venues", "tags": { "t": { "$state": "/genre" } } },
            "children": []
          }
        }
      }
    }
  ]
}
```

- **State.** The spec's `state` is where the page starts; a filter writes to it with `$bindState`, and lists read it with `$state`.
  Each `StrDashboard` and `StrPost` inside a page has a state of its own.
- **The host's context** is read-only at `/host`: `mode`, `user` (`pubkey`), `signedIn`, `screen` (`width`, `height`), `event` (on an entity page, the post viewed).
  There are no values per screen size: give two elements a `visible` each, e.g. `{ "$state": "/host/screen/width", "gte": 700 }`.
  `visible` is presentation only: anyone can read a published page.
- **Lists** (`StrFeed`, `StrGallery`, `StrAgenda`, `StrAggregate`) take the keys of format 2's `view.sections` as props, each bindable: `postType` (a manifest's address: posts carrying its label), `manifests` (manifest ids), `links` (addresses or ids the posts link to: on an entity page `{ "$state": "/host/event/address" }`), `authors` (pubkeys or lists of people), `kinds`, `tags`.
  They show posts and have no part in composing one: in compose mode they are drawn as nothing.
- **`StrGallery`** is a `StrFeed` shown as its posts' photos and videos (format 2's `gallery` view); `self` (an address or id, e.g. `{ "$state": "/host/event/address" }`) puts that post's own media first, as a section's `self: true` did.
- **Removable filters** (#700): the reader of a `StrFeed`, `StrGallery` or `StrAgenda` can remove and change the filters that scope it to a community (`authors`, the area `#g`, the topic `t`, `calendar`), to see beyond it, and reset them; never the structural ones (`links`, `postType`, `manifests`, `kinds`).
  The change stays in the list, not in the page's state.
  `"lockFilters": true` (or names, e.g. `["authors"]`) keeps them; the host app's lock (`/host/lockFilters`) wins over the manifest's.
- **Tabs** are `StrTabs` with `StrTab` children (`label`, `icon`, `disabled`); each tab can have `visible` and be changed by `extends`; `selected` is the shown tab's element id.
- **`StrAggregate`** shows numbers over all posts of its source (`aggregate`: `count`, `mean`, … as [aggregations](#aggregations)): it queries relays itself, at most `maxEvents` (default 500, at most 5000; a count then shows as "500+"), and waits for a bound filter to stop changing before it loads again.
  `"result": { "$bindState": "/stats" }` writes its numbers to state, so any element can use them (`"visible": { "$state": "/stats/reviews", "gt": 0 }`); `hideEmpty` hides it when there's nothing to count.
  Without `authors` it counts anyone's posts (the community's authors or the reader's web of trust by default comes with #571).
- **`StrDashboard`** places another page by its address (`src`).

A page is published as kind 30078 with the `d` tag `stufftr:<id>` and the label `dashboard` in the namespace `stufftr.type` (`envelopeToEvent` and `eventToEnvelope` of `@stufftr/manifest/envelopeNostr`; a post type gets the label `manifest`).
One author's page and post type need different ids.
It is loaded like any manifest (`loadForRender`, `loadManifestAt`): its `extends` are merged, then its spec is checked against the registered components' contracts; those issues are `presentation` issues, and the element they name may be left out.

## Changes from format 1

Format 1 manifests (no `format` key) are not read anymore; the repo's manifests were converted (#651), and published ones are republished converted (#652).
A format 1 manifest becomes format 2 so:

| Format 1                                              | Format 2                                                                      |
| ----------------------------------------------------- | ----------------------------------------------------------------------------- |
| no `format`                                           | `"format": 2`                                                                 |
| `mapTo: { … }` or a list                              | `mapTo: [{ … }]`, always a list                                               |
| plugin options in `metadata` (`multiple`, `wikiEntity`, `accept`, …) | in `input`; `metadata` keeps `label`, `description`, `placeholder`, `share`; `multiple` is gone, see the list types below |
| a list plugin's field typed as one value (`string` on `media`; `multiple` on `venue`, `qr`, `payment`, `entity`) | `<type>[]`: `media`, `hashtag`, `list` `string[]`, `profile` `profile[]`, `qr`, `payment` `string[]`, `venue` `geo[]`, `entity` `ref[]`, `reference` `string[]`, `links` `string[]` or `object[]` (after its old type); one value (no `multiple` before) gets `maxItems: 1`. A `reference` value stored as JSON (`{ urls, p, q, a }`) is read as its list |
| limits in `metadata`: stars `min`/`max`, markdown `minLength`/`maxLength`, hashtag `maxTags`, media `maxFiles`, profile `max`, number `min`/`max` | in `input.value.schema`: `minimum`/`maximum`, `minLength`/`maxLength`, `maxItems` |
| `options`                                             | `input.options`                                                               |
| `defaultValue`                                        | `input.value.schema.default`                                                  |
| `type` required                                       | may be left out when `input.value.schema` says what the value is              |
| `viewLayout`, `viewOrder`, `sections`                 | `view.layout`, `view.order`, `view.sections`                                  |
| a section's `id` optional (merged by `label`)         | required; sections, rules and derived links merge by `id` only                |
| a section's `stats: { tag, max }`                     | `aggregate: [{ op: "count", as }, { op: "mean", field, as }]`; the maximum is the field's schema `maximum` |
| `wikiConfig.links[].id` optional                      | required                                                                      |
| `hashtag.autoExtractFrom`, `media.urlAutoExtractFrom`, `reference.enrichFrom` (deprecated) | removed: `attachTo`                                     |
| `venue.googleApiKey`                                  | removed: the app's key (`configureVenuePlugin`), never in a public manifest   |
| `venue.createPage`, `venue.requirePage`               | a `create-venue-page` [action](#actions) with `default`, `required`           |
| validation by type in code                            | JSON Schema (`input.value.schema`, `FORMAT_DEFS`), checked when publishing    |
| —                                                     | `rules`, `constants`, `alt`, `publishFormats[].alt`, `aggregate`              |
