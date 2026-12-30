---
"@stufftr/ui": patch
"@stufftr/render": patch
"@stufftr/web": patch
"@stufftr/manifest": patch
"@stufftr/list": patch
"@stufftr/chat": patch
"@stufftr/cdn": patch
---

An app whose menu lists a page's sections leaves out the page's own menu (`noNav` of `StrDashboard`, `no-nav`). `StrListView` with the `address` of the reader's own list shows it before it is made, called `label`, and adding to it makes it; lists on the page load again after such a change. `customizeBelow` of `StrThemeEditor` opens the full editor under the switch. `<str-chat-new invites>` opens an invite link the page was opened with. A filter takes `#P`, whose post a comment is on, from a Nostr list.
