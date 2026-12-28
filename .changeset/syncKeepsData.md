---
"@stufftr/local": patch
"@stufftr/cdn": patch
---

Sync loses nothing when the browser ends its worker (it opens again by itself), and synced drafts and settings show while it connects. Turning it off keeps them at any moment. Without `SharedWorker` a second tab says that another one syncs, and takes over when that closes.
