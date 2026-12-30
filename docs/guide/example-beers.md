# Beers and breweries

The [manifest creator](https://stufftr.org/kit/manifest-creator/)'s beer examples are wiki pages (NIP-54, kind 30818) and posts that link each other.
A beer's page names its breweries, a brewery's page names its taprooms, and a review names the beer and where it was had.
Each page lists what links it.
They build on the venue pages of [Places and venue pages](/guide/example-venues.md).

| Manifest | Publishes |
| --- | --- |
| `beer-style-bjcp-2021` | Nothing on its own: a base with the beer style field, for other post types to extend |
| `brewery-entity-v1` | A brewery's page |
| `beer-entity-v1` | A beer's page; extends the style base |
| `beer-review-v1` | A review of a beer: a note (kind 1) or a [review other apps read](/guide/reviews.md) (kind 34259) |
| `beer-venue-entity-v1` | Nothing new: venue pages shown with their beer reviews and the breweries they're a taproom of; extends `venue-entity-v1` |

How they link:

```text
beer review ──a──▶ beer page ──a, "Breweries" row──▶ brewery page
     │                                                   │
     │ a, "Tasted at" / "Bought at"                      │ a, "Taprooms" row
     ▼                                                   ▼
             venue page (venue-entity-v1) ◀──────────────┘
```

Every link is an `a` tag with the linked page's address (`30818:<pubkey>:<d-tag>`), so a relay query `#a` finds everything that links a page.
The role (breweries, tasted at, taprooms) is said beside it: an infobox row of wikilinks on a page, a mention line and a marker on a post ([references with a role](/reference/manifest.md#references-with-a-role)).

## The style, as a base

`beer-style-bjcp-2021` holds one field: the BJCP 2021 styles as an [enum](/reference/manifest.md#enum-options), grouped by category.
Each option has a `code` and a `category` too; they aren't published, but templates read them (`${style.code}`).
The style is published as a hashtag (`t`), so other clients find beers by style.

<!--@manifest: beerStyleBjcp2021#style-->

A post type adds the field by extending it (`"extends": "beer-style-bjcp-2021"`), as the beer's page does.

## The brewery's page

`brewery-entity-v1` is a [wiki entity manifest](/reference/manifest.md#wiki-entity-manifests): "Pivovar Z (Brewery)", d-tag `pivovar-z-brewery`.
The fixed text of its d-tag template (`-(brewery)`) is its type: a picker of breweries searches pages whose d-tag ends that way.

Its places are [place fields](/guide/fields.md#place-strvenue):
- `location` may be a country, a city or an exact place ([location levels](/reference/manifest.md#location-levels)), so a brewery without a site of its own is still found by its country.
- `brewing_sites` and `taprooms` take several places with `linkOnly`: each becomes a venue page (or the one it has), linked with an `a` tag and listed in the brewery's infobox.

A `create-venue-page` action per field creates the venue pages when the brewery's page is published.

<!--@manifest: breweryEntityV1#@post.props,taprooms-->

Its lists are the beers that name it: `StrEntities` lists wiki pages whose role row links this page.
`role: "breweries"` takes the beers whose "Breweries" field names it, `role: "brewed_at"` those brewed here for another brewery.

<!--@manifest: breweryEntityV1#beers,brewed-here-->

## The beer's page

`beer-entity-v1` extends the style base: `"..."` in its children puts the parent's style field first ([merging](/reference/manifest.md#merging-extends)).
Its BJCP link is a [derived link](/reference/manifest.md#derived-links), made from the style option's code and category when the page is shown.

<!--@manifest: beerEntityV1#@envelope,@post.props-->

Its breweries are wiki pages picked or created in `StrEntity` fields (`@stufftr/plugin-wiki-entity`), one field per role.
Each writes an `a` tag per brewery and a row of wikilinks in the infobox (`table`), which any wiki client shows as links.
`emitExtraTags: false` doesn't copy the brewery's `i` tags (its ids on other sites) onto the beer.

<!--@manifest: beerEntityV1#breweries,brewed_at-->

After its fields come its lists: reviews (`StrFeed`), their count and mean rating (`StrAggregate`, [aggregations](/reference/manifest.md#aggregations)), "Add" (a review with this beer filled in), and the photos of everything that links it (`StrGallery`).

<!--@manifest: beerEntityV1#@post.children,reviews-numbers,reviews-add-->

## The review

`beer-review-v1` publishes a note that any Nostr client shows, or only the review's data.

- `beer` (`StrEntity`, `entityManifest: "beer-entity-v1"`) picks the beer's page, or creates it from inside the form: the new page is published with the review, one more event to sign.
- `beer_lists` (`StrList`, `saveField: "beer"`) saves the beer to the author's lists ("Want to try", "Liked"), the beer page's `lists`.
- `tasting_at` and `purchase_at` are places in roles: `StrVenue` with `linkOnly` and `wikiEntity`, so the review gets the venue page's `a` tag, if it has a page, and its ids, and a line in the text that says the role.

<!--@manifest: beerReviewV1#@post.props,beer,tasting_at-->

A review tasted at U Fleku, as a note, is published as (shortened):

```json
{
  "kind": 1,
  "content": "Crisp and bitter.\nTasted at: nostr:naddr1… (https://www.openstreetmap.org/node/<id>)",
  "tags": [
    ["a", "30818:<pubkey>:pilsner-urquell-beer"],
    ["a", "30818:<pubkey>:u-fleku-praha-venue", "", "stufftr:tasting_at"],
    ["i", "osm:node:<id>", "https://www.openstreetmap.org/node/<id>"],
    ["rating", "4/5"],
    ["L", "stufftr"],
    ["l", "beer-review-v1", "stufftr"]
  ]
}
```

The `a` tag without a role is the beer: the reference field without a content mapping takes the `a` tags no role claims ([roles in posts](/reference/manifest.md#references-with-a-role-in-posts)).
The `l` label (namespace `stufftr`) says which post type made it, so the beer page's list (`manifests: ["beer-review-v1"]`) finds it.

## Venue pages with beer

`beer-venue-entity-v1` extends `venue-entity-v1` and adds two lists: beer reviews that name the venue (tasted or bought there), and the breweries whose "Taprooms" row names it.

<!--@manifest: beerVenueEntityV1#@envelope,@post.children,taproom-of-->

It keeps the parent's title and d-tag templates, so its pages are the same venue pages: it doesn't make new ones, it shows the existing ones with more lists.
An app about beer shows venue pages with it; another app shows the same pages with `venue-entity-v1`, without the beer lists.

## In your app

Inside the examples, manifests name each other by id, which works where the app registers them, as the creator does; a published manifest names them by `30078:` address ([referencing entity manifests](/reference/manifest.md#referencing-entity-manifests)).

```html
<script type="module" src="https://stufftr.org/kit/stufftr.js"></script>

<!-- A beer's page: infobox, article, reviews with their numbers, "Add", photos -->
<str-wiki-page entity-id="pilsner-urquell-beer" post-type="30078:<pubkey>:stufftr:beer-entity-v1"></str-wiki-page>

<!-- The review form -->
<str-post mode="compose" post-type="30078:<pubkey>:stufftr:beer-review-v1"></str-post>
```

[`@stufftr/wiki`](https://github.com/stufftr-org/kit/blob/main/packages/wiki/README.md) has the page's parts, the resolver that picks a version, and publishing pages from code.
