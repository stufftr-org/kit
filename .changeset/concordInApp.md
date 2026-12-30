---
"@stufftr/chat": patch
"@stufftr/chat-concord": patch
"@stufftr/cdn": patch
---

`StrChat` opens channels of Concord communities (`concord:<community>:<channel>`), so they open in an app made of a manifest. An app that opens invite links itself names its address with `setInviteBase(address)`, and gives such a link to `openLink(link)` of `<str-chat-new>`, which shows where it leads.
