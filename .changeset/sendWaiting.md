---
"@stufftr/local": patch
"@stufftr/plugin-media": patch
"@stufftr/web": patch
---

Posts that wait for Wi-Fi or their time are sent on every page that shows a post, not only on one with a form or the queue. An app that sends them itself turns it off with `setComposerDefaults({ sendWaiting: false })`.
