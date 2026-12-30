---
"@stufftr/web": minor
"@stufftr/render": patch
---

An open manifest (`<str-dashboard menu>`) has the "⋯" menu every post has: beside "Edit" and "Copy JSON" also its address, raw data, Embed / Share and Delete. `DashboardMessages` loses `copyJson`, `copied`, `copyFailed` and `edit`: set them in the new `menuMessages` (`PostMenuMessages`: `copyManifest`, `copied`, `copyFailed`, `edit`). Every post's menu has "Edit", not only one shown with `editable`; `hideParts: ["edit"]` or `no-edit` around it leaves it out. Somebody else's manifest shown as a post opens in the manifest editor, as the reader's extension of it, no longer in the form for suggesting changes.
