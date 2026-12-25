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
| `placePage(…)`, `findVenueEntity(…)`, `syncVenueEntity(…)` | A place's wiki page: reading, finding, and updating it |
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
`/components` registers `<str-place-detail>` for use in post types and pages.
The props of `StrVenue` are in [Manifest reference](https://stufftr.org/kit/docs/reference/manifest#component-props), and so are its [location levels](https://stufftr.org/kit/docs/reference/manifest#location-levels), [venue pages](https://stufftr.org/kit/docs/reference/manifest#venue-hub) and [Google Maps links](https://stufftr.org/kit/docs/reference/manifest#google-maps-links).
