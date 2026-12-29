---
"@stufftr/render": patch
---

`checkManifest` finds the parents a manifest's `extends` names by itself, as drawing does: registered ones such as `kind1-standard-post`, else published ones from relays. It reported them as missing unless `resolve` was given.
