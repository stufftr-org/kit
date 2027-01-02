# Manifest Reference

<!-- #region body -->

A manifest describes a kind of post, a wiki entity, or components put together: the fields, where each field is stored on Nostr, and which component edits and shows it.
Manifests are plain JSON, so they can be published on Nostr (NIP-78, kind 30078) and loaded by any app by address (`30078:<pubkey>:stufftr:<id>`).

A manifest documents itself: `metadata.description` says what it is for, and each field's `description` says what the field means and where its value comes from.
Composers show field descriptions as help text, and views show them as a tooltip on the label.
Write them for the people filling in and reading posts.
This file documents the keys; a manifest's own descriptions document its fields.

A manifest is an **envelope** around one or more **bodies**, each a [json-render](https://github.com/vercel-labs/json-render) spec (#691; the decisions are in [ADR-0023](./adr/0023-manifest-format-json-render.md), accepted).
A post type is a body whose root is a `StrPost` with its fields as children; with any other root it is [components put together](#dashboards).
What changed from format 2 is [at the end](#changes-from-format-2).

Types: `Envelope` in `@stufftr/manifest/envelope`; the post as headless code reads it, `NostrPostManifest` with its `PostField`s, in `@stufftr/manifest/types`.
Loading: `loadEnvelope` and `resolveEnvelope` in `@stufftr/manifest/envelopeLoader`; to draw, `loadForRender` of `@stufftr/render`; with the spec checked against the components, where a manifest is written and published, `checkManifest` of `@stufftr/render` (Q24 on #698).

- [The envelope](#the-envelope)
- [Loading and issues](#loading-and-issues)
- [Merging (`extends`)](#merging-extends)
- [The post (`StrPost`)](#the-post-strpost)
- [Fields](#fields), [value schemas](#value-schemas), [enum options](#enum-options), [component props](#component-props), [groups](#groups)
- [Showing and hiding](#showing-and-hiding), [rules](#rules), [actions](#actions)
- [Saving to lists](#saving-to-lists)
- [Lists on an entity page](#lists-on-an-entity-page) and [aggregations](#aggregations)
- [Alt text](#alt-text), [dates](#dates)
- [Wiki entity manifests](#wiki-entity-manifests)
- [Dashboards](#dashboards)
- [Changes from format 2](#changes-from-format-2)

## The envelope

A venue review (#691's first example):

```json
{
  "$schema": "stufftr:manifest@0.1.0",
  "id": "venue-review",
  "version": "0.1.0",
  "metadata": { "name": "Venue review", "description": "A review of a venue: rating and text." },
  "rules": [
    {
      "id": "lowRatingNeedsText",
      "check": { "or": [{ ">": [{ "var": "rating" }, 2] }, { "!!": { "var": "text" } }] },
      "message": "Say why, for a low rating"
    }
  ],
  "body": [
    {
      "format": "json-render@0.24",
      "spec": {
        "root": "post",
        "elements": {
          "post": {
            "type": "StrPost",
            "props": { "rules": ["lowRatingNeedsText"], "output": { "events": [{ "kind": 30078, "requiredTags": ["d", "a"] }] } },
            "children": ["venue", "rating", "text"]
          },
          "venue": {
            "type": "StrVenue",
            "props": { "label": "Venue", "schema": { "type": "array", "maxItems": 1 }, "required": true, "mapTo": [{ "kind": 30078, "target": "tag", "tagName": "a" }] },
            "children": []
          },
          "rating": {
            "type": "StrStars",
            "props": { "label": "Rating", "type": "number", "schema": { "minimum": 1, "maximum": 5 }, "required": true, "mapTo": [{ "kind": 30078, "target": "content", "path": "rating" }] },
            "children": []
          },
          "text": {
            "type": "StrMarkdown",
            "props": { "label": "Review", "schema": { "type": "string", "maxLength": 2000 }, "mapTo": [{ "kind": 30078, "target": "content", "path": "text" }], "checks": [{ "type": "rule", "args": { "name": "lowRatingNeedsText" } }] },
            "children": []
          }
        }
      }
    }
  ]
}
```

| Key        | Description |
| ---------- | ----------- |
| `$schema`  | `stufftr:manifest@0.1.0` (`ENVELOPE_SCHEMA_ID`): the version of the envelope |
| `id`, `version` | Required. The id identifies the manifest (the `d` tag `stufftr:<id>` when published); publish a new version under the same id |
| `metadata` | `name`, `description` (shown in the composer's header), `author`, `tags` |
| `extends`  | A parent's address or bare id, or an array of them, see [merging](#merging-extends) |
| `fields`   | Field contracts shared by several bodies, by element id, see [fields](#fields) |
| `rules`    | JSON Logic checks by id, named by the post and its fields, see [rules](#rules) |
| `persist`  | Where a reader's state is kept between visits, a target by JSON Pointer into the body's state, see [keeping state](#keeping-state-persist) |
| `app`      | Kept free for a manifest deployed as an app of its own (#1011): any object is accepted, nothing reads it yet |
| `components` | The contract version each component type was written for (`{ "StrStars": "0.2" }`); a type absent, or the whole key, is `"0.1"`, see [component versions](#component-versions) |
| `body`     | Specs by format: `[{ "format": "json-render@0.24", "spec": { "root", "elements", "state"? } }]`. An app renders the body in its most preferred format, in the version its renderer lists first, else the next one it lists as readable (`pickBody`) |

The spec is json-render's: `root` names an element, `elements` holds them by id, each with `type` (the component), `props`, `children` (element ids), and optionally `visible`, `on` (actions by event), `repeat`, `slots`.
Component types are registered ids in PascalCase with `Str`: `StrStars` for the stars field (`<str-stars>`), `StrFeed` for a feed.

### Which manifest an event was made with

Posts and wiki pages made with a post type (`linkManifest` not `false`) say so in two ways:

- **Label** (NIP-32), always: `["L", "stufftr"]`, `["l", "<manifest id>", "stufftr"]`, also when the manifest isn't published (local or inline).
  Events and manifests from before the rename use `nostr-post` (label namespace, d-tag `nostr-post:<id>`); views read both.
- **Address**, when the manifest is published: `["a", "30078:<pubkey>:stufftr:<id>"]`, the exact manifest (the composers' `manifestRef` / `manifest-ref`).

A published manifest is kind 30078 with its JSON as content (`envelopeToEvent`, `eventToEnvelope` of `@stufftr/manifest/envelopeNostr`).
It carries the type label `["L", "stufftr.type"]` with `["l", "manifest", "stufftr.type"]` for a post type and `["l", "dashboard", "stufftr.type"]` for any other manifest, so apps list them on relays without reading other NIP-78 data (`MANIFEST_TYPE_FILTER`).
One author's manifests all need different ids, post types too.

Relays can combine the label with other tags: a list on an entity page asks for `#a` (the entity) and `#l` (the manifest), so a busy venue's beer reviews don't come with every other post linking it.
Posts from before labels existed (`a` tag only) don't show up in such a list.

A post type can also be placed inline in a dashboard: a `StrPost` element with its children (#701).
Elsewhere it is named `<dashboard address>#<element id>` (`postType` of a `StrPost` or a feed, e.g. `30078:<pubkey>:stufftr:prague-gigs#addGig`): the dashboard is loaded with its parents, and the element's subtree, with the `fields` it takes and the `rules`, is the post type.
The element's `title` prop names it (its `metadata.name`, else the element id).
An id that isn't there or isn't a `StrPost` is an issue (`part-not-found`, `part-not-a-post`).
Posts made with it, there or in the published dashboard itself, carry the dashboard's plain `a` tag and the label `["l", "<element id>", "stufftr.part"]` ([NOSTR_CONVENTIONS.md](./NOSTR_CONVENTIONS.md#which-manifest-an-event-was-made-with)); their manifest label is `<dashboard id>#<element id>`.

`StrPost` in view mode (`<str-post>`, also in `<str-wiki-page>`) draws an event with the post type it names (`postTypeRefOf` of `@stufftr/render`): the address (with the part its label names); else the label's id: one the app registered, then any author's published one.
`fetchManifestForEvent` of `@stufftr/manifest/lookup` finds it the same way for code without the renderer (the wiki page's parts use it).
A manifest found by id can differ from the one the event was made with (same id by another author, or a changed version), so `fetchManifestForEvent` uses it only when the event's tags fit its fields.
The lookup reads the newest event that is an envelope, resolves its `extends`, and gives its post; an envelope without a `StrPost` gives none.

An event that names no post type is drawn with its kind's (`kindPostType` of `@stufftr/manifest/kindPostTypes`): the standard post for kind 1, the article for 30023, the calendar event for 31922 and 31923, the standard wiki page for 30818, the place review of other apps for 30360 (each registered by its package's components entry, `registerKindPostType`), else a generic one for the kind: its text and its `t` topics.
So every event has a spec that `StrPost` draws.

## Loading and issues

`loadEnvelope(raw, { parents })` checks an envelope against its JSON Schema (`ENVELOPE_JSON_SCHEMA`), merges it over its parents, picks a body, spreads the envelope's `fields` into the elements, and, when the body's root is a `StrPost`, gives the **post as headless code reads it**: one field list (`fields`, each a `PostField`), the rules, and the post's props.
Publishing, updates, roles, AI fill, chat forms, the wiki and drafts read only that post, never the spec.
`resolveEnvelope(raw, resolve)` first looks the parents up with `resolve` (an id or address → envelope); `builtInPost(envelope)` is the post of one written in code, and throws if it doesn't load.
`loadForRender` of `@stufftr/render` then loads the components' stubs to draw it; it doesn't check the spec against the catalog (Q24 on #698).
Where a manifest is written and published (the manifest creator, the spec field, an app before publishing), `checkManifest` also checks the spec against the catalog (the registered components' contracts); those are `presentation` issues, and when such a spec is drawn anyway, an element whose props its component can't take is left out.
The whole format is also one JSON Schema, made by each build: <https://stufftr.org/kit/manifest.schema.json> ([what it covers](packages/cdn/README.md#the-manifest-format-as-one-json-schema)), for editors, other languages and AI.

What it finds is a list of issues, each with a JSON pointer into the envelope (`/body/0/spec/elements/rating/props/schema`) and a severity:

| Severity       | Means                                                                 | Composer               | View                  |
| -------------- | --------------------------------------------------------------------- | ---------------------- | --------------------- |
| `fatal`        | Not an envelope, a cycle in `extends`, or over the limits             | not loaded             | the event unformatted |
| `event`        | Something that changes the events: a field, `mapTo`, a rule, `publishFormats`, a duplicate id, a field whose component doesn't take its type (`plugin-type`) | won't publish with it  | shown                 |
| `presentation` | Text, an element the catalog doesn't accept, a prop of a component (`plugin-input`), `lists` | publishes              | shown                 |
| `warning`      | Allowed but odd: a field with both `type` and a schema that replaces it | publishes            | shown                 |

Codes of the envelope: `contract-twice` (a contract both inline and in `fields`), `field-unused` (a `fields` entry with no element of that id), `contract-inline` (inline contracts with several bodies), `rule-unknown` (a rule name nothing defines), `removed-in-use` (an element a child removes that is still named), `parent-missing` (a parent, or a parent's own, that wasn't found: `event`; `StrPost` then shows posts of the type but gives no form for one, as fields would be missing), `extends-cycle`, `too-large`, `too-deep` (fatal: more elements or deeper placement than the spec limits, or JSON nesting more than 64 levels anywhere, `MAX_JSON_NESTING`, #705).
Other `event` issues: `structure` (a field the merged manifest leaves incomplete), `schema-ref` (a value schema whose `$ref` points nowhere or back to itself) and `schema-pattern` (a `pattern`, or a `patternProperties` key, that is over 512 characters, doesn't compile as a `u` regex, or repeats a group that repeats inside, like `(a+)+`, which can freeze the page; `detail` says which).
Such a pattern never runs: the value fails with a `pattern` issue instead.
Other warnings: `bare-ref` (`extends`, a field's manifest reference or an "Add"'s `composeLinked` `params.manifest` given as a bare id, which only resolves where an app registered it or at the same author; publish with its `30078:` address) and `rule-object` (a rule comparing a field that holds an object or a list with `==`, `<` and the like: JSON Logic compares those by identity, so the rule never holds as meant).

**Standard Nostr.**
A mapping the NIPs don't define is a `warning`, never an error: it still publishes, "not standard Nostr".
The loader checks each field's `mapTo` against a table taken from the NIPs (`@stufftr/manifest/nostrStandards`): each kind's content format (kind 1, 20, 21, 22, 1111 and the calendar events plain text, 30023 Markdown, 30818 Djot, 30078 anything), the tags each kind defines, the tags any kind may carry (`e`, `p`, `a`, `r`, `i`, `t`, `L`, `l`, `proxy`, `imeta`, `alt`, `expiration`, `content-warning`, `k`, `client`; `d` on addressable kinds), and NIP-73's identifier types for `i` tags.
Its codes: `standard-content` (a field writing Markdown into a plain-text content, or other than Djot into a wiki page's), `standard-tag` (a tag the kind doesn't define), `standard-tag-value` (a field of several lines or formatted text into a tag) and `standard-id` (an `i` field whose `prefix` NIP-73 doesn't list, e.g. `gtin`); `detail` names the NIP.
Their `data` gives the parts by name, for apps to say them in their own words: `kind`, `nip`, and `tag`, `format`, `content` or `idType`.
What a field plugin writes comes from its id: `textarea` several lines of plain text, `markdown` Markdown, `wiki-article` Djot, any other one line (`registerFieldTextFormat` for a plugin's own).
Kinds the table doesn't list aren't checked.
The composer (`StrPost`) checks the events the values would publish the same way, and lists what it finds above Publish.
An intended extension, ours or an app's, is marked with `registerNostrExtension({ id, tags?, idTypes?, content? })` and doesn't warn.

Component versions give `component-newer` and `component-migration` (warnings, see [component versions](#component-versions)); `persist` gives `persist-fallback` (a warning) and the `presentation` issues of [keeping state](#keeping-state-persist).

Kinds outside the [normal mode](#kinds-in-normal-mode) allowlist (`kind-restricted`) and a custom `d` tag on kind 30078 (`d-restricted`) are `event` issues that an app's advanced mode lifts.
Declared [actions](#actions) give `action-trigger`, `action-input`, `action-output` (`event`) and `action-unavailable` (a `warning`: shown as unavailable).

So a view is lenient and a composer strict about what changes the events (`composable`, `composeIssues`; `validateAndCoordinate` of `@stufftr/posts` checks it with the field plugins registered then).
The manifest creator shows every issue.
Messages are not part of an issue: apps make them from `code`, `keyword`, `detail`, `data` and `path` (`schemaIssueText` of `@stufftr/manifest/schemaMessages` has English defaults), so they can be translated.

Limits for manifests from anyone: 200 000 characters of JSON, 300 elements per spec, 30 levels below the root.
Packages register the keys of their own `StrPost` props (`registerManifestPart`: `wikiConfig` by `@stufftr/wiki`, `lists` and `listType` by `@stufftr/list`); registering one late clears the cached results.

## Merging (`extends`)

A manifest names its parents in `extends`: a published manifest's `30078:` address, or a bare id (looked up among the ids an app registered, the standard kind 1 post `kind1-standard-post` among them, then at the extending manifest's author, then any author's, with a `bare-ref` warning).
Several parents merge left to right, the rightmost winning; the child merges over them last.
At most 10 levels and 32 parents in all, counting theirs: more aren't loaded (`extends-too-deep`, `extends-too-many`), as each is a request to the reader's relays.
One way for everything:

- Objects merge per key; `null` removes (an element, a prop).
- `body` entries merge by `format`; `fields` and `rules` by `id`; `persist` per pointer (`null` takes one out); `components` per type (the child's version wins).
- A rule's `check` and an element's `visible` replace the parent's whole.
- In `children` and slots, `"..."` stands for the parent's ids, e.g. `["...", "price"]` adds a field after the parent's; without it the child's list replaces the parent's.
  Other arrays replace the parent's.
- A removed element is taken out of every `children` and slot; one still named elsewhere (the root, an `attachTo`, a `fields` entry, a rule's `var`) is an `event` issue (`removed-in-use`).

A child writes only what it changes, e.g. a translated label:

```json
{
  "$schema": "stufftr:manifest@0.1.0",
  "id": "venue-entity-v1-cs",
  "version": "1.0.0",
  "extends": "30078:<pubkey>:stufftr:venue-entity-v1",
  "body": [{ "format": "json-render@0.24", "spec": { "elements": { "name": { "props": { "label": "Název" } } } } }]
}
```

Keep a base type to the type itself: domain lists and fields belong in a manifest that `extends` it, which lists only what it adds.
Packages give such base types: the standard kind 1 post (`kind1-standard-post`), the calendar event of `@stufftr/calendar` (`calendar-event-v1`) and the photos and videos post of `@stufftr/plugin-media` (`media-post-v1`).
The general review (`review-v1`) is published, to extend by its address ([guide](https://stufftr.org/kit/docs/guide/reviews#extend-the-general-review)).
Translations as separate events (#24) apply as such an overlay by element id.

## The post (`StrPost`)

A post type's body has a `StrPost` at its root; its children are its fields (and, on an entity page, its [lists](#lists-on-an-entity-page)), in the order composers and views show them.
Its props:

| Prop             | Description |
| ---------------- | ----------- |
| `publishFormats` | Choices of event kinds (`kinds`), the `default` one, and whether the author can pick (`userSelectable`). Without it, kinds come from the fields' `mapTo`. `kinds: []` publishes no event of its own, only what its [publish actions](#actions) do, e.g. [save a place to lists](#saving-to-lists). `select: { field, media, portrait? }` chooses a format by the files picked in `field` (all photos, all videos; `portrait`: all taller than wide), until the author picks one: e.g. photos a picture post (kind 20), a portrait video a short video (kind 22), another video a video (kind 21). `alt`: the [alt text](#alt-text) of its kinds |
| `output`         | `{ events: [{ kind, requiredTags }] }`: what publishing may produce, narrowing the kinds above (#598) |
| `linkManifest`   | Default `true`: events made with it carry its [label and address](#which-manifest-an-event-was-made-with). `false` for post types that only preset the editor (e.g. hashtags) and need no custom view, like the standard post and wiki types |
| `rules`          | Names of the envelope's rules, or rules written whole, see [rules](#rules) |
| `constants`      | Named values rules and formulas read (`{ "var": "constants.maxScore" }`) |
| `actions`        | What runs besides publishing the post, e.g. creating a venue's wiki page, see [actions](#actions) |
| `alt`            | The [alt text](#alt-text) template of every kind it publishes |
| `titleTemplate`  | The `title` tag of its events, filled with the post's values, e.g. `{ "pattern": "${name} (Beer)", "mode": "raw" }`; no field maps to `title` then ([wiki entities](#title-and-d-tag-templates)) |
| `dTagTemplate`   | The `d` tag of its addressable events, filled and made a NIP-54 d-tag (`bitcoin-beer`); without it, the title's when `titleTemplate` is set. With the mode `id` it names the thing the post is about by its id, kept as it is: `{ "pattern": "place:${venue}", "mode": "id" }` gives `place:osm:node:123` (a place's OpenStreetMap id, else its point; another thing's page address, or the address in a field mapped to an `a` tag). A second post about the same thing then replaces the author's first |
| `fixedTags`      | Tags each of its events of a kind has, whatever the values: `[{ "kind": 34259, "tag": ["m", "place"] }]`. Not `d` |
| `lists`, `listType` | Lists people save its events to, see [saving to lists](#saving-to-lists) (`@stufftr/list`'s part) |
| `wikiConfig`     | Wiki entity types only, see [below](#wiki-entity-manifests) (`@stufftr/wiki`'s part) |
| `preview`        | Field ids in the order a list shows them in a small box, most important first, see [previews](#lists-on-an-entity-page); default: the order of its fields |
| `hideEmpty`      | Default `true`: in view mode, fields without a value aren't drawn; `false` shows every field ([empty fields](#showing-and-hiding)) |
| `hideFields`     | Field ids not drawn in any mode, neither view nor input; still published with their value; a required one hidden with no value is a warning from the loader and refuses publishing ([hiding fields](#showing-and-hiding)) |
| `hideParts`      | Parts of the post's card and form left out: `card` (the whole frame), `author`, `private`, `actions`, `menu`, `source`, `manifest-note`, `linked`, `updates`, `suggestions`, `raw`, `edit`, `comments`, `header`, `format`, `reply`; the page's list wins ([hiding parts](#showing-and-hiding)) |

**Templates.** The templates in these props (`alt`, `wikiConfig`'s title, d-tag and link templates) are objects with a `pattern` and a `mode`, both required:

```json
"alt": { "pattern": "Article: ${title}; Summary: ${summary}", "mode": "text" }
```

The pattern is in json-render's syntax with bare names (`${name}`), filled in from the post's values when publishing, not from the state.
The mode says how values are written:

- `"raw"`: as stored (d-tags, link URLs, titles).
  A picked entity becomes its name, lists are joined with commas.
- `"text"`: readably, as the [generated alt](#alt-text) writes them: numbers with a schema `maximum` as `4/5`, enum options by label, dates as ISO dates, references and places by name, media left out, each value cut at 140 characters.
  A part between `; ` separators whose placeholders are all empty is left out, so `"Summary: ${summary}"` disappears without a summary.

In either mode a dotted name reads a stored key: `${style.code}` is a key of the option selected in an enum field (or of an object value).
An empty `()` is dropped and extra spaces collapse (`@stufftr/manifest/template`, `templateFill`).
A template written as a plain string, or without `mode`, is rejected.

**State.** Each `StrPost` has a state of its own; its fields bind to it by id, at `/post/<id>` (no `value` binding is written).
`/host` is the host app's context, read-only: `mode` (`compose`, `edit` or `view`), `user` (`pubkey`), `signedIn`, `screen` (`width`, `height`), `embedded` (`true`: drawn inside an app or another manifest, not by itself), `event` (on an entity page, the post viewed: its `address`, `id` and `links`), `space` (the group space the manifest runs in: its `id` and `name`; where [`community`](#keeping-state-persist) values are kept), `lockFilters`.

**Publishing** is the `publish` action, which `StrPost` runs on submit unless its `on.submit` names another.
It checks the fields' schemas, `required` and the rules, maps the values with `mapTo` and `attachTo`, checks the `output` and the kinds allowlist, runs the declared actions, and asks the signer.

## Fields

A field is an element with a contract.
The element's id is the field's id (the key of its value), its type the component that edits and shows it:

```json
"rating": {
  "type": "StrStars",
  "props": {
    "label": "Rating",
    "description": "Overall impression, 1–5",
    "type": "number",
    "schema": { "minimum": 1, "maximum": 5 },
    "required": true,
    "mapTo": [{ "kind": 1, "target": "tag", "tagName": "rating" }],
    "showNumber": true
  },
  "children": []
}
```

The contract (never bound to state):

| Prop          | Description |
| ------------- | ----------- |
| `type`        | The short form of the value's schema, see [value schemas](#value-schemas). May be left out when `schema` says what the value is; `options` without a schema make an `enum`; a field with fields of its own (a [group](#groups)'s rows) is `object[]` for an array schema, else `object` |
| `schema`      | The value's contract, one plain JSON Schema object |
| `required`    | The post can't be published without a value (empty: none, `null`, or `''` in a field that isn't a `string`; an empty optional field isn't checked against its schema) |
| `mapTo`       | Where the value is stored: a list of places (one per kind, or several on one kind) |
| `mapBehavior` | With several `mapTo` entries: `first-active` (default) or `all-active` (write to every published kind) |
| `attachTo`    | Id of another field this one works on instead of showing its own input, e.g. hashtags extracted from the text field, with a button in its toolbar. The loader checks the element exists; `null` in a manifest that `extends` another clears the parent's |

The contract is written inline in the props, or in the envelope's `fields` under the element's id (`{ "id": "price", "type": "number", "mapTo": [...] }`), which the loader spreads into the element's props; never both (`contract-twice`).
With more than one body, contracts go in `fields` (`contract-inline`), so every body publishes the same events.

Every field also takes:

| Prop          | Description |
| ------------- | ----------- |
| `label`       | Shown in composers and views; default: the field id |
| `description` | What the field means and where its value comes from: help text and label tooltip |
| `placeholder` | Example input shown in an empty input |
| `hint`        | Short code text shown after the label in composers, not in views (Q39 on #691); a generated props form sets it to the prop's key |
| `checks`      | Where a [rule](#rules)'s error shows: `[{ "type": "rule", "args": { "name": "…" } }]` |
| `sources`     | Where the value comes from, by provider: `{ "osm": "opening_hours" }` when an entity page is made from OpenStreetMap (the [venue hub](#venue-hub)); `{ "share": "text" }` or `"url"` for what's shared into the app (a share from another app, a post preset: `sharedFormData`; without one, shared text goes to `content`) |

Any other prop is an option of the field's component, checked against its contract ([component props](#component-props)).
The texts are what translations replace.

`mapTo` targets:

| `target`    | Stored in                                                                     | Notes                                                   |
| ----------- | ----------------------------------------------------------------------------- | ------------------------------------------------------- |
| `'content'` | The event content. For NIP-78 (30078) posts a JSON object, at `path` if given | `path`: dot path, e.g. `"venue.address.city"`           |
| `'tag'`     | A tag named `tagName`: relay-filterable                                       | e.g. `t`, `a`, `i`, `g`, `title`, `rating`. `tagExtra`: fixed elements after the value, e.g. `{ tagName: "proxy", tagExtra: ["web"] }` writes NIP-48's `["proxy", <url>, "web"]`. Fields sharing a tag name are told apart by it when read: a review's `["rating", "0.900", "drinks"]` is the field's with `tagExtra: ["drinks"]`. `scale`: a number on a scale other apps share, read back in the field's own (its schema's `maximum`, default 5): `"fraction"` writes 4 of 5 as `0.800`, `"stars"` as `4`, whole stars from 1 to 5 only ([reviews](/guide/reviews.md)) |
| `'table'`   | A row of the infobox table in a wiki entity's content (kind 30818); a [group](#groups) as a table of its own, on every kind with plain text | Wiki pages are written by `@stufftr/wiki`, not the core coordinator |

Built-in fields: `StrText`, `StrTextarea`, `StrNumber` (`step`, limits from the schema's `minimum`/`maximum`), `StrSelect` (with `options`), `StrCheckbox`.
The view shows a built-in field's tag as text: `title` as the heading, others as "label: value", web links clickable.

## Value schemas

A field's value is checked against a JSON Schema (draft 2020-12, `@cfworker/json-schema`), its `schema`, before it's published (`validateFieldValue`, by the coordinator).
The short form `type` stands for a schema, so most fields need none:

| `type`                           | Schema                                                                                   |
| -------------------------------- | ---------------------------------------------------------------------------------------- |
| `string`                         | `{ "type": "string" }`: one text                                                         |
| `number`, `boolean`              | `{ "type": "number" }`, `{ "type": "boolean" }`                                          |
| `enum`                           | `{ "enum": [...] }`, the values of `options`                                             |
| `geo`, `ref`, `date`, `profile`  | `{ "$ref": "https://stufftr.org/format/2/defs#/$defs/<type>" }`: a geohash or place (or its wiki page, `{ wikiEntity: { pubkey, dTag } }`), an entity reference or address, a `{ start, end?, tzid? }`, a person `{ pubkey, relay?, role? }` (`FORMAT_DEFS`) |
| `object`                         | one component's object (`links` entries), or a [group](#groups)'s fields                 |
| `<type>[]`                       | a list of them: `{ "type": "array", "items": <the type's schema> }`, e.g. `string[]`, `geo[]`, `ref[]`, `profile[]` |

Each type is one value; a list is its `<type>[]`, limited by the schema's `maxItems`.
Components that take several values hold a list, also with `maxItems: 1` (one venue, one picked entity): `StrMedia`, `StrHashtag`, `StrList` (`string[]`), `StrProfile` (`profile[]`), `StrQr`, `StrPayment` (`string[]`), `StrVenue` (`geo[]`), `StrEntity` (`ref[]`), `StrReference` (`string[]`: a URL or NIP-21 URI each), `StrLinks` (`string[]` links or `object[]` entries).
A field whose type doesn't fit its component's is a load issue (`plugin-type`).
In a NIP-78 post's JSON content a list with `maxItems: 1` is written as its one value, any other list as a list; readers take both, also when a manifest later raises `maxItems`.
A given schema with `type`, `$ref`, `enum`, `const`, `anyOf`, `oneOf` or `allOf` replaces the short form; one without them refines it, e.g. `{ "maximum": 5 }` on a `number`, `{ "maxItems": 3 }` on a list.
The value's limits are in the schema only: components read them from it (a stars field's `maximum` is its number of stars, a media field's `maxItems` its most files), so they aren't repeated in other props.
The default value is the schema's `default`.

## Enum options

An `enum` field's `options` are objects with the stored value and the text people see:

```json
"options": [
  { "value": "american-ipa", "label": "American IPA", "group": "21. IPA", "code": "21A", "category": "21" },
  { "value": "kellerbier", "label": "Kellerbier", "group": "27. Historical Beer", "code": "27A" }
]
```

| Key           | Description                                                                               |
| ------------- | ----------------------------------------------------------------------------------------- |
| `value`       | Required, unique. What is published, through the field's `mapTo` like any field value. Also the stable id translations refer to |
| `label`       | Shown in selects and views; default: the value                                            |
| `group`       | Selects list the option under this heading (`<optgroup>`); the search list shows it beside the option |
| `description` | Tooltip on the option                                                                     |
| other keys    | Strings that are never published, only read by templates, e.g. `code` and `category` in an external list: [link templates](#derived-links) read them as `${fieldId.key}` |

The schema's `enum` is made from the values.
Composers show a select, or for more than 20 options a search input that filters the labels as you type (`searchable: true | false` overrides that).
Text that matches no option clears the value.

The value is published once, where `mapTo` says, so an event holds one piece of information per field.
Prefer readable values (`american-ipa` in a `t` tag) over codes few people know.
A wiki infobox row (`table` target) shows the label instead, for clients without the manifest.
Reading matches a stored text to the option by value, or by value or label ignoring case, so events written with an older list still load.

Long, shared lists belong in a base manifest that others `extends`.
The manifest creator's `beer-style-bjcp-2021` example (`tools/manifest-creator/lib/manifests/beerStyleBjcp2021.json`) holds the 121 BJCP 2021 beer styles, mapped to `t` for posts and wiki entities; the beer entity extends it and links each style to bjcp.org with `https://www.bjcp.org/style/2021/${style.category}/${style.code}/`.

## Component versions

Components change with the kit while published manifests stay (ADR-0024).
A component keeps its name; its contract's version (`version` in its registration) says which shape a manifest was written for.
Versions are strings like the format's and the kit's: `"0.1"` by default, and only a breaking change raises it (`"0.2"`, …, `"0.10"`, compared as numbers).
Until 1.0 a breaking change may ship without a migration: old manifests are still recognised and the editor warns; from 1.0 on it ships a migration of old props to new ones (or the old version's implementation is kept beside the new one, ADR-0024).
The envelope records the version each type was written for:

```json
"components": { "StrStars": "0.2" }
```

- A type absent, or the whole key, is `"0.1"`: only types above it are written, so manifests of unchanged components carry no `components` at all.
  Publishing a manifest (`publishManifest`, the manifest form's Publish) writes it, for the types the body uses (`recordComponentVersions` of `@stufftr/render`): the spec was checked against the current contracts, so it records their versions.
- Keys are element types (registered or not), values versions (`COMPONENT_VERSION_PATTERN`: two whole numbers as a string, `"0.2"`); anything else fails the envelope's schema (`fatal`).
- Loading (`loadForRender`) compares it with the registered contracts: props written for an older version are migrated, step by step, with the migrations the component registered (`registerPropsMigration` of `@stufftr/plugins/propsMigrations`), before the spec is drawn or checked; nothing is republished.
  A step that's missing or fails leaves that element's props as written, drawn tolerantly, with a `component-migration` warning.
- A manifest written for a newer version than the app's component (an older app) is drawn as written, tolerantly, with a `component-newer` warning at `/components/<type>`.
- `extends` merges it per type, the child's version winning.
- Republishing stamps the current versions, after a warning (Q32 on #698): when a manifest is opened in an editor (the spec field) and it records an older version than the app's for a type it uses, the editor warns ("`StrStars` has changed since this manifest was written (version 0.1 → 0.2): check and test it before publishing."; `outdatedComponents` of `@stufftr/render`).
  A type is left out where the registered migrations change none of its props: such a manifest needs no new version by hand.
  Publishing asks again while that type's elements are unchanged since the manifest was opened (`unchangedOutdated`), so the new stamp is a conscious choice.
  Where the component registered migrations from the recorded version to the current one, a button beside the warning applies them to the body (`migrateComponent`): the props are rewritten; nothing is migrated automatically.

## Component props

Each field component declares what it takes as a JSON Schema (its contract, see [PLUGINS.md](./PLUGINS.md)); `@stufftr/render` builds the catalog from those contracts, so a prop the component doesn't take is a `presentation` issue (`plugin-input`).
Limits are in the value's schema:

| Component            | `type`   | Value schema limits      | Props                                                                                                                                                                                                                  |
| -------------------- | -------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `StrStars`           | `number` | `minimum`, `maximum` (1–5) | `step`, `showNumber`                                                                                                                                                                                                         |
| `StrChapterRatings` | `object` | | `chapters` (`value`, `label`, `max` of each): the points in the text it is `attachTo`, see its [README](packages/plugin-stars/README.md#strchapterratings-in-a-post-type) |
| `StrMarkdown`        | `string` | `minLength`, `maxLength` | `defaultMode` (`'wysiwyg'` \| `'raw'`: the editor it starts in, formatted or Markdown), `minHeight`                                                                                                                         |
| `StrHashtag`         | `string[]` | `maxItems` (20)        | `suggestions`, `autoExtract` (from the `attachTo` field, default `true`), `extractFrom` (the text field's id, for a field with its own input instead of `attachTo`)                                                                                                                                                     |
| `StrMedia`           | `string[]` | `maxItems` (10)        | `accept` (MIME types, a list), `maxSize` (bytes, after shrinking), `blossomServers` (Blossom servers to upload to, after the user's own kind 10063 list), `userServers` (`false`: not the user's own servers), `uploadUrl` (NIP-96 endpoint tried last, default nostr.build; servers that aren't public `https://` ones aren't used), `imeta` (`true`: an `imeta` tag per file next to the mapped tag; a field mapped to the `imeta` tag, e.g. NIP-68 pictures, always writes them), `keepMetadata` (`true`: keep the files' metadata, such as where a photo was taken or a video recorded; removed by default from JPEG, PNG, WebP, HEIC and AVIF photos and MP4 and MOV videos, without re-encoding them, and shrinking drops it anyway), `alt` (`true`: a description input under each photo, written to its `imeta` tag), `allowUrl`, `allowUpload`, `urlAutoExtract`, `quality` (`low`, `mid`: default, `full`: how much photos are shrunk on the device before upload, until the user picks; their pick is remembered), `qualityChoice` (`false`: no choice, always `quality`), `uploadLater` (`false`: never offer "Upload later, on wifi" here, even in a composer with `upload-later`) |
| `StrReference`       | `string[]` |                        | `urlDedupeMode` (`'normalized'` \| `'exact'` \| `'origin-path'`)                                                                                                                                                             |
| `StrIdentifier`      | `string` |                          | `prefix` (`i` tag namespace, e.g. NIP-73 `isbn`; others are [our own](./NOSTR_CONVENTIONS.md#external-ids-i-tags))                                                                                                          |
| `StrGeo`             | `geo`    |                          | `precision` (geohash length 4-9, default 6), `defaultZoom`, `allowSearch`                                                                                                                                                    |
| `StrDate`            | `date`   |                          | `precision` (`'day'` default \| `'time'`), on kinds other than NIP-52 calendar events; `defaultNow: true`: left empty, the value is the time of publishing (an article's `published_at`; an edit keeps the value it opened with); `formatPicker: true`: the post's formats (All-day, Timed) are picked at this field; `zoneFrom`: the id of the field with the place, whose time zone is offered; see [dates](#dates) |
| `StrLinks`           | `string[]` / `object[]` | `maxItems` (`1`: one link) | `rules` (the field's own link rules: buttons, QR codes, links, and players from the app's allowed hosts, see [plugin-links](./packages/plugin-links/README.md#rules)); `layout: 'cards'` (each link a card); `showUrl: false` (players without their link under them; default: the app's `configureLinks`, else shown). A link shows as its rule says: a player (YouTube, Spotify, SoundCloud, Vimeo, Bandcamp), a site's button, a QR code or a link. The type decides the items: links (`string[]`, e.g. mapped to `r` tags), or entries `{ url, label?, icon?, description? }` (`object[]`, in a NIP-78 post's content; the input then offers "Label and description") |
| `StrQr`              | `string[]` | `maxItems` (`1`: one code) | Each value (a `lightning:`, `bitcoin:` or `nostr:` URI, or an `https:` link) shows as a QR code made locally, with Copy and an Open link                                                         |
| `StrPayment`         | `string[]` | `maxItems` (`1`: one way to pay) | `amounts` (preset amounts in sats, default `[21, 100, 1000, 5000]`). A value is what a payment method recognises: a Lightning address, an LNURL or an npub (zaps or invoices), an on-chain Bitcoin address (a QR code, with an amount when set), or an app's method. The view zaps the event's author |
| `StrProfile`         | `profile[]` | `maxItems` (most people) | `roles` (role suggestions, e.g. `['host', 'speaker']`), `searchRelays` (NIP-50 relays to search profiles; default `DEFAULT_SEARCH_RELAYS`). The value: `{ pubkey, role?, relay? }[]`, written as `["p", pubkey, relay, role]`. With `attachTo` a text field: `@` mentions in it (`nostr:npub…`), the people mentioned get `p` tags |
| `StrVenue`           | `geo[]`  | `maxItems` (`1`: one venue) | Like `StrGeo`, plus `providers` (`['osm']`; `'google'` with the app's Places key, see [Google Maps links](#google-maps-links)) and `levels` (`['country', 'city', 'place']`, default exact places, see [location levels](#location-levels)), `wikiEntity`: the venue's wiki page type, an id, address or inline manifest, see [venue hub](#venue-hub) (created by the `create-venue-page` [action](#actions)); `linkOnly` (only the page's `a` tag and the venue's ids, see [roles in posts](#references-with-a-role-in-posts)); `searchFrom`: the id of a text field naming the place, e.g. from an imported file: while none is picked, a button searches for it. Several venues (no `maxItems: 1`) are edited as a list |
| `StrGroup`           | `object` / `object[]` | `minItems`, `maxItems` (rows) | Its fields are its children, see [groups](#groups) |
| `StrSpec`            | `object[]` |                        | A manifest's body (`[{ format, spec }]`) edited as a tree and its elements' forms, with the post's other values as the rest of the manifest (`@stufftr/plugin-spec`); its check blocks publishing on fatal issues, the rest are warnings. `relays`: where a post type placed inline is published as its own (default: the user's) |
| `StrList`            | `string[]` |                        | `saveField`: the field whose value is saved (a venue field's page, or the place's id when it has none; an entity field's entity); without it, the post itself. `relays`: read and saved to besides the user's own ([public ones only](#dashboards)). The value: list addresses and `new:<title>`. See [saving to lists](#saving-to-lists) |
| `StrEntity`          | `ref[]`  | `maxItems` (`1`: one entity) | `entityManifest`: the entity type ([reference](#referencing-entity-manifests): an id, a `30078:` address or `naddr1…`, looked up on `relays` too), which limits search to it and enables "+ Create"; `relays`; `minSearchLength` (2); `emitExtraTags` (`false`: don't copy the entity's `i` tags). Without `maxItems: 1` it picks several. In a post's view, each linked page is a row that opens it; "+ Create" pages are published with the post, and the other pickers of the same `entityManifest` in the form offer them too (the same page, created once) |

## Groups

A field made of fields: a `StrGroup` (`@stufftr/plugin-group`) whose children are its fields, one object, or a list of rows (`schema: { "type": "array" }`), e.g. a line-up.
Its fields are written like a post's; their `mapTo` is optional.

```json
"lineup": {
  "type": "StrGroup",
  "props": { "label": "Line-up", "schema": { "type": "array", "maxItems": 20 }, "mapTo": [{ "kind": 31923, "target": "table" }] },
  "children": ["band", "start"]
},
"band": {
  "type": "StrEntity",
  "props": { "label": "Band", "schema": { "type": "array", "maxItems": 1 }, "required": true, "mapTo": [{ "kind": 31923, "target": "tag", "tagName": "a" }] },
  "children": []
},
"start": { "type": "StrText", "props": { "label": "On stage", "type": "string" }, "children": [] }
```

`StrGroup` keeps its own Add and Remove for rows.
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
A field shown only in some rows has a `visible` that reads its own row with `$item`: `{ "$item": "guest", "eq": true }` shows it where the row's `guest` is ticked, whatever the other rows say.
`$state` reads the post as everywhere, for all rows at once: `{ "$state": "/post/paid", "eq": true }`.
A `required` field in a group is asked for only in a row with something filled in: an optional group nobody touched, and an empty row, don't stop publishing.
With `required` on the group too, at least one filled row is needed.
The publish actions of plugins don't run for a group's fields: a page created with "+ Create" in a row isn't published with the post.
Update comments leave groups out.

## Showing and hiding

An element's `visible` is json-render's condition, over the state (`$state` with `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, and `$and`, `$or`, `not`):

```json
"price": {
  "type": "StrNumber",
  "props": { "label": "Price (€)", "type": "number", "mapTo": [{ "kind": 31923, "target": "tag", "tagName": "price" }] },
  "children": [],
  "visible": { "$state": "/post/paid", "eq": true }
}
```

A post's own values are at `/post/<id>`, a [group's](#groups) row at `$item`; the host's context at `/host`, e.g. `{ "$state": "/host/mode", "neq": "view" }` for a field shown only while composing, `false` for one never shown (a field filled by [Add](#lists-on-an-entity-page)).
Inside a post it reads only these, and a path an element of the post writes (`$bindState`), e.g. whether a `StrDisclosure` is open.
`visible` only shows and hides: it doesn't make a field optional and doesn't protect anything, since anyone can read a published manifest and event.
A field needed only in some cases is written as a [rule](#rules) instead of `required`, e.g. `{ "or": [{ "!": { "var": "paid" } }, { "!!": { "var": "price" } }] }` for "a paid gig needs its price".
The headless post has no visibility: headless code sees every field.

**A post's text in view mode.** A field that fills the event's `content` is shown without its label, as a post's text is; the built-in `StrTextarea` shows it as a note's text (links, images and videos, #hashtags and `nostr:` mentions in place, `<str-note-text>`).

**Empty fields in view mode.** While a post is viewed, a field without a value (none, `""` or `[]`) isn't drawn, so a gig without performers shows no bare "Performers" label.
`StrPost`'s `hideEmpty` (default `true`) turns this off: `"hideEmpty": false` in the manifest, or the host's `hideEmpty` property on the element, shows every field.
No `visible` is needed for it.

**Hiding fields where a post is shown** (e.g. an app with a map hides a review's location; a venue's page hides, in its reviews, the venue it shows already).
A hidden field is still published and still in the post's values; only its view isn't drawn.
- In an app's own variant of the post type: an envelope that `extends` it and sets the element's `visible` to `false`, e.g. `{ "extends": "30078:<pubkey>:stufftr:venue-review-v1", "body": [{ "format": "json-render@0.24", "spec": { "elements": { "geo": { "visible": false } } } }] }`.
- Where the post is shown, without a manifest: `StrPost`'s `hideFields` (field ids, also the element's `hideFields` property), and a `StrFeed`'s `itemHide`, which its posts get as theirs, e.g. `"itemHide": ["venue", "geo"]` on a venue page's reviews.
- `hideFields` applies in every mode (Q22 on #698): composing or editing, the field's input isn't drawn either, and its value (from `values` or a preset) is still published.
  A required field hidden with no value is the setup's mistake: the loader warns about a `StrPost` whose `hideFields` names a required field of its own with no `default` or `values` entry, the preset form refuses to save such a preset (`presetHiddenRequired`), and publishing refuses at the post ("Venue is required but hidden and has no value"), not at the field nobody sees.

**Hiding parts of the post** (Q18 on #698): `StrPost`'s `hideParts` lists parts of its card and form to leave out, e.g. `["menu", "source"]`, or `["card"]` for a post drawn inside another page's layout (its body without the frame).
The post type's `StrPost` sets its own; where it is shown, another list replaces it: the element's `hideParts` property (attribute `hide-parts`), else `/host/hideParts` of the manifest drawing it, as with `lockFilters`.

## Rules

Checks across fields (or with constants) that a schema of one value can't say: the end after the start, a price under the post's maximum.
A rule is [JSON Logic](https://jsonlogic.com) over the post's values by field id and `constants`; publishing waits while one is false, and the composer shows its `message` at the fields whose `checks` name it (else below the publish button).

```json
"rules": [
  { "id": "endAfterStart", "check": { "<=": [{ "var": "start" }, { "var": "end" }] }, "message": "The end comes after the start" }
]
```

| Key       | Description                                                                             |
| --------- | --------------------------------------------------------------------------------------- |
| `id`      | Unique among the manifest's rules; `extends` merges by it                               |
| `check`   | JSON Logic; true (truthy) passes                                                        |
| `message` | What the author sees when it fails                                                      |

A rule shared by bodies or named by several fields goes in the envelope's `rules`, and `StrPost`'s `rules` names it; one used once may be written whole in `StrPost`'s `rules`.
A field shows a rule's error through its `checks` (`{ "type": "rule", "args": { "name": "…" } }`); the rule itself is checked once, post-wide, before publishing, whether no field, one or several name it, and also while a field that shows it is empty: a rule is often an invariant across fields ("a low rating needs text").
A name nothing defines is an `event` issue (`rule-unknown`).
`var` reads only a value's own keys (`hasOwn`), never inherited ones; in a group, the row's values first, then the post's.

Operators (`RULE_OPERATORS`, a subset of JSON Logic with its semantics, checked against its shared tests): `var`, `==`, `===`, `!=`, `!==`, `<`, `<=`, `>`, `>=` (`<` and `<=` with three arguments: between), `+`, `-`, `*`, `/`, `%`, `min`, `max`, `and`, `or`, `if` / `?:`, `!`, `!!`.
A rule with another operator is an `event` issue: composers don't publish with it.
Single-field limits belong in the value's schema, not in rules.

## Actions

What runs besides publishing the post: an operation that may produce events (ADR-0009, ADR-0020).
The app registers actions (`registerAction` of `@stufftr/plugins`); a post type declares the ones it uses in `StrPost`'s `actions`, with their settings and when they run:

```json
"actions": [
  { "id": "venue-page", "action": "create-venue-page", "trigger": "beforePublish",
    "input": { "field": "location", "default": true, "required": false },
    "output": { "events": [{ "kind": 30818, "requiredTags": ["d", "title"] }] } }
]
```

| Key        | Description                                                                                        |
| ---------- | -------------------------------------------------------------------------------------------------- |
| `id`       | This use, unique in the manifest (one action can be declared twice); `extends` merges by it        |
| `action`   | The registered action. One the app hasn't registered is shown as unavailable, not an error         |
| `trigger`  | When it runs: `beforePublish`, `afterPublish`, `input` (while typing), `paste`, `drop`, `completion`, `resolve` |
| `place`    | Or where it's offered: `composer-menu`, `field-toolbar`, `field-below`, `event-header`, `event-menu`, `message-menu`, `entity-create`, or a component's own place `<prefix>:<name>` (`calendar:day`; lower-case words and dashes). A place nothing on the page shows offers nothing. A trigger or a place, not both |
| `input`    | Fixed values, checked against the action's `input` contract                                        |
| `output`   | `{ events: [{ kind, requiredTags }] }`: may only narrow the action's own contract                  |
| `metadata` | `label`, `description`: human text                                                                 |

`create-venue-page` (`@stufftr/plugin-venue`): `field` is the venue field whose page it creates or updates; `default: false` starts its tickbox unticked; `required: true` removes the opt-out.

Field plugins register **field actions** too, for every field of their component without a declaration: extracting from the text a field is attached to (`attachTo`), lookups when filling a post from JSON, completion, paste, drop, toolbar buttons, and publish steps that follow from a field's value (a picked wiki entity's new page, saving a place to lists).

Elements run actions from their events with json-render's `on`, e.g. a button's `"on": { "press": { "action": "composeLinked", "params": { … } } }`.
An action other than the built-in ones (`setState` and the like) runs only from a press or a submit.
`publish` runs as it is only from the post's own Publish (its `submit`): from any other control of the spec (a button with a label of its own), the app first asks the user itself, showing the events they would sign, fields the page hides included, and in a post being shown (view mode with `/host/event`) it doesn't run.
Publishing is an action as well (`publish`): its output contract is the kinds of `publishFormats` and `mapTo` (addressable ones with their `d` tag; a post type that publishes notes may publish replies as NIP-22 comments, kind 1111), narrowed by `output`.
Every event an action makes is checked **before signing** against the action's registered contract and the declaration's narrowing of it, both: an event outside them is never signed.

### Kinds in normal mode

In normal mode, `mapTo` and `publishFormats` may only name an allowlist of kinds: `1`, `1111`, `20`–`22`, `1063`, `9802` and `30000`–`39999` without the NIP-51 sets (`30000`–`30007`, `30015`, `30030`), `37375` (the old Cashu wallet) and `39000`–`39009` (NIP-29 group metadata).
New kinds fail closed.
Profiles, contacts, deletions, reactions, reposts, reports, zap requests, wallet and auth kinds are what registered actions make, under their own contracts (`@stufftr/list` saving to `10003`/`30003`), not form fields.
A `mapTo` may not write the `d` tag of kind 30078 either, nor `fixedTags` any `d`: such posts get `stufftr:<manifest id>:<uuid>`, so a hidden field can't overwrite a published manifest or another app's data.
Advanced mode lifts both: a setting of the device (`setAdvancedMode` of `@stufftr/posts/browser`; the manifest creator's "Advanced mode" switch) that every composer on the site follows, or `advanced` on one composer.
The signer is the last check (`allowedKind`, `kindIssues` of `@stufftr/manifest/kindPolicy`).

### Consent

Next to the publish button the composer shows a tickbox for each action that signs events of its own (from its `default`/`required`, then the last choice) and for each setting of the post type that sends data elsewhere or lowers privacy: a media field's upload servers (`uploadUrl`, `blossomServers`, `userServers: false`) and `keepMetadata`, a profile field's `searchRelays`.
Those that send data before Publish (picking a file, typing a search) are also shown at their field, before first use.
Choices are remembered per manifest address and settings (changed servers ask again), with the last one as the next default (`@stufftr/plugins/consent`).

For a manifest the app doesn't trust (`setConsentPolicy`; a community app may trust its own, a general app none), the settings start unticked, whatever the manifest says.
Unticked, uploads go to the user's own servers, search uses the user's and the app's relays, and a photo's location is stripped; a field that allows nothing else (`userServers: false`) is turned off, with a line saying why.
Manifest relays never get an automatic NIP-42 AUTH.
Kinds aren't part of consent.

## Saving to lists

`StrPost`'s `lists` names the lists people save events made with it to (see [`@stufftr/list`](./packages/list/README.md)): any events, posts as well as wiki pages.
They are offered first, before the user's other lists and a new one, by the Save button on those events (`StrPost` in view mode, `<str-wiki-page>`, `<str-venue-view>`) and by `StrList` fields.
Without `lists` the events have no Save button.

```json
"props": {
  "lists": [
    { "id": "want-to-go", "label": "Want to go" },
    { "id": "visited", "label": "Visited" },
    { "id": "favourites", "label": "Favourites", "dTag": "stufftr:favourites" }
  ],
  "listType": "venue"
}
```

| Key        | Description                                                                                    |
| ---------- | ---------------------------------------------------------------------------------------------- |
| `id`       | Short and free (`visited`). The user's list has the d-tag `stufftr:<listType>:<id>` (`stufftr:venue:visited`), so another type's `visited` is another list. A manifest extending this one replaces the entry with the same `id` (e.g. to translate its label) and inherits the others |
| `label`    | The list's title when it's created; the user's list keeps its own title afterwards             |
| `dTag`     | Optional fixed d-tag instead, to share one list across types (`stufftr:favourites`). Lists of other apps can clash with it; the `stufftr:` prefix makes that unlikely. A list the user creates by name gets `stufftr:<slug of the name>`, so creating "Favourites" is that same list |
| `listType` | `StrPost` prop: the type part of the d-tags, default the manifest's `id`. Set it when the id has a version (`venue-entity-v1`), so later versions and extending manifests (they inherit it) share the user's lists |

Lists shown together with the same title get the type from their d-tag ("Liked (beer)", "Liked (venue)"), and typing the name of a list the user has ticks that list instead of creating another.

A `StrList` field saves to the lists the author ticks, once the post is published; it adds nothing to the post.
With `saveField` it saves what that field holds (the venue field's page, which it may have just created, or without one the place's OpenStreetMap or Google id; an entity's page) and offers that entity type's `lists`; without it, it saves the post itself and offers the post type's own `lists`.
A review can have both.
With a publish format of `kinds: []` a post type only saves (the creator's `save-place-v1` example: a venue and a `StrList` with `saveField: "venue"`).

## Lists on an entity page

The page of an event made with a post type (a wiki page, a calendar event's page) lists the posts that reference it.
These lists are view children of the `StrPost`, after its fields, filtered by the viewed event (`/host/event`): drawn when the post is viewed, and drawn as nothing in compose mode.

**The page** is a `StrPost` with the event's `address`, alone or placed in a dashboard (`props: { "address": { "$state": "/…" } }`, bindable; `postType` names its type, else the type the event names: its manifest's `a` tag, else its label).
It draws the post type's body in view mode, with the post's values in its own state (`/post/…`, from its newest version) and the event as `/host/event` (its address, id, and what posts linking it link: every version's address and its `i` values).
So its fields show with their view elements, and its lists list the posts linking it.
It is drawn in the post's card (its author and time, menu, source, linked posts, update comments and suggestions); `thread` adds its comments and reactions.
The same post type can show in several places of a manifest, each with its own state.
A wiki page (`<str-wiki-page>`) draws its type the same way, with the version its resolver picked; the article text, versions and disambiguation are the wiki's own.
A venue entity's photos, reviews with their numbers, and events, each with "Add":

```json
"post": { "type": "StrPost", "props": {}, "children": ["name", "…", "media", "media-add", "reviews", "reviews-numbers", "reviews-add", "events", "events-add"] },
"media": {
  "type": "StrGallery",
  "props": { "label": "Photos and videos", "self": { "$state": "/host/event/address" }, "links": { "$state": "/host/event/links" } },
  "children": []
},
"media-add": {
  "type": "StrButton",
  "props": { "label": "Add a photo or video", "variant": "outlined" },
  "on": { "press": { "action": "composeLinked", "params": { "manifest": "venue-media-v1", "links": [{ "from": "page", "to": "venue", "checked": true }] } } },
  "children": []
},
"reviews": {
  "type": "StrFeed",
  "props": { "label": "Reviews", "kinds": [1, 34259, 30078], "manifests": ["venue-review-v1"], "links": { "$state": "/host/event/links" } },
  "children": []
},
"reviews-numbers": {
  "type": "StrAggregate",
  "props": {
    "manifests": ["venue-review-v1"], "kinds": [1, 34259, 30078], "links": { "$state": "/host/event/links" },
    "aggregate": [{ "op": "count", "as": "reviewsCount" }, { "op": "mean", "field": "rating", "as": "reviewsMean" }],
    "hideEmpty": true
  },
  "children": []
},
"events": {
  "type": "StrAgenda",
  "props": { "label": "Upcoming events", "kinds": [31922, 31923], "links": { "$state": "/host/event/links" } },
  "children": []
}
```

`/host/event` is the viewed event: its `address`, `id` and `links`, everything posts linking it may link: its addresses (every version's author on a wiki page), its ids and its `i` values (`hostEventOf` of `@stufftr/posts`).
For a page that isn't published yet (a place without a wiki page), the app gives its `value` too (`linkValue` of `<str-post-form>`): "Add" fills the field in with it instead of linking.

**Which posts.** Each list takes, bindable:

| Prop         | Description                                                                                        |
| ------------ | -------------------------------------------------------------------------------------------------- |
| `label`      | The list's heading                                                                                 |
| `links`      | Posts linking one of these: addresses (`a`, and `A` of NIP-22 comments), ids (`e`, `E`) and `i` values (gigs naming an artist's profiles before the artist had a page), one filter per kind of link |
| `kinds`      | Only these kinds, e.g. `[1, 34259]` for [reviews](/guide/reviews.md), `[31922, 31923]` for calendar events. Without it, any kind but reactions, deletions and other wiki pages |
| `manifests`  | Only posts made with these post types (their ids: the `l` label or the manifest's `a` tag)         |
| `postType`   | A post type's address: posts carrying its label, shown with it                                     |
| `filters`    | [Filters](#filters): posts matching any of them |
| `place`      | Only posts around a place, or naming it: [a place](#a-place) |
| `limit`      | Shown at first; "Show more" shows more                                                             |
| `lockFilters`| Removable filters (#700): the reader may remove and change the filters that scope a list to a community (people, topics, calendars, what the posts are about, who goes there, post types, the place) and add such; `true`, or their names (`authors`, `topic`, `calendar`, `links`, `rsvp`, `postType`, `area`, …), keeps them. What stands beside `filters` (`postType`, `manifests`, `kinds`) is shown under "Details", and stays |

#### Filters

A list's `filters` are Nostr's own (NIP-01): a post shows when it matches **any** of them (or), and it matches one when **all** of its keys do (and).
Several values of a key mean any of them.
What stands beside `filters` (`kinds`, `postType`, `place`, …) holds for all of them.
This shows punk gigs by a scene's people, and everything on a calendar, all of them in Prague:

```json
{
  "type": "StrAgenda",
  "props": {
    "filters": [
      { "authors": { "$list": "30000:<pubkey>:scene" }, "#t": ["punk", "ska"] },
      { "addresses": { "$list": "31924:<pubkey>:<calendar>" } }
    ],
    "place": { "near": "u2fkb", "names": ["Prague", "Praha"] }
  },
  "children": []
}
```

| Key in a filter | Matches |
| --------------- | ------- |
| `authors`, `kinds`, `ids`, `since`, `until`, `search`, `#<letter>` | As in NIP-01 and NIP-50: `#t` topics, `#a` and `#e` links, `#P` whose post a comment is on (NIP-22), `#g` geohashes written exactly so, … |
| `addresses`     | Events by address (`31923:<pubkey>:<d-tag>`) |
| `links`, `postType`, `manifests`, `place` | As beside `filters`, for this filter only |
| `rsvp`          | In `StrAgenda`: the events somebody answered, `{ "authors": …, "status": ["accepted", "tentative"] }` (both are the default: going or maybe). `{ "rsvp": { "authors": { "$state": "/host/user/pubkey" } } }` is what the reader is going to |

**Values from a Nostr list** (#1031): `{ "$list": "<address>" }` in place of a value, or among several, stands for what is on that list: people (`30000:<pubkey>:<name>`, or `3:<pubkey>:` for whom somebody follows) in `authors`, events in `addresses`, venues and other things in `links`, topics in `#t`.
A list of lists gives what is on those lists; several addresses are taken together.
`{ "$list": { "$template": "3:${/host/user/pubkey}:" } }` is whom the reader follows.
When a list changes, the posts load again.

A list that is empty or can't be read finds nothing, never everything; so does a list or person bound to state that isn't set (signed out).
A topic that isn't set, or an empty choice of topics, is left out: every topic; a filter with nothing else in it then doesn't count beside others.

Relays know no "not" and no "both of these topics", so filters have neither.

Lists written before (contract version 0.1: `authors`, `tags`, `calendar`, `near`, `nearName`, `radius` on the list itself) are read as filters when the page loads ([component versions](#component-versions)).

#### A place

`{ "near": "u2fkb", "names": ["Prague", "Praha"] }`: posts at most `radius` km (default 25) from `near`, a geohash, by their own coordinates; and posts without coordinates that name the place as a topic or in their location, in any of its `names`.
Without `near` (a country) only the names count.
Relays are asked for every geohash cell the area touches (`#g`), and posts farther away are left out; one placed only by its city counts when the area touches its cell.
Relays can't search a location's words, so with `names` the newest others are loaded too (an agenda's for its days), and those that name the place are kept.
`venues` narrows it to places called so (`"venues": ["Cross Club"]`), only together with the place, as many share a name; a venue with a page or an OSM id is better a `links` filter.

**How they show.**
- `StrFeed`: posts as a short text and author, opening in full; `itemHide` (field ids) leaves those fields out of its posts, e.g. what the manifest shows already; `manifestRelays: false`: its posts don't read their post types from the relays those name (also set when the manifest turns its relays off).
  With `itemHeight` (px) each post is a **preview** in a box that high, and `itemWidth` puts boxes at least that wide beside each other (never wider than the screen), e.g. `"itemHeight": 340, "itemWidth": 280`.
  A box shows the post's fields in the order of its post type's `preview`, as text, as many as fit; what doesn't fit is left out whole, and only long text is shortened.
  Its first picture is at the top of a tall box and at the side of a wide one, with how many more there are ("+2"); a box lower than 48 px has none.
  A press opens the post in full, with its comments.
  Notes that answer a post which isn't in the feed are left out, unless it says `"replies": true` or asks for answers (`links`, `ids`, `#e`, `#a`); answers to its own posts are under them. `StrGallery` does the same.
- `StrGallery`: the photos and videos of the posts (`<str-media-gallery>`, `@stufftr/plugin-media`), wherever each kind keeps them: `imeta` tags (NIP-92; NIP-68 pictures, kind 20; NIP-71 videos, kinds 21 and 22), `image` / `thumb` tags, `r` tags of image or video files, links in the text, URLs in JSON content.
  The same file shows once (by its hash); `self` (an address or id) puts that post's own media first, e.g. a page's own photo.
- `StrAgenda`: calendar events from today (`@stufftr/calendar`); with `itemHeight` as previews under each day, their time before the title.
- `StrEventDuplicates`: in a calendar event's form, events already on Nostr that may be the same one (same page; same day and link, similar title or place), to open and answer there instead; the calendar event's post type places it.
- `StrCalendarSuggestions`: what others suggest for the calendar at `address` (`31924:…`) and isn't in it yet, "Suggested, not checked"; its owner adds or declines each there. Readers suggest an event from its "⋯" menu.
- `StrCalendarImport`: publishes events from a calendar file (`.ics`) the reader picks, as posts of `postType` (default: calendar events), each with `tags`: `{ "type": "StrCalendarImport", "props": { "postType": "gigs-gig-v1", "tags": { "t": ["prague"] } } }`. The page can't read the file's entries: it has no output. What it does: [its README](packages/calendar/README.md#str-calendar-import).
- `StrEntities` (`@stufftr/wiki`): wiki entities in their newest version, opening their page on demand: `kind` (default 30818), `dTagSuffix` (entities of one type, by the end of their d-tag, e.g. `-beer`), `role` (only entities whose [role row](#references-with-a-role), this field id, links the viewed page), e.g. a brewery's beers.
- `StrAggregate`: numbers about the posts, see [aggregations](#aggregations).

**"Add"** is a `StrButton` whose press runs `composeLinked` with `{ manifest, links }`: it opens that post type's composer (its id or `30078:` address), linking the viewed page and pages it links.
Its label says what it adds ("Add a review"); it shows on the page, not while the page is being created:

```json
{ "action": "composeLinked", "params": { "manifest": "event-media-v1", "links": [
  { "from": "page", "to": "event", "checked": true },
  { "from": "location", "checked": true },
  { "from": "performers" } ] } }
```

| Key       | Description |
| --------- | ----------- |
| `from`    | `"page"`: the viewed page (its address, else its id); or a field of the viewed page's post type, whose linked pages are offered (a gig's venue and performers) |
| `to`      | The new post's field the page fills (a field taking several gets a list); without it, the page is an extra `a` tag |
| `checked` | Ticked to start with (default `false`) |

`copy` fills fields of the new post with what the viewed one says, e.g. which version a review is about: `"copy": [{ "from": "page.id", "to": "reviewed" }, { "from": "version", "to": "version" }]`.
`page.id` is the id of the version viewed, its hash; any other `from` is a field of the viewed page's post type with a text or a number.
Nothing is copied from a private post.

Each page is offered once, the viewed page first.
A page with `to` fills its field when ticked, and the author changes it in the form; pages without `to` are checkboxes ("Also show on"), each ticked one an `a` tag on the new post, so it shows on that page's lists too.
`<str-render>` dispatches it as `str-compose-linked`, and `<str-compose-linked>` around the page opens the composer (`@stufftr/web/render`).
Once it published, the page's lists and numbers load again.

## Aggregations

`StrAggregate`'s `aggregate` is a list of numbers about the posts of its source, as data, so every client computes them the same way (`aggregate` of `@stufftr/manifest/aggregate`).
Each entry is an operation over a field of the posts, or a formula over the entries before it:

```json
"aggregate": [
  { "op": "count", "as": "reviews" },
  { "op": "mean", "field": "rating", "as": "rating" },
  { "op": "mean", "normalize": true, "as": "score",
    "fields": [{ "manifest": "venue-review-v1", "field": "rating" }, { "manifest": "beer-review-v1", "field": "score", "weight": 0.5 }] },
  { "op": "count", "groupBy": "style", "as": "byStyle" },
  { "formula": { "*": [{ "var": "rating" }, 20] }, "as": "percent" }
]
```

| Key         | Description                                                                                         |
| ----------- | --------------------------------------------------------------------------------------------------- |
| `op`        | `count`, `sum`, `mean`, `median`, `min`, `max`, `distinct`                                          |
| `field`     | A field id of the source's post type (not for a plain `count`: then it counts the posts)            |
| `fields`    | Fields of several post types, each with an optional `weight`                                        |
| `normalize` | `true`: each value scaled to 0–1 by its field's schema `minimum` and `maximum`, so values on different scales (stars 1–5, a score 1–10) compare |
| `groupBy`   | One result per value of this field (a list value counts in each of its groups)                      |
| `formula`   | JSON Logic ([rules](#rules)' operators) over the earlier results by `as` and `constants`, instead of `op` |
| `as`        | The result's name: views, formulas and the state use it                                             |

`StrAggregate` queries relays itself (through the local cache), at most `maxEvents` (default 500, at most 5000; a count then shows as "500+"), and waits for a bound filter to stop changing before it loads again.
It shows `count` as "12 in total", others with their field's label and maximum ("Rating 4.3 / 5"); `hideEmpty` hides it when there's nothing to count.
`"result": { "$bindState": "/stats" }` writes its numbers to state, so any element can use them (`"visible": { "$state": "/stats/reviews", "gt": 0 }`).
Without `authors` it counts anyone's posts (the community's authors or the reader's web of trust by default comes with #571).
Numbers are computed when shown, never stored.

## Alt text

Events of kinds other clients may not know (NIP-78 data, wiki pages, calendar events) carry an `alt` tag (NIP-31): a short summary those clients show instead of nothing or raw JSON.
The template of a kind comes from the selected publish format when it publishes that kind (else the first format that does), else `StrPost`'s `alt`, in the [template syntax](#the-post-strpost):

```json
"props": {
  "alt": { "pattern": "Review of ${venue}", "mode": "text" },
  "publishFormats": [{ "id": "app-data", "label": "App data", "kinds": [30078], "alt": { "pattern": "Review of ${venue}: ${rating}", "mode": "text" } }]
}
```

Where an event's `alt` comes from, first match wins:

1. **By hand:** a field mapped to the tag, e.g. a "Summary for other apps" field (`mapTo: [{ kind: 30818, target: "tag", tagName: "alt" }]`).
   An empty field falls back to 2 or 3.
2. **The post type's template:** the publish format's `alt`, else `StrPost`'s `alt` (above).
3. **Generated** (below).

Kind 1 gets none: its content is the text.
Wiki pages built from a post type (`manifestToWikiEvent`) get one the same way as the coordinator's events.
Outside posts, a published manifest's `alt` is `Post type (stufftr): <name>. <description>` (`Page (stufftr): …` for a page; `envelopeToEvent`), and a site's (NIP-5A) `Website: <title>`.
Encrypted events of private spaces and chats get none, so they show nothing of what they hold.

Without a template, the `alt` is generated: the manifest's `metadata.name`, then the title (from `StrPost`'s `titleTemplate`, else the first text field), then the other fields in `children` order as `label: value`, whether shown or not, e.g. `Venue review: Great pub; Rating: 4/5; Place: U Fleků; Date: 2026-12-13`.
Each value is cut at 140 characters and the line ends at a whole field before 280.
Values are written for any language: numbers with a schema `maximum` as `4/5`, enum options by label, dates as ISO dates, references and places by name; media and bare geohashes are left out.
A post type that wants another alt (another title, or without a link filled by "Add") writes its own template, usually in `text` mode, e.g. the article's `"Article: ${title}; Summary: ${summary}; Text: ${body}; Topics: ${tags}; Published: ${published}"`.

### Dates

A `date` field's value is `{ start, end?, tzid? }`: wall-clock dates (`YYYY-MM-DD`) or times (`YYYY-MM-DDTHH:mm`) and an IANA time zone (default: the viewer's).
How it is stored depends on the kind it is written to:

| Kind            | `start` / `end`                                    | Also written                                  |
| --------------- | -------------------------------------------------- | --------------------------------------------- |
| 31922 (all-day) | `YYYY-MM-DD`; `end` is the day after the last day  | one `D` tag per day                           |
| 31923 (timed)   | unix seconds                                       | `start_tzid`, `end_tzid`, one `D` tag per day |
| any other       | its `mapTo` tag at `precision`, no `end`           | nothing                                       |

With `defaultNow`, an empty value becomes the time of publishing (today with `precision: 'day'`), e.g. NIP-23's `published_at`: the first publishing, kept by edits.

`D` tags are unix day numbers (`floor(unix / 86400)`), at most 366 per event.
NIP-52 defines them for timed events; on all-day events they are an extra tag, so relays can return those by day too.

`@stufftr/calendar` exports a ready calendar event post type, `CALENDAR_EVENT_ENVELOPE` (title, date, location, description, summary, image, tags; its post `CALENDAR_EVENT_MANIFEST`).
A calendar event maps the date to `start` on both kinds and offers them as two publish formats, so the format picker chooses all-day or timed and the input follows.
With the date's `formatPicker` it is shown at the date, not next to Publish (unless a page hides or fixes that field):

```json
"post": {
  "type": "StrPost",
  "props": {
    "publishFormats": [
      { "id": "all-day", "label": "All-day", "kinds": [31922], "default": true, "userSelectable": true },
      { "id": "timed", "label": "Timed", "kinds": [31923], "userSelectable": true }
    ]
  },
  "children": ["when"]
},
"when": {
  "type": "StrDate",
  "props": {
    "label": "When", "type": "date", "required": true, "formatPicker": true,
    "mapTo": [{ "kind": 31922, "target": "tag", "tagName": "start" }, { "kind": 31923, "target": "tag", "tagName": "start" }]
  },
  "children": []
}
```

## Wiki entity manifests

Wiki entities (NIP-54, kind 30818) are pages many people edit, such as a beer, a brewery or a venue.
Their post types map fields to `tag`, `table` (infobox rows) and `content` (the article), set `StrPost`'s `titleTemplate` and `dTagTemplate`, and add `wikiConfig` to it (type `WikiManifest`).
See [packages/wiki](./packages/wiki/README.md) for the components and API.

```json
"titleTemplate": { "pattern": "${name} (Beer)", "mode": "raw" },
"dTagTemplate": { "pattern": "${name}-(beer)", "mode": "raw" },
"wikiConfig": {
  "links": [{ "id": "untappd", "label": "Untappd", "url": { "pattern": "https://untappd.com/b/${i:untappd}", "mode": "raw" } }],
  "lead": ["styles", "links"]
}
```

`titleTemplate` makes "Bitcoin (Beer)", `dTagTemplate` `bitcoin-beer`, and `lead` writes "Styles: #ipa" before the infobox.
Publishing builds the page like any post (`publishPost`: the templates' `title` and `d`, the hooks' tags), then the wiki's kind publisher writes its content: the lead, the infobox of its `table` fields, its groups and its article, in Djot (`@stufftr/plugins/kindPublishers`, [PLUGINS.md](./PLUGINS.md#kind-publishers)).
An entity's page lists what its post type's [lists](#lists-on-an-entity-page) say, e.g. a brewery's beers (`StrEntities` with `dTagSuffix: "-beer"` in the role `breweries`) or a beer's reviews.
An extending manifest can add fields and lists, and create pages: they stay pages of the same type as long as it keeps the parent's title and d-tag templates, and a viewer using the parent shows the added fields among "all data".
An app can also define an extension in its code, unpublished, just to view pages its way.

**The page's parts** are components a wiki post type places in its spec (`@stufftr/wiki/components`):
- `StrWikiArticle`: the field mapped to the page's `content`, drawn as its article (formatted, without a label; the lead already stripped), where the spec places it, normally after the infobox fields and before the lists.
  Nothing else draws the text, so it never shows twice.
- `StrWikiHeader`: the title, how many people wrote the versions, plugins' controls and the "⋯" menu.
- `StrWikiInfobox`: a box beside the article (above it on a phone) around the fields placed in it, each a row: its label beside its value.
  While composing it draws only the fields.
- `StrWikiLinks`: links to the entity's external pages and who its data comes from.
- `StrWikiVersions`: every author's version, and everything the shown one contains, collapsed.
  While editing, each version has "Edit from this version", which edits that one instead of the shown one.
- `StrWikiSlug`: while composing a new page, whether its d-tag is free; when it's taken, it asks for a distinguishing detail (with suggestions from the fields), and the post publishes under the qualified d-tag.
  For now it only warns: a page whose slug is taken can still be published (Q23 on #698).

The header, links and versions read the page at `{ "$state": "/host/event/address" }` (prop `address`).
A page is every author's version of its d-tag, the one the wiki's resolver picks shown (the wiki's kind reader, `@stufftr/plugins/kindReaders`).
A page made without a post type is drawn with the standard wiki type: header, article, links, versions.

### Title and d-tag templates

Entity slugs share one namespace with every wiki article, so a beer called "Bitcoin" would collide with the article about Bitcoin.
[Templates](#the-post-strpost) (`"mode": "raw"`) scope them:

- `${fieldId}` is replaced by the field's value.
  For a reference field (a picked entity) it's the entity's name.
  Static text is kept, and the d-tag is normalized.
- Without `dTagTemplate`, the d-tag is derived from the title.
- The fixed text around the first placeholder is the entity type: pickers search only d-tags with it (e.g. ending in `-beer`).
- When a new entity's slug is taken, `StrWikiSlug` asks for a distinguishing detail.
  The detail goes into the name part of both the title and the d-tag, e.g. "Bitcoin (Moonshine Beer)", `bitcoin-moonshine-beer`.
  Slugs are never changed automatically.

### Derived links

`wikiConfig.links` adds links to external pages worked out from the entity's data when it's shown.
They aren't stored on the event, so a site changing its URLs needs only a manifest update.

| Key     | Description                                                                                                                           |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `id`    | Required, unique: a manifest extending this one replaces the link with the same `id`, e.g. to translate its label                     |
| `label` | Link text, e.g. the site's name                                                                                                       |
| `url`   | A [template](#the-post-strpost), usually `"raw"`; its pattern: `${i:<namespace>}`: the entity's `i` tag value without the prefix (`${i:osm}` → `node:123`); `${fieldId}`: a field's value; `${fieldId.key}`: a key of the option selected in an enum field (`${style.code}`). Values are URL-encoded |
| `when`  | Optional: `{ field, equals }`, shown only when that field's value matches (case-insensitive)                                          |

A link is left out when a placeholder has no value, and when the filled-in URL doesn't start with `http://` or `https://`, so a value can't turn a link into `javascript:`.
The wiki view shows these next to the links from `i` tags (OpenStreetMap, Google Maps) and `r` URL tags.

### Lead

Fields kept in tags only (genres as `t` tags, links as `r` tags) aren't in the page's text, so a client that shows only the text, e.g. a Nostr app showing wiki pages in its feed, would show just the infobox.
`wikiConfig.lead` lists such fields: the page starts with a paragraph per field, `Label: value` (the component's text for the value, e.g. `Genres: #punk #hardcore`), before the infobox.
The lead is written from the values each time the page is published, and reading the page builds it again from the tags and strips it, so it never becomes a field's text.
Leading paragraphs that start with a lead field's label (`Listen: …`) are stripped too, also when their values read otherwise (a component not loaded, another client, tags changed since): they're written again on the next publish.
The first table with a row for one of the post type's infobox fields is the infobox, also after text.
Fields mapped to the infobox, the content, the `title` or `d` tag, and references are left out (the infobox shows them).

### References with a role

An entity can point to other entities in roles, e.g. a beer's breweries and the brewery it was brewed at.
Give each role its own `ref[]` field (`StrEntity`, usually several) mapped to an `a` tag and to the infobox:

```json
"brewed_at": {
  "type": "StrEntity",
  "props": {
    "label": "Brewed at",
    "type": "ref[]",
    "mapTo": [{ "kind": 30818, "target": "tag", "tagName": "a" }, { "kind": 30818, "target": "table" }],
    "entityManifest": "brewery-entity-v1"
  },
  "children": []
}
```

- Every referenced entity is a plain `a` tag (`30818:<pubkey>:<d-tag>`), so `#a` queries find all entities that reference it, in any role.
- The infobox row lists the entities as NIP-54 wikilinks, `[Pivovar Z][pivovar-z-brewery]`, which any wiki client shows as links.
  Reading takes each role's entities from its row and their versions' pubkeys from the `a` tags.
- A `ref` field mapped only to an `a` tag gets the `a` tags no row claims.
  An entity written before its post type had roles (plain `a` tags, no rows) reads into the first role field.
- One entity can have several roles (a collaboration brewed at one of its breweries); its `a` tag is written once.
- Other fields that write an `a` tag (e.g. a venue field linking its venue page) skip the `a` tags role rows claim, so a brewery's own location and its taprooms don't mix.
- A picker on venue pages (an entity type with `sources.osm` fields) creates missing ones from OpenStreetMap: "+ Create" searches OSM and runs the [venue hub](#venue-hub).
- Venues in a role can also be a `StrVenue` field of several venues with `linkOnly` and `wikiEntity` mapped to an `a` tag and the infobox (the brewery's `taprooms`): the author searches OSM for each venue, the venue hub creates or links their pages when publishing, and the row lists them.
  The wiki's kind publisher builds the page after the hooks, so the row names the linked pages.

### References with a role in posts

Posts reference entities in roles too, e.g. a beer review's beer, where it was tasted and where it was bought.
A `ref` field mapped to an `a` tag and to the content:

```json
"tasting_at": {
  "type": "StrEntity",
  "props": {
    "label": "Tasted at",
    "type": "ref[]",
    "schema": { "maxItems": 1 },
    "mapTo": [
      { "kind": 1, "target": "tag", "tagName": "a" },
      { "kind": 1, "target": "content" },
      { "kind": 30078, "target": "tag", "tagName": "a" },
      { "kind": 30078, "target": "content", "path": "tasting_at" }
    ],
    "entityManifest": "venue-entity-v1"
  },
  "children": []
}
```

- Kind 1 (plain text): after the text, a NIP-27 mention line per entity, `Tasted at: nostr:naddr1…`, which other clients show as a link.
  Reading matches the line's label to the field (or, if the label changed, the next role field in order); the view shows the text without these lines and a row per role that opens the entity's page.
  An entity without a page (e.g. a performer nobody created a page for) gets a text line instead, its name and its links and ids, `Performers: Not Proven (https://notproven.bandcamp.com)`, also when the text names it; reading gives it back as an entity without a page, and the view lists it with its links, or as the page of its type with one of its ids or links when a page was created for it later.
  Which tag each of them gets is the entity type's choice: a post writes what is filled in for the entity as the `mapTo` of that type's fields would on its page, a website field mapped to `r` as `r`, an id field mapped to `i` as `i`. A post and a page find each other by the values both have.
  A field its lines show isn't shown again from its tags (where the post's other `a` tags, e.g. its venue's page, would read as its entities).
- NIP-78 (JSON): the entity's address under the field's key, `{"tasting_at": "30818:…"}`.
- Every entity is also an `a` tag.
  On plain-text kinds a role's tag names the role in its fourth slot, `["a", "30818:…", "", "stufftr:tasting_at"]` (the `stufftr:` prefix keeps it apart from NIP-10 markers), and an entity in two roles gets a tag per role.
  Reading still goes by the lines' labels; reading by the marker, so the labels can be translated, comes with [#24](https://github.com/stufftr-org/kit/issues/24).
  A reference field without a content mapping (the reviewed beer) gets the `a` tags no role claims, and writes plain ones.
  What it has without a page is named by a line all the same, `Beer: Budvar (untappd:beer:5)`, and in NIP-78 by its name and ids under the field's id ([ADR-0032](adr/0032-things-without-a-page.md)).
- A field's mappings on the kind being published all apply (here the `a` tag and the content).
- Venues in a role use a `StrVenue` field with `linkOnly: true` and `wikiEntity` instead of a picker: the author searches OpenStreetMap, the [venue hub](#venue-hub) links the venue's page when publishing, or creates it when the author wants one, and the post gets the page's `a` tag and the venue's ids as NIP-73 `i` tags: `["i", "osm:node:1", "https://www.openstreetmap.org/node/1"]` ([ADR-0032](adr/0032-things-without-a-page.md)).
  So the post is found by each of its places; it gets no `g` or `location` tags.
  The venue's line has the links of its ids, so several venues (tasted at, purchased at) don't mix: `Tasted at: nostr:naddr1… (https://www.openstreetmap.org/node/1)`, or without a page `Tasted at: U Fleků, … (https://www.openstreetmap.org/node/1)`.
  On a wiki page the ids aren't written, as a page's `i` tags say what the page itself is about; there the venue's page is always created or linked.
  The composer builds the post again after the hooks ran, with the linked page in its role (`runPublishHooks`).

### Descriptions that instruct the AI

"Fill with AI" ([`@stufftr/ai`](./packages/ai/README.md)) gives the AI the form as a JSON Schema: each field's label, `description` and options.
So a field's `description` is the help text and the AI's instruction in one; there is no other key for it. Write what a person would need to know too:

- What to write and how long: "One or two neutral sentences: what kind of place it is, where, and what it is known for. No marketing text."
- The form of the value, with an example: "The years they have been playing, e.g. 1981–1997, 2001–2019".
- The AI uses only what the pasted text says. Where it may add what it knows, say so: "For a well-known brewery the AI may name what it knows for certain."
- What the user typed into the form is sent as facts and never changed; only empty fields are filled. When there is only that, no text or image, the AI may use what it knows for certain in every field.
- Fields it must never fill are left out in the action's input: places and links to other pages (their pickers find those), ids, and what comes from OpenStreetMap:

```json
"actions": [{ "id": "ai-fill", "action": "ai-fill", "place": "composer-menu", "input": { "exclude": ["location", "external_ids"] } }]
```

A page's short text goes to its `summary` tag: pickers and lists show it.

### Referencing entity manifests

`entityManifest` (`StrEntity`) and `wikiEntity` (`StrVenue`) take an entity type reference:

- **A published manifest's address** (`30078:<pubkey>:stufftr:<id>`), fetched from relays.
  Works in any app without setup.
- **An inline manifest.**
- **An id registered with `registerManifest(post)`**: app-local, e.g. for examples.

Without a post type, `<str-wiki-page>` uses `STANDARD_WIKI_MANIFEST` (the post of `STANDARD_WIKI_ENVELOPE`), which shows the article text.

### Google Maps links

Authors can paste a Google Maps link into a venue field's search.
The link is read from its text alone (no request to Google, whose terms don't allow taking data from its pages): its name, its point and its CID.
The same place is then looked for on OpenStreetMap around that point: among the named places there (Overpass), by its name compared without case, accents, spaces or punctuation, also when one name contains the other ("Speakerbox" is OSM's "Speaker Box"); else with Nominatim's search by that name around the point.
When OSM doesn't have it, the author clicks the place on the map (it zooms to the link's point, without setting it), and the venue gets the author's point, OSM's address there and the link's name; its venue page is created from that.

The CID is kept as `["i", "gcid:<cid>"]` ([our namespace](./NOSTR_CONVENTIONS.md#external-ids-i-tags), not NIP-73); the Google Maps link (`https://maps.google.com/?cid=…`) is worked out from it when shown.
Venue pages are also found by it, so a page created without OSM is filled from OSM once a post picks the OSM place with the same link.
Short share links (`maps.app.goo.gl`) only Google can open: with the app's Places key (`configureVenuePlugin({ getGooglePlacesKey })`) the place is searched by the share text's name and address, else the author pastes the full link.
An AI draft's venue (`{ name, address }`) whose name isn't found is looked for the same way around its address's spot.

With an app's Google Maps Embed API key (`configureVenuePlugin({ googleMapsEmbedKey })`, free and unlimited; not a manifest key, since manifests are public), venues with a Google link show Google's place card in the venue view: name, address, rating and review count, rendered by Google in an iframe that loads when opened.
Nothing from it is read or stored.

### Location levels

A `StrVenue` field with `levels` can stand for a country, a city or an exact place, e.g. a brewery's location: its brewery site, or only its city or country when it has no place of its own.
Search offers results of those levels (Nominatim's `addresstype`), and each gets:

| Level   | Tags                                                                                     |
| ------- | ---------------------------------------------------------------------------------------- |
| place   | `i` `osm:node:…`, `g` geohash and its prefixes, and the venue hub (below)                |
| city    | `i` `osm:relation:…`, `g` geohash of 4 characters and its prefixes                       |
| country | `i` `osm:relation:…`, no `g`                                                             |
| all     | `i` `iso3166:CZ` (NIP-73), `i` `wikidata:Q…` when OSM has one, `location` (the name)    |

So "everything in Czechia" is one `#i: ["iso3166:CZ"]` query, whatever level was picked.
A page is linked by its address, its `i` ids and its web links: a web link is asked for as an `r` and as an `i` tag, whichever the type's manifest uses.
A page's lists (`/host/event/links`) don't link a place or a city by its country: a gig's gallery shows what links the gig or its place, not everything in its country; only an event about a country is linked by `iso3166:` (`hostLinks` of `@stufftr/posts`): it has no `g`, and no title other than the country's name, so a musician's page doesn't list everything in their country.
Cities and countries get no wiki pages: their identity is ISO 3166, OSM and Wikidata, and disputed areas follow OpenStreetMap.

### Venue hub

A `StrVenue` field with `wikiEntity` also creates the venue's wiki page from OpenStreetMap when a review (or a wiki page, e.g. a brewery's location) is published, or updates it when OSM has a newer version of the place; only for an exact place, not a city or country.
When a post is shown, its venue's page has a row that opens it ("Venue wiki page"), looked up once the venue is on screen; a venue without a page has none.
In a private post the row is always there and the page is looked up only when the reader opens it, so relays don't learn the place.
The review or page links to it with an `a` tag.
The post type declares it as a `create-venue-page` [action](#actions) naming the field.
The author sees what will happen, an editable slug and an opt-out checkbox next to the publish button: a page is one more event to sign, and without it the post keeps the venue's own tags, so a page made later still finds it.
The action's `required: true` removes the opt-out; `linkOnly` fields of wiki pages always require it, as a page can only link the venue's page.
The checkbox starts ticked; `default: false` starts it unticked, and an app overrides both with `configureVenuePlugin({ createPages })`, e.g. `false` for automatic imports.
Unticked, no page is created or updated, but an existing page of the venue is still linked.
Who suggests changes to somebody's post gets the same checkbox: ticked, they publish the page and their suggestion links it.
`calendar-event-v1` declares the action, unticked: a post type extending it only gives its `location` a `wikiEntity`.
A place OpenStreetMap doesn't have (placed by its address or the author's pin) gets a page too, with NIP-73's `i geo:<geohash>` as its id.
This runs when `StrPost` publishes (`publishPost` of `@stufftr/posts`); an app that publishes itself (`StrPost`'s `publisher`) calls `runBeforePublish` (see [`StrPost`](./packages/web/README.md#str-post)).

The venue type's fields declare their OSM source with `sources: { "osm": … }`:

- an OSM tag key, e.g. `opening_hours`;
- alternatives separated by `|`, first present wins: `amenity|shop|craft`;
- `@name`, `@street`, `@city` from the picked place's address.

Updates replace only these fields; fields without a source (e.g. the article) belong to the community and are kept.
The entity carries every external ID as an `i` tag (`osm:node:123`), a geohash with its prefixes (`g`), and `["source", "OpenStreetMap", <copyright URL>, "node/123/v42"]` for attribution and the imported version.

The venue's page is found by its external IDs.
When none of them finds it (the venue was picked from another source, e.g. Google while the page came from OSM, or from a duplicate OSM entry), a venue page nearby (within 300 m) with the same name is used, compared without case, accents, spaces and the title's "(qualifier)": the post links it as it is, without syncing another element's OSM data.

Bitcoin payments are OSM tags too, the data [BTC Map](https://btcmap.org) shows: `currency:XBT`, `payment:lightning`, `payment:onchain`, `payment:lightning_contactless`, `check_date:currency:XBT`.
A venue type can map them to infobox rows and link to BTC Map with `{ "id": "btc-map", "label": "BTC Map", "url": { "pattern": "https://btcmap.org/merchant/${i:osm}", "mode": "raw" }, "when": { "field": "bitcoin", "equals": "yes" } }`.
The manifest creator's `venue-entity-v1` example does both.

## Dashboards

The body of a manifest is a json-render spec; without a `StrPost` at its root it puts any components together (#696), for example lists with their filters.
It replaces #684's dashboards (`root`, `state`, `$bind`, `output`), which were never published.
`<str-dashboard>` (`@stufftr/web/render`) draws one given inline (`.manifest`) or by its address (`src`), with its own state.
A component's `relays` in a spec (`StrPost`, `StrDashboard`, `StrAggregate`, a feed) are where it reads, never where the user's posts publish, and only public `wss://` relays are used: not `ws://`, this device or its network (#705), since a manifest from relays isn't trusted; each one left out is an issue (`relay-not-used`, presentation). They must be written out (`relays` computed from state aren't used), and the reader's own state never goes to them: a component whose props, its outputs aside, read it (what is typed or shown in a post, `/post`; who reads, `/host/user`; the group, `/host/space`; a post in a private space shown, `/host/event`; a kept value shared with a group, `community`; or a source that can't be told) reads from the reader's relays instead, without those its links (`naddr1…`) name. Props computed from the spec's own state (filters picked from its options, also when the manifest keeps them on the device or privately, `$item` over its lists, a public post's `/host/event`) still go to its relays.
The same goes for relays in a field's settings (`relays`, or a setting ending in `Relays`, such as `StrProfile`'s `searchRelays`): filtered alike, also for the field's actions while publishing (`StrList` saves to its `relays` besides the user's), and none left means the field's own.
A manifest turns the relays it names off with `manifestRelays: false` on its root `StrPost` or `StrDashboard` (then the posts and other manifests inside it don't use theirs either; the element's `manifest-relays` attribute and the app's `/host/manifestRelays` win over it): its elements read from the app's or the reader's relays.
The reader decides for their device in "On this device" (`<str-post-local>`): Ask (the default), where the manifest reads from the usual relays and lists the relays it names as a tick list with one Remember button (ticked: read from), remembered per relay; or Allow all.
Relays the site showing the manifest lists itself (`relays` on its `<str-dashboard>`, `<str-post>` or feed) aren't asked about, by relay: a post type in the manifest naming another one still asks.

```json
{
  "$schema": "stufftr:manifest@0.1.0",
  "id": "punk-scene",
  "version": "1.0.0",
  "metadata": { "name": "Punk scene" },
  "components": { "StrAgenda": "0.2" },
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
            "props": { "postType": "30078:<pubkey>:stufftr:gig", "filters": [{ "authors": { "$list": "30000:<pubkey>:venues" }, "#t": { "$state": "/genre" } }] },
            "children": []
          }
        }
      }
    }
  ]
}
```

- **State.** The spec's `state` is what the manifest starts with; a filter writes to it with `$bindState`, and lists read it with `$state`.
  Each `StrDashboard` and `StrPost` inside a manifest has a state of its own.
- **The host's context** is read-only at `/host`, as in a [post](#the-post-strpost).
  There are no values per screen size: give two elements a `visible` each, e.g. `{ "$state": "/host/screen/width", "gte": 700 }`.
  `visible` is presentation only: anyone can read a published manifest.
- **Lists** (`StrFeed`, `StrGallery`, `StrAgenda`, `StrEntities`, `StrAggregate`) take the props of [lists on an entity page](#lists-on-an-entity-page), each bindable; in a manifest they're filtered by its own state instead of `/host/event`.
  They show posts and have no part in composing one: in compose mode they are drawn as nothing.
- **Removable filters** (#700): the change stays in the list, not in the state.
  The host app's lock (`/host/lockFilters`) wins over the manifest's `lockFilters`.
- **Cards side by side** are a `StrGrid`: its children in responsive columns, each drawn as a card (format 2's `view.layout: "cards"`), e.g. a support page's ways to pay and links under its intro.
- **Something the reader should know** is a `StrNotice` (`text`, `label`, `kind`), with `hideable` one they can hide: bind `hidden` to the state and keep it with [`persist`](#keeping-state-persist) (`"/hidden": "device"`).
- **Optional fields behind a header** are a `StrDisclosure` (`label`, `open`) around them: while composing, its header opens and closes them, and with `openWith` (`{ "$state": "/post/source" }`) it opens once that field is filled, e.g. from a file; in view mode they show as they are.
  With `foldIn: "view"` it folds where a post is read instead, and not in a form, e.g. around the lists on an entity page.
  Bind `open` and show the list only then, so it asks relays once the reader opens it: `"props": { "label": "Reviews", "foldIn": "view", "open": { "$bindState": "/open/reviews" } }`, and on the list `"visible": { "$state": "/open/reviews" }`.
  A field attached to a text (`attachTo`) is the text's toolbar, inside one too; a child manifest gives it its own input with `attachTo: null`.
- **Sections** (#696, Q35) are `StrSection`s (`label`, `icon`, `disabled`), the parts of a manifest: a section's element id is its anchor (`…#month` opens it and scrolls to it), and sections nest.
  The manifest places the navigation as components, where it wants: `StrTabs` shows its `StrSection` children as tabs, one at a time; `StrMenu` shows them as a menu beside them, one at a time, the sections inside each as sub-entries.
  Sections with no navigation around them form a long page, each with its label as a heading.
  A section can have `visible` (hidden, it has no tab or menu entry) and be changed by `extends`; `selected` is the shown section's element id, bindable (`$bindState`).
  The host picks what to show: `<str-dashboard>`'s `section` (one or a list), its `str-sections` event for an app's own navigation, and anchors (on unless `anchors="false"`).
- **A theme editor** is a `StrThemeEditor` (`<str-theme-editor>` of `@stufftr/ui`), e.g. on a settings page: `theme` (a [theme](packages/ui/README.md#themes): `design`, `scheme`, `seeds`, `darkSeeds`, `font`, `fontSize`, `roundness`, `elevation`, `size`, `spacing`, `parts`), `presets` (`{ label, theme }`, or `{ "src": "36767:<pubkey>:<d>" }` for [a published one](packages/ui/README.md#themes-on-nostr)), `fonts`, `mode` (`full`, the default: everything; `compact`: a switch of auto, light, dark and the presets, with Customize opening the full editor), `apply` (`preview` or `true`: the theme on the page while the editor is, as a live preview; `page`: it stays when the editor leaves) and `hideCode` (no JSON and CSS to copy).
  Its output `theme` changes on `str-theme-change`: bind it to the manifest's state (`$bindState`), and keep it with [`persist`](#keeping-state-persist) (e.g. `"/theme": "private"`); the element's own `keep` is the app's, set on the element.
- **`StrDashboard`** places another manifest by its address (`src`).
- **`StrPost`** shows one post by its `address` ([the page](#lists-on-an-entity-page)); without one it is a form (#799), of the post type `postType` names or of its own children, written inline ([a post type in a dashboard](#which-manifest-an-event-was-made-with)).
  Once it published, the manifest's lists load again.
  Behind a button it goes into a `StrDialogButton` (`label`, `heading`, `variant`), which opens its children in a dialog: `"add": { "type": "StrDialogButton", "props": { "label": "Add a gig" }, "children": ["form"] }`.
  Closing the dialog keeps what was typed; publishing closes it, says so beside the button and empties the form.
  Posts of an inline form have the manifest label `<manifest id>#<element id>`: a list in the same manifest finds them with `"manifests": ["<manifest id>#<element id>"]`.
  Signed out, the form shows too, and publishing asks to sign in; `"visible": { "$state": "/host/signedIn" }` hides it until then.
  On an entity page (`/host/event`) a `StrPost` without an `address` isn't a form: lists there have their "Add" button.

### Private values

Some props take what is the reader's own: which chat is open (`StrAppNav`'s `chat`, `StrChat`'s `conversation`), which manifest and section, what they pinned.
Their contract names the data they take (`stores`) and who may read it.
The state path such a prop is bound to is private from then on:

- Only such props get the value. Everything else in the manifest (other props, `visible`, `$template`, `$cond`, `$computed`, `repeat`, actions and what they copy, checks, what a post publishes) gets `true` when something is there, else the empty value.
- So `"visible": { "$state": "/chat" }` works, and a feed with `{ "$state": "/chat" }` as its tag never sees which chat it is.
- Several components may share a path: a menu writes `/chat`, a chat beside it shows it. For two chats use two paths (`/left`, `/right`); both are private.
- Kept with `persist`, it is stored apart and read back only while a component takes it as private: a later version of the manifest without the menu finds nothing. `community` keeps it for the reader only (`private`).
- It isn't sent to relays the manifest names.

`checkManifest` warns (`private-state`) where a manifest reads such a path elsewhere, or gives it to a component its owner doesn't name as a reader, and names the component that makes it private.
This protects from a manifest, not from a site's own code, which can read all it draws.

### Keeping state (`persist`)

A reader's state (a filter, a selection, a theme) lasts while the manifest is open, unless the envelope's `persist` says where it's kept between visits (#713), by JSON Pointer into the body's state:

```json
"persist": { "/theme": "private", "/genre": "device" }
```

| Target | Where | Who can read it |
| ------ | ----- | --------------- |
| `device` | This device's storage (`stufftr:kept:<key>`) | Only this device |
| `private` | The user's private space (`@stufftr/local`'s sync): on this device while sync isn't active, synced between their devices while it is, unless they keep what manifests keep on this device | Only the user, on their devices |
| `community` | The group space the manifest runs in: the one the host names (`/host/space`, its `id` and `name`), or the app's own (`community:<space id>` in its `persist`). One row per manifest and pointer, synced between the members (`@stufftr/local`'s group spaces, e.g. a Marmot group's through `@stufftr/chat`'s `groupSpace`). Where the manifest runs without one, or that space isn't open here, it falls back to the user's private space while sync runs, else this device; the loader warns that it may (`persist-fallback`) | The group's members; else as where it falls back |

- `nostr` is not a target (Q30 on #713): the settings all the user's apps share on Nostr (evolustr's settings event) are for harmless preferences, written only by components with their own button ("Use for all apps" of the theme editor), never with a manifest's values.
  An entry naming it is left out with a `persist-nostr` issue, and the state isn't kept.
- A target nothing keeps in where the manifest runs falls back in one step (`availableKeepTarget` of `@stufftr/local`): `community` to `private` when the app syncs (`startEvolustrSync`), then to this device; any other to this device.
  The user is asked about where it really goes.
- **Shared state isn't a collaborative editor.**
  A `community` value is one value per manifest and pointer: the newest write wins, as Evolu merges rows, so when two members change it at once, one change is lost.
  Keep there what a group shares as a setting (a filter, a selection, a theme), not text several people edit together.
- **Leaving a group:** someone removed from it (e.g. from a Marmot group) doesn't get the group's next key, so they stop seeing new values; the values they already had stay with them.
- The first `community` write asks the user, naming the group ("Members of <group> will see this"), with "Only on this device" as the alternative.

- It is in the envelope, not the spec: the spec is json-render's, and a key of ours there could clash with a later one of theirs; pointers also fit other body formats.
- A pointer must be a JSON Pointer to a value in the body's state, not into `/host` (read-only, the host's) nor a post's field values (`/post…`: a post keeps them by publishing, its drafts in the outbox).
  An entry that breaks this, or names another target, is left out with a `presentation` issue (`persist-pointer`, `persist-host`, `persist-post`, `persist-nostr`, `persist-target`), and that state isn't kept.
- `extends` changes it per pointer, like the rest of the envelope; `null` takes a parent's entry out.
- **Who decides, last wins:** the manifest proposes, the app may override per pointer (`<str-dashboard>`'s `persist`, any target it registered but `nostr`, `null` keeping one only while it is open), and the user has the final say for their own data.
  At the first change that would leave this device, they are asked once for the manifest: every value it keeps outside the device, where each goes and who can read it, with a switch each to keep it on this device instead (`device` is never asked; a value or place added later asks only about that one); their choices are kept on the device, and `<str-kept-settings>` (`@stufftr/local/web/keep`) lists them to change.
  Closing the question (Close, Escape) keeps the value on this device for that manifest, and it is asked again on a later visit.
- Each value is kept under `<manifest>#<pointer>`: the manifest's address (`30078:<pubkey>:stufftr:<id>`) when it was loaded by address, else the manifest's `id`.
  It is read back when the manifest starts (unless the reader changed it first) and written half a second after it last changed.

A manifest is published as kind 30078 with the `d` tag `stufftr:<id>` and the label `dashboard` (see [which manifest](#which-manifest-an-event-was-made-with)).
It is loaded like any manifest (`loadForRender`, `loadManifestAt`): its `extends` are merged; its spec is checked against the registered components' contracts where it is written (`checkManifest`).

## Changes from format 2

Format 2 manifests (`"format": 2`) and format 1 ones are not read anymore; the repo's manifests were converted (#698), and none had been published under `stufftr:`.
A format 2 manifest becomes an envelope so:

| Format 2                                              | Envelope                                                                      |
| ----------------------------------------------------- | ----------------------------------------------------------------------------- |
| `"format": 2`                                         | `"$schema": "stufftr:manifest@0.1.0"`                                         |
| `fields: [...]`                                       | a `StrPost` at the body's root, each field an element among its `children` (the contract inline, or in the envelope's `fields` by id) |
| a field's `uiPlugin`                                  | the element's type: `StrStars` for `stars`                                    |
| a field's `input` (plugin options) and `input.value.schema` | props; the value's contract is `schema`                                  |
| `metadata` of a field (`label`, `description`, `placeholder`, `hint`) | props                                                                 |
| `input.options`                                       | `options`, always `{ value, label }`                                          |
| a group's `input.fields`                              | `StrGroup`'s children                                                         |
| `visibility`                                          | `visible` on the element; a field required only when shown becomes a rule    |
| a field's own `rules`                                 | the envelope's or `StrPost`'s `rules`, shown at the field by `checks`         |
| `rules[].metadata.message`                            | `rules[].message`                                                             |
| `publishFormats`, `linkManifest`, `actions`, `constants`, `alt`, `lists`, `listType`, `wikiConfig` | `StrPost` props                                    |
| `view.order`                                          | the order of `children`                                                       |
| `view.layout`                                         | the spec's own elements (layout components); `cards` is a `StrGrid`           |
| `view.sections`                                       | list elements after the fields: `StrFeed`, `StrGallery`, `StrAgenda`, `StrEntities`, filtered by `/host/event` |
| a section's `aggregate`                               | a `StrAggregate` with the same `aggregate`                                    |
| a section's `add: { manifest, field, also }`          | a `StrButton` running `composeLinked` with `{ manifest, links }`: `{ "from": "page", "to": field, "checked": true }`, and each `also` entry as `{ "from": its field, "checked" }` |
| a section's `links: true`, `self: true`               | `links: { "$state": "/host/event/links" }`, `self: { "$state": "/host/event/address" }` |
| templates `"{fieldId}"`                               | `{ "pattern": "${fieldId}", "mode": "text" }` or `"raw"`                      |
| `defaultValue`                                        | the schema's `default`                                                        |
| `extends` merging fields, rules, sections and links by `id` | one merge for the whole envelope ([merging](#merging-extends))          |
| the wiki page view's infobox and sections, `<str-calendar-event thread>`'s sections | the page: a `StrPost` with the event's `address` ([lists on an entity page](#lists-on-an-entity-page)) |
| `manifestToEvent`, `eventToManifest`, `loadManifest`  | `envelopeToEvent`, `eventToEnvelope`, `loadEnvelope`                          |

<!-- #endregion body -->
