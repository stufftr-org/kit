---
"@stufftr/web": patch
"@stufftr/render": patch
"@stufftr/manifest": patch
"@stufftr/article": patch
"@stufftr/calendar": patch
"@stufftr/plugins": patch
"@stufftr/plugin-stars": patch
"@stufftr/cdn": patch
---

A list can show its posts as previews in boxes of any size: `itemHeight` and `itemWidth` of `StrFeed` and `StrAgenda`. A post type says what comes first with `preview` (field ids) of its `StrPost`; what doesn't fit is left out, and a press opens the post in full. A field's `formatValue` gets the field too, so stars out of ten read "8/10".
