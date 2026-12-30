# Wikis, calendars, articles, lists and maps

Besides posts, the kit has packages for some NIPs and kinds of data.
Each has its logic without UI and its own elements, and plugs into posts and pages: their post types work in `<str-post>`, their components in a page.
The CDN bundle has them all; the [split build](/reference/cdn#split-build-smaller-pages-esm) has one file each.

| Package | What | Elements |
| --- | --- | --- |
| [`@stufftr/wiki`](https://github.com/stufftr-org/kit/blob/main/packages/wiki/README.md) | NIP-54 wiki pages (kind 30818) of entities: a venue, a beer, a band, with the fields their entity manifest names | `<str-wiki-page>`, `<str-entity-list>` |
| [`@stufftr/calendar`](https://github.com/stufftr-org/kit/blob/main/packages/calendar/README.md) | NIP-52 calendar events, RSVPs and calendars; iCalendar import and export | `<str-calendar-agenda>`, `<str-calendar-event>` |
| [`@stufftr/article`](https://github.com/stufftr-org/kit/blob/main/packages/article/README.md) | NIP-23 long-form articles (kind 30023), readable in other long-form clients | `<str-post post-type="article-v1">` |
| [`@stufftr/list`](https://github.com/stufftr-org/kit/blob/main/packages/list/README.md) | NIP-51 lists: saving posts and entities to the user's lists, and editing lists of people, events, calendars and venues | `<str-list-save>`, `<str-list-view>` |
| [`@stufftr/map`](https://github.com/stufftr-org/kit/blob/main/packages/map/README.md) | Places from Nostr, OpenStreetMap and lists on one map; search, details, the user's own map servers | `<str-map>`, `<str-map-search>`, `<str-map-place>` |
| [`@stufftr/place-review`](https://github.com/stufftr-org/kit/blob/main/packages/place-review/README.md) | Place reviews of other apps (kind 30360), read only | Shown in feeds, on maps and on places' cards |

```html
<script type="module" src="https://stufftr.org/kit/stufftr.js"></script>

<!-- The next 7 days of calendar events -->
<str-calendar-agenda days="7"></str-calendar-agenda>

<!-- A form for a calendar event, and one for an article -->
<str-post mode="compose" post-type="calendar-event-v1"></str-post>
<str-post mode="compose" post-type="article-v1"></str-post>
```

A post type can save to lists (`lists`), link wiki pages of what it is about (a venue's page), and place a map: see [Saving to lists](/reference/manifest.md#saving-to-lists) and [Wiki entity manifests](/reference/manifest.md#wiki-entity-manifests).
Each component's props are on its [page](/components/).

The [wiki](https://stufftr.org/kit/examples/wiki-demo/), [maps](https://stufftr.org/kit/examples/map-demo/) and [gigs](https://stufftr.org/kit/examples/gigs/) examples use them.
