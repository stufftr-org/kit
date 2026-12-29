# ADR-0026: One map: `@stufftr/map` on Leaflet, vector tiles by MapLibre, clusters by supercluster

- **Status:** Accepted (Jan, 2026-12-25)
- **Date:** 2026-12-22
- **Issues:** #187, #508, #530, #681

## Context

WorldTrip has a tested map in React (its lists, `/osm`, `/btc`); the location and venue fields had one of their own, with image tiles, styles and icons from other sites.
Image tiles can't show labels in the reader's language.
Dashboards, plain HTML and React apps need the same map.

## Decision

1. **`@stufftr/map`** is below the field plugins (`plugin-geo`, `plugin-venue` build on it) and knows neither `web` nor them.
   Sources, search and state are functions without a UI; `/browser` draws, `/web` and `/react` are both native.
   Searching OpenStreetMap, Overpass and Google lives here only.
2. **Leaflet draws, MapLibre is its background**, loaded only when a map uses a vector style.
   MapLibre alone would be the simpler stack, but every map would then need WebGL and about 280 KB; with Leaflet, image tiles still work without either.
3. **supercluster instead of `leaflet.markercluster`**, with WorldTrip's settings (30 px, apart from zoom 14).
   markercluster reads `window.L` when it runs, so it breaks beside another Leaflet; supercluster is plain data, and only pins in view are drawn.
4. **Defaults need no key or account**: OpenFreeMap, the public Nominatim (asked on Enter, as its policy says) and Overpass.
   The page's configuration goes over them, the user's own settings over both.
5. **Google only by the page's or user's key, off by default**: results in a list, never as pins, only the place id kept, as its terms say.

6. **A place's whole page is a wiki page of a post type the app names**, drawn by `StrPost`; a place without one is a draft of it, never published by itself.
   `<str-place-detail>` is `plugin-venue`'s: the map finds it in the component registry, so it still knows neither `web` nor the plugins.

## Consequences

- One-file CDN bundles keep the vector tiles in a file beside them (`map/vectorTiles.js`), on the bundle's Leaflet.
- Moving to MapLibre alone later changes `/browser` only.
- WorldTrip moves in its own repository.
