---
"@stufftr/chat": minor
"@stufftr/chat-concord": minor
"@stufftr/web": minor
"@stufftr/cdn": minor
---

`StrChat` and `<str-chat>` show a community on a page: `community` takes its id (`concord:<id>`) or an invite link, `channel` one channel of it. Members see its channels at once; with a link others see what it leads to and can join, by their own click. From a manifest, the link's relays are asked about first, as a page's other relays are.

`ChatFilter` takes a `community`. A transport can name an invite link's relays (`inviteRelays`), and `chat.preview` can read it from given relays only.
