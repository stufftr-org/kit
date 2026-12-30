---
"@stufftr/chat": minor
---

Blocking a person: "Block" in a message's menu and in a person's details hides everything they send, in every chat (`chat.block`, `chat.isBlocked`). They go on the user's Nostr mute list, so other apps hide them too. It takes the place of "Hide <name>" in public channels: an app that translates the texts gives `block`, `unblock` and `blocked` instead of `hidePerson`. An app that calls `createChat` itself passes `muteList: muteList(signer)`.
