---
"@stufftr/core": patch
"@stufftr/manifest": patch
"@stufftr/map": patch
"@stufftr/plugin-date": patch
"@stufftr/plugin-geo": patch
"@stufftr/plugin-venue": patch
---

A `g` tag that isn't a geohash no longer puts a venue at a wrong place. Looking up an OpenStreetMap element ends after 10 seconds and asks the server set as `osmApiUrl` in `configureMap`. Place ids, map links and `fetchOsmElement` are in `@stufftr/map` now (`@stufftr/plugin-venue` still exports them), `geohashOfTags` and `metresBetween` in `@stufftr/core/helpers/geohash`.
