---
"@stufftr/chat": patch
"@stufftr/cdn": patch
---

`<str-chat-new invites>` opens a link to a person too (`<app>#chat=npub1…`): the chat with them, else "New chat" with them picked, and who it is while nobody is signed in. For an app made of a manifest, whose `StrChat` starts no chat by itself; it can call `setChatAddress` now
