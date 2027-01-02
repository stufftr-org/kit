# Nostr Conventions

<!-- #region body -->

What stufftr writes to Nostr beyond the NIPs, and what other clients see of it.
Standard usage (NIP-01, 09, 10, 23, 27, 32, 51, 52, 54, 73, 78, 98) is described where it's used: [MANIFEST.md](./MANIFEST.md), the package READMEs.
This file lists only our own tags, values and formats, so that other apps can read our events and so we know what can surprise other clients.

Relays store unknown tags as they are, and only single-letter tags are indexed (`#x` filters), so multi-letter tags below (`rating`, `source`, `name`) can be read but not queried by relays.

**Namespace.** Our namespace is `stufftr`; before the rename (#648) it was `nostr-post`.
New events get `stufftr` (manifest d-tags and `t` tag, labels, list d-tags, post d-tags, chat tags); readers accept both, in the same relay query (`#d` and `#L` take several values).
Private posts and chat key sharing changed without reading the old names (below): spaces made before the rename don't open.

## Manifests

Manifests are NIP-78 app data (kind 30078):

| Tag / field | Value                                    | Notes                                                              |
| ----------- | ---------------------------------------- | ------------------------------------------------------------------ |
| `d`         | `stufftr:<manifest id>`                  | Our prefix (`nostr-post:` before the rename); the address is `30078:<pubkey>:stufftr:<id>` |
| `a`         | the manifest's own address               | Lets `#a` find a manifest and every post made with it in one query |
| `name`      | `metadata.name`                          | Not defined by a NIP; for display in lists                         |
| `t`         | `metadata.tags`, plus always `stufftr`   | Discovery (`nostr-post` before the rename)                         |
| content     | the manifest as JSON                     |                                                                    |

## Which manifest an event was made with

Posts and wiki pages carry (see [MANIFEST.md](./MANIFEST.md#which-manifest-an-event-was-made-with)):

- `["L", "stufftr"]`, `["l", "<manifest id>", "stufftr"]`: NIP-32 labels in our own namespace (`nostr-post` on events from before the rename, still read).
- `["a", "30078:<pubkey>:stufftr:<id>"]`: the published manifest.
  Other clients may show it as a reference to an event they can't display.
- A post type placed inline in a dashboard (a `StrPost` element of it, #701): the dashboard's plain `["a", "30078:<pubkey>:stufftr:<dashboard id>"]`, plus `["L", "stufftr.part"]` and `["l", "<element id>", "stufftr.part"]`.
  Every `a` stays a real address; apps that don't know the label show the dashboard as the post's manifest.
  The manifest label is then `<dashboard id>#<element id>`, so a list finds the posts of that part only.

## Tags a manifest writes

A manifest field writes to any tag name its `mapTo.tagName` gives, so manifests can invent tags.
Tags in the example manifests (`tools/manifest-creator/lib/examples.ts`) that no NIP defines:

| Tag                         | Value                        | Notes                                                       |
| --------------------------- | ---------------------------- | ----------------------------------------------------------- |
| `rating`                    | `<value>/<max>`, e.g. `4/5`  | `plugin-stars`; reading also takes a plain number           |
| `venue`, `origin`, `roast`, `brew` | free text             | Example manifests only                                      |
| `title` on kind 1           | text                         | NIP-23/NIP-52 define `title`; kind-1 clients ignore it      |
| `location` on kind 1, 30818 | place name                   | NIP-52's tag, used on other kinds by the venue field        |

## Place reviews of other apps

Reviews here are kind 1 posts (and 30078 data copies) of a manifest. Kind 30360, one JSON review per author and OpenStreetMap place, is [a draft of the Marco maps app](https://gitea.kosmos.org/raucao/marco): `@stufftr/place-review` reads it for feeds, maps and place cards, nothing here writes it (#473).

## External IDs (`i` tags)

NIP-73 defines URLs, `isbn:`, `geo:`, `iso3166:`, `isan:`, `doi:`, `#`, `podcast:…` and blockchain IDs.
We also write our own namespaces:

| Value                        | Written by                    | Meaning                                                  |
| ---------------------------- | ----------------------------- | -------------------------------------------------------- |
| `osm:node\|way\|relation:<id>` | venue field, venue wiki pages | An OpenStreetMap object                                  |
| `gplace:<place id>`          | venue field (Google provider; a pasted short link) | A Google Places place ID: the only thing kept from Google (its terms allow keeping coordinates 30 days at most) |
| `gcid:<cid>`                 | venue field (Google Maps link) | A Google Maps CID, link worked out from it               |
| `wikidata:Q<id>`             | venue field (cities, countries) | A Wikidata item                                        |
| `<prefix>:<id>`              | `identifier` field            | Any prefix a manifest sets (`input.prefix`), e.g. the examples' `gtin`, `ean`, `upc`, `asin` |

Each kind of `i` tag on an event also gets NIP-73's `k` tag (`@stufftr/core/nostr/nip73`): a URL is `web`, a hashtag `#`, an OpenStreetMap ID `osm`, any other ID its prefix (`iso3166:CZ` → `iso3166`), our own namespaces included (`gcid:…` → `gcid`).
Posts get them from the coordinator, wiki pages from `manifestToWikiEvent` and the venue hub.

Geohashes are `g` tags with every prefix (`u2fk`, `u2fkb`, …), as NIP-52 suggests, on kind 1 and wiki pages too.

A venue page of a place OpenStreetMap and Google don't have (placed by its address or the author's pin) carries NIP-73's `geo:<geohash>` as its id: it marks the page as a venue's, and the page is found again by its name within 300 m of that point (`isSameVenueByName`).

## Wiki pages (NIP-54, kind 30818)

- **d-tag:** the normalized title plus a type suffix from the entity post type's `dTagTemplate` (a `StrPost` prop) (`bitcoin-beer`).
  Pickers find entities of a type by that suffix.
- **Infobox:** the content starts with a Djot table of the entity's fields; references in it are NIP-54 wikilinks (`[Pivovar Z][pivovar-z-brewery]`).
  Other wiki clients show it as a table.
- **`["source", "OpenStreetMap", <copyright URL>, "node/123/v42"]`:** venue pages imported from OSM: attribution and the imported object version, which tells the venue hub when OSM has a newer one.

## Posts as app data (kind 30078)

A manifest can publish a post as kind 30078 instead of or next to kind 1 (`publishFormats`).
The content is JSON keyed by field id (`{"rating": 4, "tasting_at": "30818:…"}`).
Only apps that know the manifest show these.
A venue field also mapped to the `g` tag of kind 30078 writes the place's tags there too (`g`, `i`, `location`), so maps and venue pages find the review; the example venue review does.

With two kinds at once (`kinds: [1, 30078]`), the note (kind 1) is signed first and each other event links to it with `["e", <note id>]`, which `StrPost`'s card (`<str-post-card>`) uses to find a note's data copy (`#e`) and the feed to show the post once.
The link has no NIP-10 marker and never goes on a note, so no client shows an event as a reply to its own copy.
Events published before had `["e", <id>, "", "root"]`; it's read the same way.

## A user's settings shared by their apps (kind 30078)

We write no settings events of our own: a value an app keeps for the user on Nostr (the `nostr` keeper of `@stufftr/local`, e.g. `<str-theme-editor keep="nostr">`'s theme) goes into [evolustr](https://github.com/saintego/evolustr)'s shared settings event (its SPEC §9): one kind 30078 event per user, `["d", "evolustr:settings:v1"]`, its content `{ "v": 1, "values": { "<key>": { "value": …, "at": <unix seconds> } } }` encrypted to the user's own key with NIP-44.

- Its standard keys where they exist (`theme`: `light`, `dark` or `system`; `language`, `locale`, `timeZone`, `reducedMotion`, `fontScale`, `density`), ours under a namespace, as the spec says for new keys: `x-stufftr-<name>`, e.g. `x-stufftr-theme` for the full theme (design system, colours, roundness) beside the standard `theme`.
  Only keys a component registered are written, each with a short description of what it holds (`registerSharedSetting` of `@stufftr/local`; today the theme's `theme` and `x-stufftr-theme`), never a manifest's values: its `persist` can't name `nostr` (Q30 on #713), and both `shareKept` and the keeper refuse any key that isn't registered, with nothing published (Q31 on #713).
- Merged per key, last write wins: before writing we fetch the event from every relay, decrypt it, set our keys (`at`: now, after the event's own time), keep every other app's keys, and publish it signed and encrypted again; an event we can't read is never overwritten.
- Written only on an explicit user action, a component's own button ("Use for all apps"): each write needs a signature and an encryption, which may prompt (signers never auto-approve `evolustr:` `d` tags), and it reaches every app the user signs in to.
- **Any app the user lets decrypt reads it** ("harmless preferences only", by design): never anything private.
  The user is told so before the first write, and may keep the value on this device instead.

Proposed in [ADR-0025](adr/0025-keeping-values.md).

## Themes (kind 36767)

A theme for others to use is Ditto's kind 36767 ([its NIP.md](https://github.com/soapbox-pub/ditto/blob/main/NIP.md)): `d`, `title`, `alt` and three colors (`c`: `background`, `text`, `primary`), with empty `content`.
What only our themes have is JSON in a tag `stufftr-theme`, without the two colors the standard tags hold.
We don't write its font and background files (`f`, `bg`) yet, and don't load those of others.

```json
["c", "#f4efe4", "background"],
["c", "#000000", "text"],
["c", "#c1121f", "primary"],
["stufftr-theme", "{\"scheme\":\"light\",\"roundness\":0,\"elevation\":0}"]
```

## Where the user's synced storage is

What a user syncs between their devices passes through Evolu relays, the app's or ones they chose (#546).
Their choice is a kind 30078 event on the relays that have the storage's key, one per storage:

- `["d", "stufftr:storage-relays:<code>"]`, the code `<str-post-sync>` shows: a hash of the storage's public id, which opens nothing
- the content, encrypted to the user's own key with NIP-44: `{ "relays": ["wss://evolu.example"] }`

`created_at` is when they chose; the storage itself has the same with that time (`setAt`), and the newer one counts.

## Roles in plain text

A reference field mapped to an `a` tag and to the content of a plain-text kind (kind 1, NIP-52 calendar events) appends one line per entity after the text, `<field label>: nostr:naddr1…` (NIP-27), e.g. a gig's `Performers: nostr:naddr1…`.
An entity without a page gets a line with its name and web links instead, `Performers: Not Proven (https://notproven.bandcamp.com)`, also when the text names it; its links are `r` tags too.
Other clients show the lines and links; our view reads the role from the label, hides the lines and shows a row per page and per name (as a page when one created later has one of its links).
The `.ics` export leaves them out.
What a post names (a place, a beer, a performer) also has its ids as plain NIP-73 `i` tags, with their links if they have any, and its web links as `r` tags (`i` only where the manifest of its page type maps the field to `i`), so the post is found by the thing without a wiki page ([ADR-0032](adr/0032-things-without-a-page.md)).
Its line has the same links or ids, after the name or the page's mention, and so says the role and which ids are one thing's:

```
Tasted at: Fuga, Bratislava (https://www.openstreetmap.org/node/1, https://maps.google.com/?cid=123)
Beer: Budvar (untappd:beer:5)

["i", "osm:node:1", "https://www.openstreetmap.org/node/1"]
["i", "gcid:123", "https://maps.google.com/?cid=123"]
["i", "untappd:beer:5"]
```

A field that only links a page (the reviewed beer) has such a line only without a page.
Another client that reads only the tags may take a role's place for what the post is about.

A reference field mapped only to an `a` tag shows the same rows in our view (`<str-wiki-entity-view>`), but other clients see nothing of it.

## Update comments

A comment (kind-1 reply or NIP-22 comment, see below) whose every line is `update: <field id>: <value>` changes that field in our view (`@stufftr/manifest/eventUpdates`).
Places, people, linked pages and dates are names with links ([ADR-0030](adr/0030-suggested-changes.md)), a list's items separated by `; `, `-` for none:

```
update:performers:nostr:naddr1…; Faust (https://faust.example)
update:location:Fuga, Bratislava (https://www.openstreetmap.org/way/7, geo:u2s1xyz)
update:participants:nostr:npub1… (speaker)
update:when:2027-03-05 20:00 – 2027-03-05 23:00 (Europe/Prague)
```

Other clients show it as an ordinary comment, and the event itself never changes.

- **Applied** from the event's author, from people it names in a `p` tag with role `host`, `co-host`, `organizer` or `editor` (`["p", pubkey, relay, "organizer"]`; NIP-52 defines the role, not that it may edit), and from editors the app adds (a calendar's maintainer).
- **Suggested** from everyone else: listed in the view, applied only for a viewer who accepts one.
- Values are read by the field's type: numbers, booleans (`yes`/`no`, `true`/`false`, …), enum option labels or values, JSON for object fields.
- Different viewers can see different versions of an event (which suggestions they accepted).

## Suggested items

A comment on a list (NIP-22, kind 1111) with a line `add:<field>:<item>` suggests one item for it ([ADR-0035](adr/0035-suggested-items.md)); used for calendars (NIP-52, 31924), where the field is `events`:

```
add:events:nostr:naddr1…
They played here in May, it was great.
```

A `q` tag names the event too.
Only the list's owner adds it, by publishing the list again.
Their 👎 (or `-`) or their comment on the suggestion says no; the event of an author who asks with NIP-52's `a` tag gets the 👎 itself.
What the owner declines without telling anybody is kept privately as `stufftr-suggestions-declined`.

## Comments

Standard (`@stufftr/core/nostr/comments`):

- On a note (kind 1): kind-1 replies with NIP-10 `e` tags (`root`, `reply`).
- On anything else (calendar events, wiki pages, kind-30078 posts): NIP-22 comments (kind 1111).
  On an addressable event the root is its address (`A`), so comments stay with it when it's republished as a new version, and the feed asks for `#A`.

## Reactions (NIP-25)

Standard: kind 7 with the reacted event's `e`, `p` and kind (`k`), and on an addressable event its address (`a`), so likes stay with it when it's republished; the feed asks for `#a` too and counts likes on earlier versions for the current one.
Likes we published before have no `a` or `k` tag: they stay with the version they liked.

## Custom emoji (NIP-30)

Standard: `:shortcode:` in the text with an `emoji` tag for each, from the user's emoji list (kind 10030) and the sets on it (30030).
Only in public chats so far; an edit of a message (kind 1009) has the tags for its own text.

## Lists (NIP-51)

Bookmark sets (kind 30003) and people sets (30000) are standard; their d-tags are ours: `stufftr:<listType>:<id>` (`stufftr:venue:visited`), `stufftr:<slug of the name>` for lists created by name, or a manifest's fixed `dTag`.
Other clients show them as normal sets.
A user's list from before the rename (`nostr-post:<listType>:<id>`) still stands for its preset.

A people set (30000) may name other people sets with `a` tags: the people on them count too (NIP-51 has only `p` there; other clients show the people it names itself).
Lists NIP-51 has no kind for are bookmark sets whose d-tag says what they hold: `stufftr:calendar:<slug>` of calendars (`a`, 31924), `stufftr:venue:<slug>` of places (`a` 30818, `i`, `r`).
These types only say what is offered when adding: any list may also hold other things a page can filter by, e.g. a topic (`t`) or another list (`a`) on a people set, which other clients skip.
An app that wants only what others read too offers `<str-list-view create="standard">`: people, calendars and bookmarks.

Something without a wiki page, e.g. a place, is saved in a bookmark list or set by its ids, each as NIP-73's `i` tag with the page about it, and its links as `r` tags ([ADR-0031](adr/0031-places-in-lists.md), [ADR-0032](adr/0032-things-without-a-page.md)):

```json
["i", "osm:node:8093765177", "https://www.openstreetmap.org/node/8093765177"]
["i", "gcid:123", "https://maps.google.com/?cid=123"]
```

**Beyond the standard:** NIP-51 says lists "can contain references to anything", but for bookmarks (10003, 30003) its table names only `e` (kind 1 notes) and `a` (kind 30023 articles).
No list of it names `i` items or places.
So our place ids, and also our wiki pages (`a` with kind 30818), may be skipped by other clients; not tested in any.

**Lists in a manifest's filters** (`{ "$list": "<address>" }`, [MANIFEST.md](MANIFEST.md#filters)) are read by what is on them, whatever their kind: a calendar in a people filter gives its `p` tags.
The page only names the list; what a list may hold is above.

## Imported events (NIP-48)

Events that come from elsewhere (a gig from a venue's page or a Facebook event, an `.ics` entry, a Gancio event) carry NIP-48's proxy tag, `["proxy", <id>, <protocol>]`: `web` with the page's URL, `activitypub` with the object's URL, `rss` with the feed URL and the item's guid as fragment, `atproto` with an AT URI.
No convention of our own and no extra label: the tag itself says the event is imported.

- Written by the calendar manifest's **Source** field (`tagExtra: ['web']`), filled by `icsToDrafts` (an entry's `URL`) and the gigs AI (the page the post came from).
  The field also writes the page as an `r` link: relays index only single-letter tags (NIP-01), so a `#proxy` filter finds nothing on most relays, while `#r` does.
- Shown under any post that has one as "Imported from <site>", linking the source; this also covers notes bridged from Mastodon (Mostr).
- Before importing, `importedFilter(urls)` asks relays by `#r` and `fromSource(events, url)` keeps the events whose proxy tag or links name the page (`@stufftr/calendar`), so the user can RSVP to the one already there.

## Calendar (NIP-52)

- **`D` tags on all-day events (31922):** one per day, as on timed events, so a `#D` query finds both kinds.
  NIP-52 defines `D` only for timed events (31923); other clients ignore the extra tags.
  Other clients' all-day events have no `D` tags, so a date query doesn't find them (calendars name them instead, [#81](https://github.com/stufftr-org/kit/issues/81)).
- **d-tag `ics:<UID>`** for events imported from iCalendar, so importing the same file again updates them instead of adding copies.
- **RSVP (31925) d-tag:** the calendar event's address, so one RSVP per person and event; NIP-52 leaves the d-tag free.

## Private spaces

Posts only a group can read (`@stufftr/local/private`).
Version 1:

- **The event** is a normal signed one with the `-` tag (NIP-70), so relays refuse it if it gets out.
- **Its wrapper** is a kind 30078 event signed with a key of the space, with one tag: `["d", "stufftr/private/<hex>"]`, the first 16 bytes of an HMAC-SHA256 (content key) of the event's id, or of `kind:pubkey:d` if it's replaceable.
  Content: `{"v":1,"g":<generation>,"c":<NIP-44 payload of the event's JSON>}`.
  A reader refuses a wrapper whose `d` isn't the one of the event inside (#778), so a member can't put one event in another's row.
  Every member holds the keys, though: any member can still empty another's row, or put back an older version of it they saw.
- **Keys**, each generation from one 32-byte secret: HKDF-SHA256 without salt, info `stufftr/private/v1/<generation>/` and `content`, `wrapper`, `owner` or `kept`.
  Test vectors: `packages/local/src/private/private.test.ts`.
  Before the rename (#648) the d-tag prefix and the info started with `nostr-post/`; those keys and wrappers aren't read anymore.
- **A manifest's kept value** (`community`, #713) is such an event: kind 30078, `["d", "stufftr:kept:<manifest>#<pointer>"]` with the type label `["L", "stufftr.type"]`, `["l", "kept", "stufftr.type"]` (telling it from a manifest, as for manifests and dashboards), the `-` tag, the value as JSON in `content`, signed with the generation's `kept` key (the same for every member, so there is one per page and pointer); the newest `created_at` wins.
- **After the key changes** (a member removed: a new generation), an older generation's events count only if their authors are current members; a kept value (whose author doesn't show), or any event when an app doesn't know the members, only if its `created_at` is before the first secret of a newer generation (#719).
  Once the current generation holds a kept value, older generations' copies of it don't count, whatever their date: `created_at` is the writer's to choose.
  So a kept value nobody has moved to the current generation yet can still be forged, by someone removed who keeps the old secret, until a member's app moves it.
  The app of the member who made the generation moves everything at once; the others wait 30 to 60 seconds and move only what is still missing (#1091).
  Someone removed still has the old secret, so what they write with it later is ignored, while an offline member's write from before the change is kept.

- **An encrypted photo or file** of a private post (#790) is linked as `https://<server>/<sha256 of the encrypted bytes>#aes-gcm.<key>.<nonce>.<extension>`, wherever the post has its URL (a tag, the text, the JSON): AES-GCM with a 32-byte key and a 12-byte nonce of its own, both in hex, the extension of the file inside.
  A browser doesn't send what follows the `#`, so the server gets neither the key nor what kind of file it is.
  Chats carry the same in tags instead (NIP-17 kind 15).

## Chat messages

- **Typed messages** carry `["stufftr-type", <type>]` and `["stufftr-data", <JSON>]`; `content` is the text for other clients.
  Shared again for people who joined later: `["stufftr-reshared", <id>, <pubkey>, <created_at>]`.
  Messages from before the rename have `nostr-post-type`, `nostr-post-data` and `nostr-post-reshared`, still read.
- **Asking to join a group** (#803) is a typed message to an admin, `stufftr/join-request`: `{ group, page?, list?, ready }`, the group's name on the page, the page's address, its public list of people (`30000:<pubkey>:<name>`), and whether the asker can be added now (has a key package).
  An admin who added them answers with `stufftr/join-answer`: `{ request: <the request's id> }`.
- **A form in a chat** (#1008) is a typed message `stufftr/ask` without data (`null`): `content` is the question, `["a", "30078:<pubkey>:stufftr:<id>"]` the manifest whose fields are the form.
  An answer is `stufftr/answer` with the values by field id (`{ "answer": "yes" }`), the same `a` tag, and `["q", <the question's id>, "", <its author>]`; `content` has the question and the values as text.
- Messages carry `["ms", <0-999>]`, the milliseconds of their time: it orders those of the same second.
- **Kind 78** inside a private chat is data for apps and never shown: a space's keys (`stufftr/space-keys`) and the request for them (`stufftr/space-keys-request`).
  The keys' data is `{ secrets, members, history?, space? }`: the ring, who was in the group, since when history is shared, and the space's lasting id.
  In a group with admins (Marmot) only admins' keys are written with; in a NIP-17 group (no admins), any member's.
  NIP-17 groups send them gift-wrapped like any message (#720); a group with fewer members is a new conversation, and the keys sent there keep `space`.

<!-- #endregion body -->
