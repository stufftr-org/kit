---
"@stufftr/manifest": patch
"@stufftr/posts": patch
---

A checkbox or number published as a tag is read back as a boolean or number, not as text: a field shown only when a box is ticked, or below a price, shows in the viewed post, and editing the post shows the box ticked. New in `@stufftr/manifest/eventUpdates`: `parseScalar(field, text)`.
