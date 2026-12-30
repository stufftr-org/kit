---
"@stufftr/manifest": patch
"@stufftr/render": patch
"@stufftr/web": patch
"@stufftr/wiki": patch
---

Composing with a post type whose parent (`extends`) isn't found says so, with "Try again", instead of showing part of its form. `missingParent(loaded)` of `@stufftr/render/byAddress` names it. Editing a wiki page with ids of its own no longer adds an empty row to its infobox.
