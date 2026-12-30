# @stufftr/map

Places on a map, whatever they come from: reviews and venues on Nostr, OpenStreetMap by its tags, your own lists.
Search, details, shareable links and the user's own servers are included; the look is in Lit, in React, or your own.

```bash
npm install @stufftr/map
```

| Entry | What it has |
| --- | --- |
| [`@stufftr/map`](#stufftrmap-the-logic) | sources, search, the map's state, links; no UI, no DOM (also for a server) |
| [`@stufftr/map/browser`](#stufftrmapbrowser-a-map-without-a-framework) | the map drawn with Leaflet, the user's position and settings; no framework |
| [`@stufftr/map/web`](#stufftrmapweb-lit) | `<str-map>`, `<str-map-search>`, `<str-map-place>`, `<str-map-settings>` |
| [`@stufftr/map/react`](#stufftrmapreact-react) | `StrMap`, `StrMapSearch`, `StrPlace`, `StrMapSettings`, `useMapStore`, `useMapState` |
| [`@stufftr/map/components`](#on-dashboards) | registers `str-map` for dashboards |

All of them can be imported on a server: Leaflet loads when a map is shown, MapLibre (about 410 KB gzipped) when its background is vector tiles.
MapLibre needs WebGL 2; without it the map has its pins but no background.
Its worker is part of the package, so no bundler needs setting up for it; a Content Security Policy must allow `worker-src blob:`.

## `@stufftr/map`: the logic

### Sources

A source answers with the places (`MapItem`) in an area.
Each is asked on its own, so a slow or failing one doesn't hold up the others.
Every source takes `id`, `label`, `icon` (text on its pins), `color`, `attribution` and `minZoom`.

```ts
import { listSource, nostrSource, overpassSource } from '@stufftr/map';

const sources = [
  // Posts with a place (`g` tags) in the area; here the reviews made with one manifest
  nostrSource({ id: 'reviews', label: 'Reviews', tags: { l: 'venue-review-v1' } }),
  // OpenStreetMap by its tags, from zoom 10
  overpassSource({ id: 'btc', label: 'Takes Bitcoin', icon: '₿', filters: ['["currency:XBT"="yes"]'] }),
  // Your own places: JSON or GeoJSON at a URL, `items`, or a `load` function
  listSource({ id: 'coffee', label: 'Coffee', icon: '☕', url: '/api/venues/coffee' }),
];
```

- `nostrSource`: `kinds` (default 1, 34259, 30078 and the kinds registered as posts about places; without those when `tags` ask for more than `i`), `authors`, `tags`, `relays`, `limit`, `toItem`.
  It asks by the area's geohash cells (`areaFilter` of `@stufftr/core/helpers/geoArea`).
  Of kind 30078 (an older review published as data only) it takes posts made with a post type.
  A package registers a kind of posts about places with its kind reader's `place` ([PLUGINS.md](../../PLUGINS.md#kind-readers)): the map and places' cards then ask for it. Other apps' place reviews (kind 30360) come so, with `import '@stufftr/place-review/components'`.
  Places whose posts give no name get OpenStreetMap's (`placeNames`), except those of private posts.
  Posts kept in the user's private spaces are included while a space is open (`addSpace` of `@stufftr/local/private`), as in every read.
  What only such a post tells stays with the reader: its place's ids are the item's `privateIds`, which `str-map-select`'s `links` leaves out (`openPlaceIds(item)`), and the open place's page and reviews are asked from the app's relays, not from `relays` (`placeRelays(item, relays)`); relays the place's post type names aren't told it either (`isPrivate`).
- `overpassSource`: `filters`, `limit`, `toItem`, `locale`, `proxyUrl`.
  Answers are kept for an hour for areas near each other; a busy server is asked again, then the next one.
- `listSource`: reads common names of fields (`lat`/`latitude`/`coordinates`, `lng`/`lon`, `category`/`type`, `rating`, `googlePlaceId`, …, also under `extensions`); `toItem` for others.
  It is asked once.
- Your own: an object with `id` and `query({ bounds, zoom, signal, onUpdate })` returning a `Result<MapItem[]>`.

Places that share an id (`osm:node:1`, `gplace:…`, `gcid:…`, a wiki page's address) are one pin, the first source's data first (`mergeItems`).

**With a server of your own**, let it ask Overpass for all your users: `overpassSource({ filters, proxyUrl: '/api/btc-places' })` asks it with `north`, `south`, `east` and `west`, and expects Overpass's answer (`{ elements }`).
The route can use the same functions:

```ts
import { overpassQuery, queryOverpass } from '@stufftr/map';

const answer = await queryOverpass(overpassQuery(filters, bounds));
return answer.success ? Response.json({ elements: answer.data }) : new Response(null, { status: 502 });
```

### The map's state

`createMapStore({ sources, search, view, link, findPage })` holds what a map shows; the elements and React components are drawn from it, and so can your own UI be:

- `get()`: `view`, `bounds`, `items`, `sources` (loading, error, count, hidden), `selected`, `page` (its wiki page), `query`, `groups` (results);
- `subscribe(listener)` (as React's `useSyncExternalStore` takes it);
- `select(item)`, `goTo(view)`, `openLink(link)`, `showSource(id, shown)`, `setSources(sources)`, `reload()`;
- `setQuery(text)`, `submitSearch()`, `pick(hit)`, `clearSearch()`.

### Search

By default (`defaultProviders()`) a search asks the map's own places while typing, and OpenStreetMap's Nominatim on Enter: its public server doesn't allow searching while typing (`configureMap({ nominatimAsYouType: true })` for a server of your own); the venue field follows the same setting.
Google is asked too when it is turned on and has a key.
Give `search` your own list of `SearchProvider`s to change that.

### Links

`linkFromParams(searchParams)` reads `lat`, `lng` (or `lon`), `zoom` (or `radius_km`), `venue` (a name) and `osm`; `paramsForView(view, item, searchParams)` writes them, keeping your other parameters.

`osmIdentifier`, `googlePlaceIdentifier` and `googleCidIdentifier` write the ids posts keep in `i` tags, `osmElementOf(id)` reads OpenStreetMap's; `placeIdsOf(place)` gives those of a place, `placeIdOf(place)` picks the one id a place is named by where only one fits (OpenStreetMap's, Google's, its exact point as `geo:<geohash>`), `placeIdUrl(id)` is its page on its map and `pointOfPlaceId(id)` where a `geo:` id is; `placeNames([{ id }])` gives what OpenStreetMap calls places (one request for all, then kept on the device); `osmUrl`, `osmPointUrl`, `googleMapsPlaceUrl`, `googleMapsCidUrl` and `googleMapsUrl` link to the maps.
`fetchOsmElement(type, id)` is what OpenStreetMap says of an element now (tags, version).

`venueOf(item)` is the place as a venue field's value, to fill in a review or its wiki page.

### Servers and keys

```ts
import { configureMap } from '@stufftr/map';

configureMap({
  tiles: { style: { light: '…/light.json', dark: '…/dark.json' } }, // or { url: 'https://…/{z}/{x}/{y}.png' }
  nominatimUrl: 'https://nominatim.example.com',
  osmApiUrl: 'https://osm.example.com', // what an OpenStreetMap element says now
  overpassUrls: ['https://overpass.example.com/api/interpreter'],
  googleMapsEmbedKey: '…', // Google's card of a place; restrict the key to your domain
});
```

Without it: OpenFreeMap's vector tiles (Liberty, and Dark in dark parts of a page), the public Nominatim and Overpass servers, no Google.
Labels are in the app's language (`setLocale` of `@stufftr/ui`), else the page's or browser's; image tiles can't be translated.
The public servers are for modest use: a site with many users should name its own.

**Google**: only a place's id is kept.
Its results are listed, never drawn as pins (its terms), and a picked one is looked up on OpenStreetMap by name near its point; when it's there, the map opens that place with both ids.
The place's card shows the Google Maps id, its link and, with a key, Google's own card (loaded when opened).
Keys are never published or put in a manifest.

## `@stufftr/map/browser`: a map without a framework

```ts
import { createMapStore } from '@stufftr/map';
import { mountMap } from '@stufftr/map/browser';

const store = createMapStore({ sources, view: { lat: 50.08, lon: 14.42, zoom: 13 } });
const map = mountMap(document.querySelector('#map'), store);
// map.update(options), map.destroy(); `await map.ready` is Leaflet's own map
```

Options: `mode` (`browse`, `pick`), `point`, `onPoint`, `cluster` (`{ radius: 30, aloneFrom: 14 }`, or `false`), `pin(item, { selected })` (an element, or a text set as HTML: never build it from a place's name or other data, which come from strangers; give an element for that), `user`, `scrollWheelZoom`, `messages`, `styled`, `onError`.
It adds its styles once to the document or shadow root it is in (`mapCss`; `styled: true` when you add them), and leaves the page's own Leaflet (`window.L`) alone.

- `fitGoogleCard(holder)`: keeps Google's card (`itemCardUrl`) at the size where it shows the name, rating and number of reviews, scaled to `holder`.
- `locateUser()`: the user's position, a rough one first.
- `keepMapSettingsIn(store)`: where the user's settings are kept, any `SettingsStore` of `@stufftr/local`; default this device's `localStorage`. With a sync's `settings` the user chooses where they go (`services/map/${service}`: `service`, and `key`, a secret only maps read; `MAP_STORES`).
  An address that needs a key says `{key}` (`https://tiles.example/{z}/{x}/{y}.png?key={key}`): the key is kept apart, and one in a pasted address is taken out (`splitMapKeys`).
  `loadMapSettings()`, `followMapSettings(listener)` (now and at each change, e.g. once a sync is open), `saveMapSettings(change)` (only what is in it changes).

## `@stufftr/map/web`: Lit

```html
<str-map id="map" reviews wiki style="height: 30rem"></str-map>
<script type="module">
  import '@stufftr/map/web';
  map.sources = sources;
  map.center = { lat: 50.08, lon: 14.42 };
  map.addEventListener('str-map-review', (e) => openReviewForm(venueOf(e.detail.item)));
</script>
```

| `<str-map>` | |
| --- | --- |
| Properties | `sources`, `search`, `center`, `zoom`, `link`, `mode`, `point`, `cluster`, `pin`, `relays`, `messages`; `store` to share a state you made; `state` is the one in use; `refresh()` loads the sources again |
| Attributes | `place-type` ([a place's whole page](#a-places-whole-page)), `reviews` (Add a review, and the posts about the place when `@stufftr/web`'s feed is registered), `wiki` (its wiki page), `hide-search`, `hide-locate`, `hide-sources` (the layers button, which lists the sources to switch on and off; shown from two on), `hide-detail`, `no-wheel` |
| Events | `str-map-select` (`{ item, links }`), `str-map-bounds` (`{ bounds, view, geohashes }`), `str-map-point` (`{ point, item? }`, `mode="pick"`), `str-map-review` (`{ item }`), `str-map-wiki` (`{ item, page }`) |
| Slots | `detail` (instead of the card), `actions` and `reviews` (in the card), `controls` (beside the search) |
| Parts | `container`, `card`, `header`, `input`, `button`, `primary`, `menu`, `link` |

`<str-map-search .store>`, `<str-map-place .item>` and `<str-map-settings>` are its parts, to put elsewhere.
`<str-map-settings>` lets the user name their own servers and Google key, over the page's; "This time" asks Google until the page closes.

### A place's whole page

`place-type` (React: `placeType`) names the post type of a place's page, by its manifest's id or `30078:` address, e.g. a venue's.
The card then shows that page as the post type lays it out: its facts, wiki versions, photos, reviews with their numbers and events, each with its "Add".
A place without a wiki page is drawn the same way from OpenStreetMap and the source's item, its lists by the place's ids (`osm:…`, `gplace:…`), with a button to create the page.
Opening hours, website and phone the page doesn't say stay in the card, above it.
The card keeps its links, Google's card and Google's id; until the page is there, or when there is none to draw, it shows its own facts and, with `reviews`, the posts.

```ts
import '@stufftr/map/web'; // or @stufftr/map/react
import '@stufftr/plugin-venue/components'; // <str-place-detail>, loads when a place opens
import '@stufftr/plugin-venue/stub'; // and the fields its post type and reviews use
import '@stufftr/web/components';
import '@stufftr/wiki/components';

map.placeType = '30078:<pubkey>:stufftr:venue-entity-v1';
```

`<str-place-detail>` works without a map too: `.place` (a venue field's value, `venueOf(item)`) with `.facts` (`category`, `website`, `phone`, `hours`), `.ids` (one of them OpenStreetMap's) or `address` (its wiki page); `post-type`, `.relays`, `.messages`, `.isPrivate` (only a private post tells of the place: relays its post type names never learn it; `StrPost` has the same property).
It fires `str-place-detail-ready` (`{ drawn, page, missing }`, `missing` the `.facts` the page doesn't say) once `StrPost` has drawn the page, or `drawn: false` when there is none to draw; part: `button`.
Without a UI: `placePage(venue, { manifest, facts, relays })` of `@stufftr/plugin-venue` gives the page's address or the draft, an unsigned event.

## `@stufftr/map/react`: React

Components of their own, not wrappers; load `@stufftr/ui/ui.css` on the page.

```tsx
'use client';
import { linkFromParams, listSource } from '@stufftr/map';
import { StrMap } from '@stufftr/map/react';

const sources = [listSource({ id: 'coffee', url: '/api/venues/coffee' })]; // outside, or memoized

<StrMap
  sources={sources}
  center={{ lat: 50.08, lon: 14.42 }}
  zoom={13}
  link={linkFromParams(searchParams)}
  onBoundsChange={(bounds, view) => {}}
  renderDetail={(item) => <VenueDetail venue={item.data} />}
  style={{ height: '100%' }}
/>;
```

Props as the element's, with `onSelect`, `onBoundsChange`, `onPoint`, `onReview` and `onWiki` (giving the last two shows their buttons), `placeType`, `renderDetail` (your own card, or `null`), `showSearch`, `showLocate`, `showSources`, `scrollWheelZoom`.
`useMapStore(options)` and `useMapState(store)` share the state with the rest of your page (`<StrMap store={store} />`).
Next.js needs no `dynamic(…, { ssr: false })`: the server renders an empty box.

## On dashboards

`import '@stufftr/map/components'` registers `str-map` (`StrMap`): a list's inputs (`postType`, `authors`, `kinds`, `tags`, `manifests`, `links`, `relays`), `posts`, `postsLabel`, `osm` (Overpass filters), `osmLabel`, `center`, `zoom`, `reviews`, `wiki`, `placeType`, `hideSearch`, `hideSources`.
`import '@stufftr/plugin-venue/components'` registers `str-place-detail` (`StrPlaceDetail`: `ids`, `address`, `postType`, `relays`), e.g. beside the map with its `links`.
Its outputs let the page follow it: `geohashes` (the area in view) as a feed's `tags: { "g": … }`, `links` (the open place's ids) as its `links`.
The relays a page names get the area in view when the reader allowed them (#705), as after every move, a search or "my location"; the question about them says so.
