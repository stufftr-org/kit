# @stufftr/plugin-venue

Place field for stufftr: a bar, a venue, a city or a country found in OpenStreetMap, written as `g`, `i` and `location` tags.
For a point on a map without a name use [`@stufftr/plugin-geo`](../plugin-geo/README.md).

```bash
npm install @stufftr/plugin-venue
```

## Main entry (no UI)

```ts
import { geohashTags, osmIdentifier, osmUrl, parseGoogleMapsUrl } from '@stufftr/plugin-venue';

osmIdentifier('node', 123); // 'osm:node:123'
osmUrl('node', 123); // 'https://www.openstreetmap.org/node/123'
geohashTags('u2fkb'); // [['g', 'u2fkb'], ['g', 'u2fk'], …]: also the areas around it, for searching
parseGoogleMapsUrl('https://www.google.com/maps/place/U+Fleku/@50.0787,14.4170,17z')?.name; // 'U Fleku'
```

| Export | Does |
| --- | --- |
| `searchNominatim(…)`, `nominatimToVenue(result, …)` | Searching places in OpenStreetMap, and a result as the field's value (`VenueData`) |
| `venueFromTags(…)` | The place of an event, from its tags |
| `fetchOsmElement(…)` | What OpenStreetMap knows of a place |
| `parseGoogleMapsUrl(text)` | What a pasted Google Maps link says, read without asking Google |
| `osmIdentifier`, `googlePlaceIdentifier`, `osmUrl`, `googleMapsUrl` | Ids for `i` tags, and links to the maps |
| `configureVenuePlugin(settings)` | App-wide settings, such as your Google Maps key |
| `placePage(…)`, `findVenueEntity(…)`, `syncVenueEntity(…)` | A place's wiki page: reading, finding, and updating it. `syncVenueEntity`'s `written` (`{ values, dTag?, title?, aiDraft? }`) publishes a page someone wrote, only when the place has none |
| `venuePlugin`, `venueActions` | The field and its actions |

A lookup asks OpenStreetMap's public services, which have [usage rules](https://operations.osmfoundation.org/policies/nominatim/).

## `/web`

```ts
import '@stufftr/plugin-venue/web';

const input = document.createElement('str-venue-input');
input.addEventListener('str-value-changed', (event) => {
  console.log((event as CustomEvent).detail.value);
});
document.body.append(input);
```

- `<str-venue-input>`: search and map. `.value` (`VenueData`, or a list), `.field`; dispatches `str-value-changed`.
- `<str-venue-view>`: the place with a map and links. `.value`, `.field`, `.messages`.
- `<str-place-detail>` (`/web/place-detail`): everything known of a place: facts, wiki page, posts. `.place` or `.ids`, `.relays`, `.messages`.

The composer and view load it for post types with a `StrVenue` field once its stub is registered: `import '@stufftr/plugin-venue/stub'` (small: it loads `/web` when needed). The CDN bundle registers it.
`/components` registers `<str-place-detail>` for use in post types and pages, and how place reviews of other apps are shown (kind 30360, a draft of the Marco maps app): scores, text and visit, in feeds and on a place's card. They can be read, not published.

**A place without a wiki page.**
In an app with `@stufftr/ai/web`, `<str-venue-view>` on an `editable` card and `<str-place-detail>` offer "Draft its page with AI": the page as OpenStreetMap gives it, in a form with AI fill over it.
The user checks and publishes it; the page of a place that got one meanwhile isn't overwritten.
A private post's place doesn't offer it in the view, as its page would tell relays of the place.

## `StrVenue` in a post type

<!-- #region manifest -->
A `StrVenue` element taking one place:

```json
"venue": {
  "type": "StrVenue",
  "props": {
    "label": "Venue",
    "type": "geo[]",
    "schema": { "maxItems": 1 },
    "mapTo": [{ "kind": 1, "target": "tag", "tagName": "g" }]
  },
  "children": []
}
```

A place from OpenStreetMap is published as its geohash with the shorter ones (as [`@stufftr/plugin-geo`](https://github.com/stufftr-org/kit/blob/main/packages/plugin-geo/README.md)), its id and the id's type (`["i", "osm:node:123"]`, `["k", "osm:node"]`; `osm:` is [our namespace](https://stufftr.org/kit/docs/reference/nostr-conventions#external-ids-i-tags)) and its name (`["location", "U Fleku"]`).
Reading builds the place again from these tags.
With `wikiEntity` it also creates or links the place's wiki page, and with `linkOnly` the post gets only that page's `a` tag ([venue pages](https://stufftr.org/kit/docs/reference/manifest#venue-hub)).

**A place known only by its OpenStreetMap id.**
Set the value to `{ osmType, osmId }` (`node`, `way` or `relation`) and `<str-venue-input>` fills in the rest from OpenStreetMap: its point, name and address.
It does so for a field taking one place.
When the id isn't found, the field shows the error; `await input.ensureComplete()` waits for the lookup and throws when the place couldn't be filled in, e.g. before your own Publish button.

```js
const composer = document.querySelector('str-post'); // post-type with a venue field
composer.values = { venue: { osmType: 'way', osmId: '34633854' } };
```
<!-- #endregion manifest -->

The props of `StrVenue` are in [Manifest reference](https://stufftr.org/kit/docs/reference/manifest#component-props), and so are its [location levels](https://stufftr.org/kit/docs/reference/manifest#location-levels), [venue pages](https://stufftr.org/kit/docs/reference/manifest#venue-hub) and [Google Maps links](https://stufftr.org/kit/docs/reference/manifest#google-maps-links).

## `/react`

- `StrVenueInput` (`<str-venue-input>`, `onChange`): Picks a place, from Nostr and OpenStreetMap
- `StrVenueView` (`<str-venue-view>`): A picked place
- `StrPlaceDetail` (`<str-place-detail>`, `onReady`): Everything known of a place
