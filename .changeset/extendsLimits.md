---
"@stufftr/manifest": patch
"@stufftr/web": patch
---

A manifest's `extends` may have 10 levels and 32 parents in all; more isn't loaded (`extends-too-deep`, `extends-too-many`). A parent that several share is fetched once.
