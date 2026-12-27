---
"@stufftr/render": patch
"@stufftr/web": patch
"@stufftr/cdn": patch
---

The app menu (`StrAppNav`, `<str-app-nav>`) keeps manifests the reader adds: "Add to the menu" on one found in "New", "Remove from the menu" on an added one. `added` holds their addresses; keep it with `persist`. A menu of your own can use the same from `@stufftr/render/addedPages`, without any UI. A list of published manifests is drawn with their name and description in every app, where it showed an error before.
