---
"@stufftr/json-render-lit": minor
"@stufftr/manifest": patch
"@stufftr/plugin-group": minor
"@stufftr/render": patch
"@stufftr/web": minor
---

`visible` works on a group's fields, in the form and in the viewed post: `{ "$item": "guest", "eq": true }` reads the field's own row, `$state` the post. `checkManifest` warns about a condition that looks for a field of the same group at `/post/…`. New: `isShown` of `@stufftr/json-render-lit`, `hiddenInRow` of `@stufftr/web/row-visibility`.
