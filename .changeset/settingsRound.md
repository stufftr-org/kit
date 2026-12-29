---
"@stufftr/map": minor
"@stufftr/local": patch
"@stufftr/posts": patch
"@stufftr/web": patch
---

Map settings show a key that a sync brings later, and saving changes only what the user changed. `followMapSettings(listener)` replaces `currentMapSettings()`, and `saveMapSettings(change)` takes only the changes.

The menu names a manifest's draft as soon as it is known. Drafts in the outbox have the short preview lists show, and a post opens from it to edit or publish.
