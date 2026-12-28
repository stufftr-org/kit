---
"@stufftr/core": patch
"@stufftr/list": patch
"@stufftr/map": patch
"@stufftr/plugins": patch
"@stufftr/plugin-venue": patch
"@stufftr/render": patch
"@stufftr/cdn": patch
---

A place can be saved to a list without a wiki page, by its OpenStreetMap or Google id or its exact point (ADR-0031). Lists show it by name, and once when its page or another of its ids is there too. Field plugins say which ids their values have and what they are called (`ids`), so lists take any NIP-73 id. `<str-list-save target="osm:node:1">` takes such ids, and a venue in a public post offers Save without a page.

Maps and place cards also show reviews published as data only (kind 30078) when their post type gives them the place's tags. `StrAggregate` counts a review published as a note and as data once.
