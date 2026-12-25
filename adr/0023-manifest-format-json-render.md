# ADR-0023: Manifests as an envelope around json-render bodies

- **Status:** Accepted (Jan, 2026-12-22, on #691)
- **Date:** 2026-12-18
- **Issues:** #690, #691, #692–#700
- **Supersedes:** the syntax of [ADR-0022](0022-dashboard-syntax.md) (`root`, node keys, `slot`, `$bind`, `output`, `visible` over `state.*`), and the parts of [ADR-0019](0019-manifest-format-2-keys.md) listed under "Replaced" below
- **Proposed change:** [ADR-0027](0027-json-render-lit.md): the generic part of the renderer in a package of its own
- **Builds on:** ADR-0008 (JSON Schema for contracts), ADR-0010 (components by registry id), ADR-0018 (namespace), ADR-0020 (declared actions)

## Context

Format 2 (ADR-0019) described a post type as a list of fields with their own view keys, and #684 (ADR-0022) gave dashboards a second, similar syntax.
Both are ours alone: no other renderer reads them, and every new UI need became a new key.
#688 compared our format, A2UI and json-render on four examples; #690 chose json-render (vercel-labs/json-render, Apache-2.0) as the body inside our own envelope.
The decisions were made on #690 and #691 and corrected after a critique on 2026-12-18; this ADR records them in one place.

## Decision

**The envelope** holds what json-render has no place for: `$schema` (`stufftr:manifest@0.1.0`), `id`, `version`, `metadata`, `extends`, shared `fields` and `rules`, and `body`.

- **`body` is an array** of `{ format, spec }` (`json-render@0.24`), so a later format can sit beside it.
  An app takes the format it prefers among those present; within a format the version its renderer lists as supported, else the closest it can read.
- **A post type is one `StrPost`** at a body's root, its fields as children; any other root is a page of components (a dashboard, kind 30078 labelled `dashboard`).
- **A field is an element**: its id is the field's id, its type the component (`StrStars` for `<str-stars>`), its contract props `type`, `schema` (one plain JSON Schema object), `required`, `mapTo`, `mapBehavior`, `attachTo`.
  The contract is written inline or in the envelope's `fields` under the same id, never both; with several `body` entries it must be in the envelope.
  Contract props are never bound to state.
- **The loader returns one field list** (the headless post, `NostrPostManifest`), which all headless code reads: publishing, updates, roles, AI fill, chat forms, wiki, drafts.
  It reads envelopes only: no format 1 or format 2 reading.
- **State:** fields bind implicitly by id in one state scope per `StrPost` (`/post/<id>`); `/host` is read-only (`mode`, `user`, `signedIn`, `screen`, `event`).
- **Two condition languages:** json-render's `visible` shows and hides, and doesn't guard anything; JSON Logic `rules` (inline on `StrPost` or shared in the envelope, by name) guard publishing.
- **Publishing is an action:** `StrPost` runs `publish` on submit unless `on.submit` names another; sensitive actions run only from a press or a submit.
  "Add" beside a list on an entity page is `composeLinked` (`{ manifest, links: [{ from, to?, checked? }] }`): `from` is `"page"` or a field of the page, `to` the new post's field that links it; without `to` the page is offered as an extra `a` tag.
- **Templates** (`titleTemplate`, `dTagTemplate`, `alt`, link templates) are `{ pattern, mode }` objects in `StrPost` props, the pattern in json-render's syntax with bare names (`"${name} (Beer)"`), filled from the post's values when publishing; `mode` is required: `"raw"` writes values as stored, `"text"` readably as the generated alt does and leaves out a part whose placeholders are empty.
- **The default `alt`** is generated from the fields in `children` order, ignoring `visible`; a manifest that wants another writes its own `alt` template.
- **`extends`** merges envelopes: `body` entries by `format`, `fields` and `rules` by `id`, objects deeply; arrays of element ids (`children`, slots) are replaced unless they hold `"..."`, which keeps the parent's items there.
  A parent is named by its `30078:` address, or by a bare id looked up at the child's author first.
- **Translations** are #24's separate events, applied as an overlay by element id with the same merge.
- **The catalog is built from our contracts:** packages keep registering their components', fields' and actions' contracts as JSON Schema, and `@stufftr/render` turns them into json-render's catalog with `z.fromJSONSchema`.
  A contract too loose for a strict catalog is tightened in its package.
  Spec validation lives in `@stufftr/render`; stubs load before strict validation; the loader's severities stay (`fatal`, `event`, `presentation`, `warning`).
- **The renderer is ours:** `@stufftr/render`, a Lit renderer (`<str-render>`, `<str-post>`, `<str-dashboard>`) with `@json-render/core` and Zod pinned to exact versions; json-render and Zod go into no other package.
  Built in-house first, offered upstream later (an issue at vercel-labs/json-render first).
- **Lists and numbers are components:** `StrFeed`, `StrGallery`, `StrAgenda`, `StrEntities` (wiki entities by `kind`, `dTagSuffix`, `role`) and `StrAggregate` (its own query through the local cache, capped, hidden when empty), filtered by `/host/event` on an entity page; scope filters can be made removable.
  `StrTabs` takes `StrTab` children (since Q35 on #696, `StrSection` children: sections are the unit, and `StrTabs` and `StrMenu` show them); `StrGroup` keeps its own Add and Remove; `options` stay `{ value, label }`.
- **An entity page is a `StrPost` with `address`**, alone or in a dashboard: it draws its post type's body in view mode with the post's values in its state and the event as `/host/event`, so its fields show their views and its lists the posts linking it.
  The wiki view keeps only what is the wiki's own (versions, disambiguation, article text) and draws the rest this way; the same post type can show in several places of a page, each with its own state.

**Replaced in ADR-0019:** the `format: 2` key (the version is `$schema`); `input` (a field's options are element props); `visibility` (now `visible`, on the element, not in the headless field); `view` with `layout`, `order` and `sections` (the spec's own elements and `children` order, and list components); aggregations in sections (`StrAggregate`); the `{fieldId}` template syntax in manifests.
**Kept from ADR-0019:** JSON Schema value contracts and `default` in the schema, `rules` with `constants` and our JSON Logic subset, merging by `id`, packages' keys (now `StrPost` props such as `wikiConfig`, `lists`), the issue severities, and the removed keys staying removed.

## Consequences

- Nothing in format 2 was published under `stufftr:` (checked on #698), so the repo's manifests were converted and format 2's reading, merging and publishing were removed.
  Events stay the same: every converted manifest publishes what format 2 did, checked by the creator's event tests (key order and the generated `alt` aside, as #698 lists).
- The element type names and their props are public API, like ADR-0022's component ids were.
- `visible` hides, it doesn't protect, and doesn't make a field optional: a field required only in some cases is written as a rule.
- Several `body` entries need the envelope's `fields`; one format may write contracts inline.
- Cards side by side are a `StrGrid` (`@stufftr/ui/web`), a layout element whose children are drawn as cards (#698, Q10).
- In view mode a `StrPost` leaves out empty fields (`hideEmpty`, default on; Q13).
- One element, `StrPost`, draws a post in compose, edit and view mode; the older composer, view and the wiki's composer and view are to be replaced by it, without aliases (Q11).
- Every event has a spec: an event without a post type is drawn with its kind's (the standard ones registered by their packages, else a generic one per kind; Q14).
- `StrPost` in view mode draws the card around a post's fields itself (author, menu, comments, reactions and the rest), which a manifest or the host can turn off in parts; its compose and edit mode take over the composer's properties and publishing; one React wrapper replaces the two (Q14).
- A wiki page's article is a field drawn by a wiki component (`StrWikiArticle`), and its header, infobox, links and versions are components in its spec, registered by `@stufftr/wiki` (Q12, Q14).
- A field is hidden where a post is shown with an app's own variant (`extends` and `visible: false`) or `StrPost`'s `hideFields` and a list's `itemHide`; it is still published (Q12).
- A manifest or an event that leaves what the NIPs define for its kinds (content format, tags, NIP-73 identifiers) gets warnings, never errors, from the loader and, for whoever writes the manifest, the manifest editor (Jan, 2026-12-23, round 8 on #691: `StrPost` shows them only with `standards`, since everyone else who writes a post can't act on them; `standardsWarnings` stays a headless function; Stego, 2026-12-24 on #691: not in the creator's preview either, where posts are written); an app marks what it intends as an extension so it doesn't warn; ours aren't marked, so our own non-standard mappings warn too (Q16). Components and fields don't say which posts they fit (`fits` was removed for this).
- The post-drawing elements (`<str-post>`, `<str-render>`, `<str-compose-linked>`, the field frame) are `@stufftr/web`'s, on `render`'s framework-free main entry; `render` keeps the catalog, validation, runtime, json-render and Zod (Q15 on #698).
- The post element is `<str-post>` (class `StrPost`), named after the component it draws: it composes, edits and shows posts. It was `<str-post-form>` until Jan's decision on #705 (2026-12-23, comment 7974700645); with nothing released, no alias was kept.
- **Cost:** a page that shows posts loads the renderer with its first post: about +130 KiB gz on a feed page (285 KiB gz, against 163 before), of which Zod is about 94 KiB and json-render about 25, our runtime and catalog the rest; a page without posts loads none of it (Q17).
  `@json-render/core` 0.24 creates its schemas with Zod at module level, so its runtime brings Zod; a runtime without them (asked upstream, #715) together with building our catalog only to check specs would bring a feed page to about 195 KiB gz.
- **Specs are checked where they are written, not where they are drawn** (Q24 on #698): the creator, the dashboard composer and `checkManifest` check a spec against the catalog; drawing is tolerant and runs the safety checks without Zod, and our catalog compiles its contracts with Zod only for a check, so a feed page loads no Zod of ours (284 KiB gz, json-render's Zod included; about 194 once #715 lands).
  How components may change under published manifests is [ADR-0024](0024-component-changes.md) (Proposed).
