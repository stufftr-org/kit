---
"@stufftr/wiki": minor
"@stufftr/web": patch
"@stufftr/cdn": patch
---

Saving an edit of a wiki page works again. It was refused with "Check the marked fields." and no field marked. A refusal that marks no field now says what's wrong.

`wikiEventToManifestData` returns only the manifest's fields, without `__dTag`: read the page's `d` with `dTagOf(event)` of `@stufftr/core/nostr/tags`. A `string[]` field with one tag is read as a list.
