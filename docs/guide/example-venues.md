# Places and venue pages

The [manifest creator](https://stufftr.org/kit/manifest-creator/)'s venue examples are post types that work together.
A place picked in a review becomes the venue's wiki page (NIP-54, kind 30818), filled in from OpenStreetMap.
Reviews, photos and events link that page, and the page lists them.
This page goes through them; each key is explained in the [manifest reference](/reference/manifest.md), linked where it comes up.

| Manifest | Publishes | How it links the venue page |
| --- | --- | --- |
| `venue-entity-v1` | The venue's page, kind 30818 | It is the page |
| `venue-review-v1` | A review: a note (kind 1), a review other apps read (kind 34259) or both | Its venue field creates or finds the page and links it |
| `venue-media-v1` | Photos (kind 20) or a video (kind 21, 22) | The same, with nothing but the link |
| `calendar-event-venue-v1` | A calendar event (kinds 31922, 31923) | Its location field, the same way |
| `save-place-v1` | Nothing: it saves the place to the author's lists | Its venue field creates or finds the page it saves |
| `coffee-in-cafe`, `cafe-review-v1` | A review of the coffee and the cafe; a cafe's with ratings for its wifi, food and more | They extend `venue-review-v1` |

Open them in the creator (its examples) to try them, or read the files in [tools/manifest-creator/lib/manifests](https://github.com/stufftr-org/kit/tree/main/tools/manifest-creator/lib/manifests).

## The venue page

`venue-entity-v1` is a [wiki entity manifest](/reference/manifest.md#wiki-entity-manifests): its post maps fields to the page's infobox (`table`), tags and article (`content`).
Its title and d-tag come from the name and the city, so two bars called "Lucky" in different cities get different pages ([templates](/reference/manifest.md#title-and-d-tag-templates)).
`lists` gives the page a Save button with the lists offered first ([saving to lists](/reference/manifest.md#saving-to-lists)).
`wikiConfig.links` adds a link to BTC Map, only when the place takes bitcoin ([derived links](/reference/manifest.md#derived-links)).

<!--@manifest: venueEntityV1#@post.props-->

Its fields name where OpenStreetMap keeps their value (`sources.osm`).
When a review picks a place, the [venue hub](/reference/manifest.md#venue-hub) creates the page from them, or updates them when OpenStreetMap has a newer version.
Fields without a source, like the article, are the community's and are never overwritten.
The infobox (`StrWikiInfobox`) shows them as rows:

<!--@manifest: venueEntityV1#name,opening_hours,facts-->

After its fields, the page lists what links it ([lists on an entity page](/reference/manifest.md#lists-on-an-entity-page)): photos and videos, reviews with their count and mean rating, and upcoming events, each with "Add".
Each is folded (`StrDisclosure` with `foldIn: "view"`) and asks relays only once the reader opens it.
Last, `posts` lists every post about the place, whatever it was made with: notes, beer reviews that name it, other apps' place reviews (kind 30360), and the reviews above again.
`/host/event/links` is everything a post may link the page by: its address (for every author's version) and its OpenStreetMap ids, so a review of the place written before the page existed shows too.

<!--@manifest: venueEntityV1#@post.children,reviews-fold,reviews,reviews-numbers,reviews-add,posts-->

"Add" runs `composeLinked`: it opens the review form with the page already in its `venue` field (`to: "venue"`).

## The review

`venue-review-v1` writes a public note, a [review other apps read](/guide/reviews.md) (kind 34259) or both: the author picks one of its `publishFormats`.
Reviews written before that as app data (kind 30078) are still shown.
Its `venue` field is a [place](/guide/fields.md#place-strvenue) with `wikiEntity`, the venue page's manifest.
The post's `create-venue-page` [action](/reference/manifest.md#actions) runs before publishing: it finds the place's page, and with the author's consent creates or updates it.
`default: false` starts that checkbox unticked.

<!--@manifest: venueReviewV1#@post.props,venue,venue_lists-->

Publishing then goes:

1. The author searches OpenStreetMap in the venue field and picks the place.
2. Next to Publish they see whether the place has a page, and the checkbox to create or update it (one more event to sign).
3. Ticked: the page is published from OpenStreetMap's data, under the slug shown.
   Unticked: an existing page is still linked, and none is created.
4. The review is published with the page's `a` tag, and keeps the place's own tags (`g`, `i`, `location`), so a page made later finds it too.
5. `venue_lists` (a `StrList` with `saveField: "venue"`) saves the venue (its page, or its OpenStreetMap id when it has none) to the lists the author ticked, such as "Want to go".

## Photos and events

`venue-media-v1` extends the photos post type of `@stufftr/plugin-media` (`media-post-v1`, `MEDIA_POST_ENVELOPE`).
It adds only a venue field, with `linkOnly`: the post gets the page's `a` tag and the place's ids, without `g` and `location`; the author may leave out creating a page.
The page's gallery (`StrGallery`) finds these posts by that link or those ids.

<!--@manifest: venueMediaV1#venue-->

`calendar-event-venue-v1` extends the calendar event of `@stufftr/calendar` (`calendar-event-v1`).
It only sets `wikiEntity` on the event's location: the calendar event has the same action already, so an event at a place links its page, and the page's agenda (`StrAgenda`) shows it.

<!--@manifest: calendarEventVenueV1#location-->

## Saving without posting

`save-place-v1` publishes no post: its only publish format has `kinds: []`.
Its venue field creates or finds the page, and its `StrList` saves it to the author's lists.

<!--@manifest: savePlaceV1#@post.props,venue_lists-->

## Extending a review

`coffee-in-cafe` extends `venue-review-v1` by its address and adds the coffee's origin, roast and brew method ([merging](/reference/manifest.md#merging-extends)).
`"..."` in `children` keeps the parent's fields in their place; an element with the parent's id (`review`) changes the parent's, key by key (here its placeholder).

<!--@manifest: coffeeInCafe#@envelope,@post.children,origin-->

## In your app

Inside the examples, manifests name each other by id (`wikiEntity: "venue-entity-v1"`), which works where the app registers them, as the creator does.
A published manifest names the others by their `30078:` address, which any app finds on relays; for a bare id the loader warns (`bare-ref`).
The [gigs example](https://github.com/stufftr-org/kit/tree/main/examples/gigs) uses the published venue page manifest this way.

```html
<script type="module" src="https://stufftr.org/kit/stufftr.js"></script>

<!-- The review form -->
<str-post mode="compose" post-type="30078:<pubkey>:stufftr:venue-review-v1"></str-post>

<!-- A venue's page, drawn with its post type: fields, lists, Save, "Add" -->
<str-wiki-page entity-id="u-fleku-praha-venue" post-type="30078:<pubkey>:stufftr:venue-entity-v1"></str-wiki-page>
```

To start the form at a place known only by its OpenStreetMap id, set its value to `{ osmType, osmId }` ([Fields](/guide/fields.md#place-strvenue)).
The same post types with beers, breweries and taprooms: [Beers and breweries](/guide/example-beers.md).
