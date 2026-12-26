---
"@stufftr/web": patch
"@stufftr/render": patch
"@stufftr/plugins": patch
"@stufftr/cdn": patch
---

A manifest drawn inside an app or another manifest can't change the page's theme: a `StrThemeEditor` with `apply` doesn't show there. `/host/embedded` tells a manifest that it is, and an app says so with `<str-dashboard>`'s `host`.
