---
"@stufftr/list": patch
"@stufftr/map": patch
"@stufftr/plugins": patch
"@stufftr/plugin-venue": patch
"@stufftr/cdn": patch
---

A place can be saved to a list without a wiki page, by its OpenStreetMap or Google id or its exact point (ADR-0031). Lists show it by name, and once when its page or another of its ids is there too. `<str-list-save target="osm:node:1">` takes such ids, and a venue in a public post offers Save without a page.
