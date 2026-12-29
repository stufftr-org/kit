---
"@stufftr/web": patch
"@stufftr/render": patch
"@stufftr/json-render-lit": patch
"@stufftr/calendar": patch
"@stufftr/map": patch
"@stufftr/wiki": patch
"@stufftr/cdn": patch
---

A page can hold a form: a `StrPost` without an `address` is drawn in compose mode, inline or by `postType`, and the page's lists load again after it publishes. The agenda, the map, the entity list and the numbers have a `refresh()`, like the feed.
