---
"@stufftr/list": patch
"@stufftr/local": patch
"@stufftr/plugins": patch
"@stufftr/posts": patch
"@stufftr/web": patch
"@stufftr/cdn": patch
---

Lists only the user sees, or only a group: "Save" asks who sees a new list and shows it beside each. Private lists are kept unsigned in the user's own space and sync between their devices when sync is on. Feeds take `from` (`private`, `community`, `nostr`): what private and group lists name. The app menu (`StrAppNav`) shows saved manifests and those shared in groups, with "Save for me" and "Remove", unless `saved` is false.
