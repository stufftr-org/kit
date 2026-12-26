---
"@stufftr/web": patch
---

`<str-post>` given `.manifest` and `mode` together (before it is drawn) draws that manifest: it could draw the kind 1 note instead when the note's code loaded after the manifest was registered.
