---
"@stufftr/chat": patch
"@stufftr/cdn": patch
---

A link to a person (`<app>#chat=npub1…`) says who it is while nobody is signed in, and opens the chat with them afterwards. "Copy chat link" in a person's details and the user's own link with a QR code in "New chat"; `personChatLink(pubkey)`, and `setChatAddress(address)` for an app that keeps the open chat in its address without `keepChatInAddress`.
