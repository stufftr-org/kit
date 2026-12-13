# Manifest Reference

A manifest describes a kind of post or wiki entity: its fields, where each field is stored on
Nostr, and which UI plugin edits and shows it. Manifests are plain JSON, so they can be published
on Nostr (NIP-78, kind 30078) and loaded by any app by address (`30078:<pubkey>:stufftr:<id>`).

A manifest documents itself: `metadata.description` says what it is for, and each field's
`metadata.description` says what the field means and where its value comes from. Composers show
field descriptions as help text, and views show them as a tooltip on the label. Write them for the
people filling in and reading posts. This file documents the keys; a manifest's own descriptions
document its fields.

Types: `NostrPostManifest`, `PostField` and `FieldMetadata` in `@stufftr/manifest/types`;
`WikiManifest` in `@stufftr/wiki`. Validation: `validateManifest` in `@stufftr/manifest/manifest`.

- [Manifest](#manifest)
- [Fields](#fields)
- [Field metadata](#field-metadata)
- [Enum options](#enum-options)
- [Plugin metadata](#plugin-metadata)
- [Wiki entity manifests](#wiki-entity-manifests)

## Manifest

```typescript
{
  id: "venue-review-v1",          // unique id; the d-tag when published
  version: "1.0.0",
  extends: "30078:<pubkey>:stufftr:base-review", // optional parent(s)
  publishFormats: [               // optional: which event kinds a post is published as
    { id: "note", label: "Note", kinds: [1], default: true },
    { id: "app-data", label: "App data", kinds: [30078], userSelectable: true },
  ],
  linkManifest: true,             // tag posts and wiki pages with this manifest (label, and `a` when published)
  fields: [/* see Fields */],
  metadata: { name: "Venue review", description: "Review a place", author: "…", tags: [] },
}
```

| Key              | Description                                                                                                                                              |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`, `version`  | Required. The id identifies the manifest; publish a new version under the same id                                                                        |
| `extends`        | A parent's address or bare id, or an array of them; fields are merged by id ([inheritance](./ARCHITECTURE.md#manifest-inheritance))                      |
| `publishFormats` | Choices of event kinds (`kinds`), the `default` one, and whether the author can pick (`userSelectable`). Without it, kinds come from the fields' `mapTo`. `kinds: []` publishes no event of its own, only what plugins' publish hooks do, e.g. [save a place to lists](#lists). `select: { field, media, portrait? }` chooses a format by the files picked in `field` (all photos, all videos; `portrait`: all taller than wide), until the author picks one: e.g. photos a picture post (kind 20), a portrait video a short video (kind 22), another video a video (kind 21) |
| `linkManifest`   | Default `true`: events made with it carry its [label and address](#which-manifest-an-event-was-made-with). `false` for manifests that only preset the editor (e.g. hashtags) and need no custom view, like the standard post and wiki manifests |
| `metadata`       | `name`, `description` (shown in the composer's header), `author`, `tags`                                                                                 |
| `lists`          | Lists people save events made with it to, e.g. a venue type's "Want to go", see [lists](#lists)                                                         |
| `listType`       | The type part of those lists' d-tags; default the manifest's `id`, see [lists](#lists)                                                                   |
| `viewLayout`     | `list` (default: each field a row with its label) or `cards`: text fields (Markdown) first without labels, the other plugin fields as one grid of cards, e.g. a support page's ways to pay |
| `viewOrder`      | Field ids in the order views show them, e.g. `["rating", "review"]` for the stars above the text; fields not listed follow in manifest order. Without it, views follow the field order. A manifest extending another replaces it |
| `sections`       | What the page of an event made with it lists: reviews, photos and videos, gigs…, each its way and with "Add", see [sections](#sections)                  |
| `wikiConfig`     | Wiki entity manifests only, see [below](#wiki-entity-manifests)                                                                                          |

### Which manifest an event was made with

Posts and wiki pages made with a manifest (`linkManifest` not `false`) say so in two ways:

- **Label** (NIP-32), always: `["L", "stufftr"]`, `["l", "<manifest id>", "stufftr"]`, also when
  the manifest isn't published (local or inline). Events and manifests from before the rename use
  `nostr-post` (label namespace, d-tag `nostr-post:<id>`); views read both.
- **Address**, when the manifest is published: `["a", "30078:<pubkey>:stufftr:<id>"]`, the exact
  manifest (the composers' `manifestRef` / `manifest-ref`).

Relays can combine the label with other tags: a related section of one manifest asks for
`#a` (the entity) and `#l` (the manifest), so a busy venue's beer reviews don't come with every other
post linking it. Posts from before labels existed (`a` tag only) don't show up in such a section.

`<str-post-view>` and `<str-wiki-view>` find the manifest themselves (`fetchManifestForEvent`): the
address; else by the label's id (published manifests have the d-tag `stufftr:<id>`): one the app
registered, then any author's published one. A manifest found by id can differ from the one the event
was made with (same id by another author, or a changed version), so it's used only when the event's
tags fit its fields, and the view says when it's another author's; else the event is shown
unformatted.

## Lists

`lists` names the lists people save events made with the manifest to (see
[`@stufftr/list`](./packages/list/README.md)): any events, posts as well as wiki pages. They are
offered first, before the user's other lists and a new one, by the Save button on those events
(`<str-post-view>`, `<str-wiki-view>`, `<str-venue-view>`) and by `list` fields. Without `lists`
the events have no Save button.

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

Lists shown together with the same title get the type from their d-tag ("Liked (beer)", "Liked (venue)"),
and typing the name of a list the user has ticks that list instead of creating another.

A `list` field saves to the lists the author ticks, once the post is published; it adds nothing to the
post. With `metadata.saveField` it saves that field's wiki entity (the venue field's page, which it may
have just created) and offers that entity manifest's `lists`; without it, it saves the post itself and
offers the post manifest's own `lists`. A review can have both. With a publish format of `kinds: []` a
manifest only saves:

```typescript
publishFormats: [{ id: "save", label: "Save only", kinds: [], default: true }],
fields: [
  { id: "venue", type: "geo", uiPlugin: "venue", mapTo: { kind: 1, target: "tag", tagName: "g" },
    metadata: { wikiEntity: "venue-entity-v1" } },
  // listField({ saveField: "venue", label: "Save to lists" }) from @stufftr/list
  { id: "venue_lists", type: "string", uiPlugin: "list", mapTo: { kind: 1, target: "tag", tagName: "lists" },
    metadata: { label: "Save to lists", saveField: "venue" } },
]
```

## Sections

`sections` lists, on the page of an event made with the manifest, the posts that reference it: a wiki
page (`<str-wiki-view>`) and a calendar event's page (`<str-calendar-event thread>`) show them with
`<str-post-sections>` (`@stufftr/web`), unless they have `hide-sections`. Each section says which
posts, how they show, and whether people can add one there.

```typescript
sections: [
  { id: "media", label: "Photos and videos", view: "gallery", self: true,
    add: { manifest: "venue-media-v1", field: "venue" } },
  { id: "reviews", label: "Reviews", kinds: [1, 30078], manifests: ["venue-review-v1"],
    stats: { tag: "rating", max: 5 }, add: { manifest: "venue-review-v1", field: "venue" } },
  { id: "events", label: "Upcoming events", kinds: [31922, 31923], view: "agenda" },
]
```

**Which posts.** Those that reference the event: by its address (`a`, and `A` of NIP-22 comments; on a
wiki page any author's version counts) or its id (`e`, `E`). Without `kinds`, any kind but reactions,
deletions and other wiki pages.

| Key          | Description                                                                                        |
| ------------ | -------------------------------------------------------------------------------------------------- |
| `id`         | Optional stable key: a manifest extending this one replaces the section with the same `id` (else the same `label`), e.g. to translate it |
| `label`      | The section's heading                                                                              |
| `kinds`      | Only these kinds, e.g. `[1, 30078]` for reviews, `[30818]` for wiki entities, `[31922, 31923]` for calendar events |
| `manifests`  | Only posts made with these manifests (their ids: the `l` label or the manifest's `a` tag)          |
| `tags`       | Only posts with these tag values, e.g. `{ t: ["punk"] }`                                            |
| `links`      | `true`: also posts with one of the event's `i` links, e.g. gigs naming an artist's profiles before the artist had a page |
| `self`       | `true`: the event itself first, e.g. a page's own photo in its gallery                             |
| `dTagSuffix` | Addressable items of one type, by the end of their d-tag, e.g. wiki entities `-beer`              |
| `role`       | Only wiki entities whose [role row](#references-with-a-role) (this field id) links the page        |

**How they show (`view`).**
- `list` (default): wiki entities in their newest version, opening their page on demand; posts as a
  short text and author, opening in full.
- `gallery`: the photos and videos of the posts (`<str-media-gallery>`, `@stufftr/plugin-media`),
  wherever each kind keeps them: `imeta` tags (NIP-92; NIP-68 pictures, kind 20; NIP-71 videos, kinds
  21 and 22), `image` / `thumb` tags, `r` tags of image or video files, links in the text, URLs in
  JSON content. The same file shows once (by its hash).
- `agenda`: calendar events from today (`@stufftr/calendar`).
- Another view a package or app registers (`registerView({ id, target: { section: view }, tagName })`, an element with
  `items`, `section` and `relays`). A view that isn't loaded shows as a list.

| Key     | Description                                                                                         |
| ------- | --------------------------------------------------------------------------------------------------- |
| `view`  | `list`, `gallery`, `agenda` or a registered view                                                    |
| `limit` | Shown at first (20; galleries 12); "Show more" shows more                                           |
| `stats` | `{ tag, max }`: how many posts and the average of that tag ("12 in total · ★ 4.3 / 5")              |
| `add`   | `{ manifest, field }`: an "Add" button opening that manifest's composer (its id, a published manifest's `30078:` address, or the manifest), with `field` linking the page where the page knows how (wiki pages: a picked entity's or a venue's value; calendar events: the event's address, e.g. for a hidden field mapped to an `a` tag; a field taking several gets a list). `also: [{ field, checked? }]`: fields of the page's or event's own manifest whose linked pages "Add" offers as "Also show on" checkboxes, ticked with `checked`; the ticked ones are linked too (`a` tags), so one post shows on each page's gallery, e.g. a gig's photo also on its venue's page (`{ field: 'location', checked: true }`) and, if the user ticks them, its performers' (`{ field: 'performers' }`) |

A section that counts (`stats`), filters on the client (`dTagSuffix`, `role`) or shows a gallery reads
up to 500 posts, and still lists `limit`; numbers are computed when shown, never stored.

## Fields

```typescript
{
  id: "rating",
  type: "number",                 // string | number | boolean | enum | geo | ref | date | profile | object
  uiPlugin: "stars",              // the input/view: a plugin id or a built-in input
  mapTo: { kind: 1, target: "tag", tagName: "rating" },
  required: true,
  metadata: { label: "Rating", description: "Overall impression, 1–5", max: 5 },
}
```

| Key            | Description                                                                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`           | Unique within the manifest; the key in form data                                                                                                  |
| `type`         | Value type for validation. `object`: a plugin's structured value, an object or a list of them (e.g. `links` entries with a label), checked by the plugin |
| `uiPlugin`     | Built-in inputs: `text`, `textarea`, `number` (`metadata.min`/`max`/`step`), `select` (with `options`). Plugins: see [below](#plugin-metadata). The view shows a built-in input's tag as text: `title` as the heading, others as "label: value", web links clickable |
| `mapTo`        | Where the value is stored, or an array of places (one per kind)                                                                                   |
| `mapBehavior`  | With several `mapTo` entries: `first-active` (default) or `all-active` (write to every published kind)                                            |
| `required`     | The post can't be published without a value                                                                                                       |
| `options`      | Allowed values of an `enum` field: strings or objects with a label, see [enum options](#enum-options)                                             |
| `defaultValue` | Prefilled value                                                                                                                                   |
| `visibility`   | `{ edit: 'visible' \| 'hidden' \| 'readonly', view: 'visible' \| 'hidden' }`                                                                      |
| `attachTo`     | Id of another field this one works on instead of showing its own input, e.g. hashtags extracted from the text field, with a button in its toolbar |
| `metadata`     | See below                                                                                                                                         |

`mapTo` targets:

| `target`    | Stored in                                                                     | Notes                                                   |
| ----------- | ----------------------------------------------------------------------------- | ------------------------------------------------------- |
| `'content'` | The event content. For NIP-78 (30078) posts a JSON object, at `path` if given | `path`: dot path, e.g. `"venue.address.city"`           |
| `'tag'`     | A tag named `tagName`: relay-filterable                                       | e.g. `t`, `a`, `i`, `g`, `title`, `rating`. `tagExtra`: fixed elements after the value, e.g. `{ tagName: "proxy", tagExtra: ["web"] }` writes NIP-48's `["proxy", <url>, "web"]` |
| `'table'`   | A row of the infobox table in a wiki entity's content (kind 30818 only)       | Written by `@stufftr/wiki`, not the core coordinator |

## Field metadata

Keys every field understands (`FieldMetadata`):

| Key           | Description                                                                      |
| ------------- | -------------------------------------------------------------------------------- |
| `label`       | Shown in composers and views; default: the field id                              |
| `description` | What the field means and where its value comes from: help text and label tooltip |
| `placeholder` | Example input shown in an empty input                                            |
| `share`       | What shared into the app fills this field (a link, text or photo shared from another app, `@stufftr/pwa`; post presets): `"text"` or `"url"`. Without it, shared text goes to a field with id `content` |

Plugins read further keys from the same object.

## Enum options

An `enum` field's `options` are plain strings, or objects when the text people see differs from the
stored value:

```typescript
options: [
  { value: "american-ipa", label: "American IPA", group: "21. IPA", code: "21A", category: "21" },
  { value: "kellerbier", label: "Kellerbier", group: "27. Historical Beer", code: "27A" },
  "other",
]
```

| Key           | Description                                                                               |
| ------------- | ----------------------------------------------------------------------------------------- |
| `value`       | Required, unique. What is published, through the field's `mapTo` like any field value    |
| `label`       | Shown in selects and views; default: the value                                            |
| `group`       | Selects list the option under this heading (`<optgroup>`); the search list shows it beside the option |
| `description` | Tooltip on the option                                                                     |
| other keys    | Strings that aren't published, e.g. `code` and `category` in an external list. They may repeat; [link templates](#derived-links) read them as `{fieldId.key}` |

Composers show a select, or for more than 20 options a search input that filters the labels as
you type (`metadata.searchable: true | false` overrides that). Text that matches no option clears
the value.

The value is published once, where `mapTo` says, so an event holds one piece of information per
field. Prefer readable values (`american-ipa` in a `t` tag) over codes few people know. A wiki
infobox row (`table` target) shows the label instead, for clients without the manifest. Reading
matches a stored text to the option by value, or by value or label ignoring case, so events written
with an older list still load.

Long, shared lists belong in a base manifest that other manifests `extends`. The manifest creator's
`beer-style-bjcp-2021` example (`tools/manifest-creator/lib/manifests/beerStyleBjcp2021.json`) holds the 121 BJCP 2021 beer
styles, mapped to `t` for posts and wiki entities; the beer entity extends it and links each style to bjcp.org with
`https://www.bjcp.org/style/2021/{style.category}/{style.code}/`.

## Plugin metadata

| `uiPlugin`           | `type`   | Metadata keys                                                                                                                                                                                                                  |
| -------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `stars`              | `number` | `min`, `max`, `step`, `showNumber`                                                                                                                                                                                             |
| `markdown`           | `string` | `defaultMode` (`'wysiwyg'` \| `'raw'`: the editor it starts in, formatted or Markdown), `minLength`, `maxLength`, `minHeight`, `placeholder`                                                                                                                                                  |
| `hashtag`            | `string` | `maxTags` (20), `suggestions`, `autoExtract` (from the `attachTo` field, default `true`)                                                                                                                                       |
| `media`              | `string` | `accept` (MIME types), `maxSize` (bytes, after shrinking), `maxFiles`, `blossomServers` (Blossom servers to upload to, after the user's own kind 10063 list), `userServers` (`false`: not the user's own servers), `uploadUrl` (NIP-96 endpoint tried last, default nostr.build), `imeta` (`true`: an `imeta` tag per file next to the mapped tag; a field mapped to the `imeta` tag, e.g. NIP-68 pictures, always writes them), `keepMetadata` (`true`: keep JPEG photos' metadata, such as where they were taken; removed by default, and shrinking drops it anyway), `alt` (`true`: a description input under each photo, written to its `imeta` tag), `allowUrl`, `allowUpload`, `urlAutoExtract`, `quality` (`low`, `mid`: default, `full`: how much photos are shrunk on the device before upload, until the user picks; their pick is remembered), `qualityChoice` (`false`: no choice, always `quality`), `uploadLater` (`false`: never offer "Upload later, on wifi" here, even in a composer with `upload-later`)                                                                                                                 |
| `reference`          | `string` | `urlDedupeMode` (`'normalized'` \| `'exact'` \| `'origin-path'`)                                                                                                                                                               |
| `identifier`         | `string` | `prefix` (`i` tag namespace, e.g. NIP-73 `isbn`; others are [our own](./NOSTR_CONVENTIONS.md#external-ids-i-tags))                                                                                                                                                                                       |
| `geo`                | `geo`    | `precision` (geohash length 4-9, default 6), `defaultZoom`, `allowSearch`                                                                                                                                                          |
| `date`               | `date`   | `precision` (`'day'` default \| `'time'`), on kinds other than NIP-52 calendar events; `defaultNow: true`: left empty, the value is the time of publishing (an article's `published_at`; an edit keeps the value it opened with), see [dates](#dates) |
| `links`              | `string` / `object` | `multiple` (several links); `rules` (the field's own link rules: buttons, QR codes, links, and players from the app's allowed hosts, see [plugin-links](./packages/plugin-links/README.md#rules)); `layout: 'cards'` (each link a card); `showUrl: false` (players without their link under them; default: the app's `configureLinks`, else shown). A link shows as its rule says: a player (YouTube, Spotify, SoundCloud, Vimeo, Bandcamp), a site's button, a QR code or a link. Values are links, or entries `{ url, label?, icon?, description? }` (`type: 'object'`, in a NIP-78 post's content) |
| `qr`                 | `string` | `multiple` (several codes). Each value (a `lightning:`, `bitcoin:` or `nostr:` URI, or an `https:` link) shows as a QR code made locally, with Copy and an Open link |
| `payment`            | `string` | `multiple` (several ways to pay); `amounts` (preset amounts in sats, default `[21, 100, 1000, 5000]`). A value is what a payment method recognises: a Lightning address, an LNURL or an npub (zaps or invoices), an on-chain Bitcoin address (a QR code, with an amount when set), or an app's method. The view zaps the event's author |
| `profile`            | `profile` | `roles` (role suggestions, e.g. `['host', 'speaker']`), `max` (most people), `searchRelays` (NIP-50 relays to search profiles; default `DEFAULT_SEARCH_RELAYS`). The value: `{ pubkey, role?, relay? }[]`, written as `["p", pubkey, relay, role]`. With `attachTo` a text field: `@` mentions in it (`nostr:npub…`), the people mentioned get `p` tags |
| `venue`              | `geo`    | Like `geo`, plus `providers` (`['osm']`, `'google'` with `googleApiKey`) and `levels` (`['country', 'city', 'place']`, default exact places, see [location levels](#location-levels)), `wikiEntity`: the venue's wiki page, see [venue hub](#venue-hub), `requirePage` (no opt-out from it) and `createPage: false` (its checkbox starts unticked); `linkOnly` (only the page's `a` tag and role, no venue tags, see [roles in posts](#references-with-a-role-in-posts)); `multiple` (several venues, a list)                                                                                  |
| `list`               | `string` | `saveField`: the field whose wiki entity is saved (a `venue` field's page, a `wiki-entity-picker`'s entity); without it, the post itself. `relays`. The value: list addresses and `new:<title>`. See [lists](#lists) |
| `wiki-entity-picker` | `ref`    | `entityManifest`: the entity type ([reference](#referencing-entity-manifests)), which limits search to it and enables "+ Create"; `relays`; `minSearchLength` (2); `emitExtraTags` (`false`: don't copy the entity's `i` tags); `multiple` (pick several; the value is a list). In a post's view, each linked page is a row that opens it; "+ Create" pages are published with the post |

Deprecated: `hashtag.autoExtractFrom`, `media.urlAutoExtractFrom` and `reference.enrichFrom`
name the source field for manifests without `attachTo`.

### Dates

A `date` field's value is `{ start, end?, tzid? }`: wall-clock dates (`YYYY-MM-DD`) or times
(`YYYY-MM-DDTHH:mm`) and an IANA time zone (default: the viewer's). How it is stored depends on the
kind it is written to:

| Kind            | `start` / `end`                                    | Also written                                  |
| --------------- | -------------------------------------------------- | --------------------------------------------- |
| 31922 (all-day) | `YYYY-MM-DD`; `end` is the day after the last day  | one `D` tag per day                           |
| 31923 (timed)   | unix seconds                                       | `start_tzid`, `end_tzid`, one `D` tag per day |
| any other       | its `mapTo` tag at `metadata.precision`, no `end`  | nothing                                       |

With `metadata.defaultNow`, an empty value becomes the time of publishing (today with `precision:
'day'`), e.g. NIP-23's `published_at`: the first publishing, kept by edits.

`D` tags are unix day numbers (`floor(unix / 86400)`), at most 366 per event. NIP-52 defines them
for timed events; on all-day events they are an extra tag, so relays can return those by day too.

`@stufftr/calendar` exports a ready calendar event manifest, `CALENDAR_EVENT_MANIFEST`
(title, date, location, description, summary, image, tags). A calendar event manifest maps the
field to `start` on both kinds and offers them as two publish
formats, so the composer's format picker chooses all-day or timed and the input follows:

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
Their manifests map fields to `tag`, `table` (infobox rows) and `content` (the article), and
add `wikiConfig` (type `WikiManifest`). See [packages/wiki](./packages/wiki/README.md) for the
components and API.

```typescript
wikiConfig: {
  titleTemplate: "{name} (Beer)",   // => "Bitcoin (Beer)"
  dTagTemplate: "{name}-(beer)",    // => "bitcoin-beer"
  links: [{ label: "Untappd", url: "https://untappd.com/b/{i:untappd}" }],
  lead: ["styles", "links"],        // => "Styles: #ipa" before the infobox
}
```

### Sections of entity pages

An entity's page lists what its manifest's [`sections`](#sections) say, e.g. a brewery's beers (wiki
entities `-beer` in the role `breweries`) or a beer's reviews.

Keep sections to the entity type itself; domain sections belong in a manifest that `extends` it, which
only lists what it adds (`sections` and links merge by `id`, else `label`, see
[inheritance](./ARCHITECTURE.md#manifest-inheritance)). Like any extending manifest it can add fields
too, and create pages: they stay pages of the same type as long as it keeps the parent's title and
d-tag templates, and a viewer using the parent shows the added fields among "all data". An app can
also define an extension in its code, unpublished, just to view pages its way.

The same works for translations: a manifest extending another with the same field ids and section or
link ids, and only translated labels, shows the pages in another language:

```typescript
{ id: "venue-entity-v1-cs", extends: "venue-entity-v1",
  fields: [{ id: "name", metadata: { label: "Název" } }],
  sections: [{ id: "reviews", label: "Recenze", kinds: [1, 30078], manifests: ["venue-review-v1"] }] }
```

### Title and d-tag templates

Entity slugs share one namespace with every wiki article, so a beer called "Bitcoin" would collide
with the article about Bitcoin. Templates scope them:

- `{fieldId}` is replaced by the field's value. For a reference field (a picked entity) it's the
  entity's name. Static text is kept, and the d-tag is normalized.
- Without `dTagTemplate`, the d-tag is derived from the title.
- The fixed text around the first placeholder is the entity type: pickers search only d-tags with
  it (e.g. ending in `-beer`).
- When a new entity's slug is taken, the composer asks for a distinguishing detail. The detail
  goes into the name part of both the title and the d-tag, e.g. "Bitcoin (Moonshine Beer)",
  `bitcoin-moonshine-beer`. Slugs are never changed automatically.

### Derived links

`wikiConfig.links` adds links to external pages worked out from the entity's data when it's
shown. They aren't stored on the event, so a site changing its URLs needs only a manifest update.

| Key     | Description                                                                                                                           |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `id`    | Optional stable key: a manifest extending this one replaces the link with the same `id` (else the same `label`)                        |
| `label` | Link text, e.g. the site's name                                                                                                       |
| `url`   | `{i:<namespace>}`: the entity's `i` tag value without the prefix (`{i:osm}` → `node:123`); `{fieldId}`: a field's value; `{fieldId.key}`: a key of the option selected in an enum field (`{style.code}`). Values are URL-encoded |
| `when`  | Optional: `{ field, equals }`, shown only when that field's value matches (case-insensitive)                                          |

A link is left out when a placeholder has no value. The wiki view shows these next to the links
from `i` tags (OpenStreetMap, Google Maps) and `r` URL tags.

### Lead

Fields kept in tags only (genres as `t` tags, links as `r` tags) aren't in the page's text, so a
client that shows only the text, e.g. a Nostr app showing wiki pages in its feed, would show just
the infobox. `wikiConfig.lead` lists such fields: the page starts with a paragraph per field,
`Label: value` (the plugin's text for the value, e.g. `Genres: #punk #hardcore`), before the infobox.
The lead is written from the values each time the page is published, and reading the page builds it
again from the tags and strips it, so it never becomes a field's text. Leading paragraphs that start
with a lead field's label (`Listen: …`) are stripped too, also when their values read otherwise (a
plugin not loaded, another client, tags changed since): they're written again on the next publish.
The first table with a row for one of the manifest's infobox fields is the infobox, also after text. Fields mapped to the infobox,
the content, the `title` or `d` tag, and references are left out (the infobox shows them).

### References with a role

An entity can point to other entities in roles, e.g. a beer's breweries and the brewery it was
brewed at. Give each role its own `ref` field (`wiki-entity-picker`, usually `multiple`) mapped to
an `a` tag and to the infobox:

```typescript
{
  id: "brewed_at",
  type: "ref",
  uiPlugin: "wiki-entity-picker",
  mapTo: [
    { kind: 30818, target: "tag", tagName: "a" },
    { kind: 30818, target: "table" },
  ],
  metadata: { label: "Brewed at", entityManifest: "brewery-entity-v1", multiple: true },
}
```

- Every referenced entity is a plain `a` tag (`30818:<pubkey>:<d-tag>`), so `#a` queries find all
  entities that reference it, in any role.
- The infobox row lists the entities as NIP-54 wikilinks, `[Pivovar Z][pivovar-z-brewery]`, which
  any wiki client shows as links. Reading takes each role's entities from its row and their
  versions' pubkeys from the `a` tags.
- A `ref` field mapped only to an `a` tag gets the `a` tags no row claims. An entity written
  before its manifest had roles (plain `a` tags, no rows) reads into the first role field.
- One entity can have several roles (a collaboration brewed at one of its breweries); its `a` tag
  is written once.
- Other fields that write an `a` tag (e.g. a venue field linking its venue page) skip the `a` tags
  role rows claim, so a brewery's own location and its taprooms don't mix.
- A picker on venue pages (an entity manifest with `sources.osm` fields) creates missing ones from
  OpenStreetMap: "+ Create" searches OSM and runs the [venue hub](#venue-hub).
- Venues in a role can also be a `venue` field with `linkOnly`, `multiple` and `wikiEntity` mapped to an
  `a` tag and the infobox (the brewery's `taprooms`): the author searches OSM for each venue, the venue
  hub creates or links their pages when publishing, and the row lists them. The wiki composer builds
  the page again after its hooks, so the row names the linked pages.

### References with a role in posts

Posts reference entities in roles too, e.g. a beer review's beer, where it was tasted and where it
was bought. A `ref` field mapped to an `a` tag and to the content:

```typescript
{
  id: "tasting_at",
  type: "ref",
  uiPlugin: "wiki-entity-picker",
  mapTo: [
    { kind: 1, target: "tag", tagName: "a" },
    { kind: 1, target: "content" },
    { kind: 30078, target: "tag", tagName: "a" },
    { kind: 30078, target: "content", path: "tasting_at" },
  ],
  metadata: { label: "Tasted at", entityManifest: "venue-entity-v1" },
}
```

- Kind 1 (plain text): after the text, a NIP-27 mention line per entity, `Tasted at: nostr:naddr1…`,
  which other clients show as a link. Reading matches the line's label to the field (or, if the
  label changed, the next role field in order); the view shows the text without these lines and a
  row per role that opens the entity's page. An entity without a page (e.g. a performer nobody
  created a page for) gets a text line instead, its name and web links, `Performers: Not Proven
  (https://notproven.bandcamp.com)`, also when the text names it; reading gives it back as an
  entity without a page, and the view lists it with its links, or as the page of its type that one
  of its links has (`i` tag) when a page was created for it later. A field its lines show isn't
  shown again from its tags (where the post's other `a` tags, e.g. its venue's page, would read as
  its entities).
- NIP-78 (JSON): the entity's address under the field's key, `{"tasting_at": "30818:…"}`.
- Every entity is also a plain `a` tag; a reference field without a content mapping (the reviewed
  beer) gets the `a` tags no role claims.
- A field's mappings on the kind being published all apply (here the `a` tag and the content).
- Venues in a role use a `venue` field with `linkOnly: true` and `wikiEntity` instead of a picker:
  the author searches OpenStreetMap, the [venue hub](#venue-hub) creates or links the venue's page
  when publishing, and the post gets only the page's `a` tag and the role, no `i`/`g`/`location`
  tags, so several venues (tasted at, purchased at) don't mix. The composer builds the post again
  after the hooks ran, with the linked page in its role (`runPublishHooks`).

### Referencing entity manifests

`entityManifest` (picker) and `wikiEntity` (venue) take an entity manifest reference:

- **A published manifest's address** (`30078:<pubkey>:stufftr:<id>`), fetched from relays.
  Works in any app without setup.
- **An inline manifest object.**
- **An id registered with `registerManifest(manifest)`**: app-local, e.g. for examples.

An entity manifest can `extends` others like any manifest; parents are looked up among registered ids
first, then on relays.

Without a manifest, `<str-wiki-view>` uses `STANDARD_WIKI_MANIFEST`, which shows the article text.

### Google Maps links

Authors can paste a Google Maps link into a venue field's search. The link is read from its text
alone (no request to Google, whose terms don't allow taking data from its pages): its name, its
point and its CID. The same place is then looked for on OpenStreetMap around that point: among
the named places there (Overpass), by its name compared without case, accents, spaces or
punctuation, also when one name contains the other ("Speakerbox" is OSM's "Speaker Box"); else
with Nominatim's search by that name around the point. When OSM doesn't have it, the author clicks the place on the map (it zooms to the link's
point, without setting it), and the venue gets the author's point, OSM's address there and the link's name; its venue
page is created from that.

The CID is kept as `["i", "gcid:<cid>"]` ([our namespace](./NOSTR_CONVENTIONS.md#external-ids-i-tags), not NIP-73); the Google Maps link
(`https://maps.google.com/?cid=…`) is worked out from it when shown. Venue pages are also found by
it, so a page created without OSM is filled from OSM once a post picks the OSM place with the same
link. Short share links (`maps.app.goo.gl`) only Google can open: with the app's Places key
(`configureVenuePlugin({ getGooglePlacesKey })`) the place is searched by the share text's name and
address, else the author pastes the full link. An AI draft's venue (`{ name, address }`) whose name
isn't found is looked for the same way around its address's spot.

With an app's Google Maps Embed API key (`configureVenuePlugin({ googleMapsEmbedKey })`, free and
unlimited; not a manifest key, since manifests are public), venues with a Google link show Google's
place card in the venue view: name, address, rating and review count, rendered by Google in an
iframe that loads when opened. Nothing from it is read or stored.

### Location levels

A `venue` field with `metadata.levels` can stand for a country, a city or an exact place, e.g. a
brewery's location: its brewery site, or only its city or country when it has no place of its own.
Search offers results of those levels (Nominatim's `addresstype`), and each gets:

| Level   | Tags                                                                                     |
| ------- | ---------------------------------------------------------------------------------------- |
| place   | `i` `osm:node:…`, `g` geohash and its prefixes, and the venue hub (below)                |
| city    | `i` `osm:relation:…`, `g` geohash of 4 characters and its prefixes                       |
| country | `i` `osm:relation:…`, no `g`                                                             |
| all     | `i` `iso3166:CZ` (NIP-73), `i` `wikidata:Q…` when OSM has one, `location` (the name)    |

So "everything in Czechia" is one `#i: ["iso3166:CZ"]` query, whatever level was picked. Cities
and countries get no wiki pages: their identity is ISO 3166, OSM and Wikidata, and disputed areas
follow OpenStreetMap.

### Venue hub

A `venue` field with `metadata.wikiEntity` also creates the venue's wiki page from OpenStreetMap
when a review (or a wiki page, e.g. a brewery's location) is published, or updates it when OSM has
a newer version of the place; only for an exact place, not a city or country. The review or page
links to it with an `a` tag. The author sees what will happen, an editable slug and an opt-out
checkbox next to the publish button: a page is one more event to sign, and without it the post
keeps the venue's own tags, so a page made later still finds it. `metadata.requirePage: true`
removes the opt-out (the manifest requires the page); `linkOnly` fields always require it, as their
post has nothing but the page's link. The checkbox starts ticked; `metadata.createPage: false` starts
it unticked, and an app overrides both with `configureVenuePlugin({ createPages })`, e.g. `false` for
automatic imports. Unticked, no page is created or updated, but an existing page of the venue is
still linked. A place OpenStreetMap doesn't have (placed by its address or the author's pin) gets a
page too, with NIP-73's `i geo:<geohash>` as its id. This runs when `<str-post-composer auto-publish>` or
`<str-wiki-composer auto-publish>` publishes; apps that publish `str-post-submit` or
`str-wiki-submit` themselves call `runBeforePublish` (see the
[composer docs](./USAGE_GUIDE.md#str-post-composer)).

The venue manifest's fields declare their OSM source with `metadata.sources.osm`:

- an OSM tag key, e.g. `opening_hours`;
- alternatives separated by `|`, first present wins: `amenity|shop|craft`;
- `@name`, `@street`, `@city` from the picked place's address.

Updates replace only these fields; fields without a source (e.g. the article) belong to the
community and are kept. The entity carries every external ID as an `i` tag (`osm:node:123`), a
geohash with its prefixes (`g`), and `["source", "OpenStreetMap", <copyright URL>, "node/123/v42"]`
for attribution and the imported version.

The venue's page is found by its external IDs. When none of them finds it (the venue was picked from
another source, e.g. Google while the page came from OSM, or from a duplicate OSM entry), a venue
page nearby (within 300 m) with the same name is used, compared without case, accents, spaces and
the title's "(qualifier)": the post links it as it is, without syncing another element's OSM data.

Bitcoin payments are OSM tags too, the data [BTC Map](https://btcmap.org) shows: `currency:XBT`,
`payment:lightning`, `payment:onchain`, `payment:lightning_contactless`, `check_date:currency:XBT`.
A venue manifest can map them to infobox rows and link to BTC Map with
`{ label: "BTC Map", url: "https://btcmap.org/merchant/{i:osm}", when: { field: "bitcoin", equals: "yes" } }`.
The manifest creator's `venue-entity-v1` example does both.
