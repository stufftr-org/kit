---
"@stufftr/chat": minor
"@stufftr/local": minor
"@stufftr/cdn": minor
---

Chats keep each sort of their data where the user wants it, for all chats or one: messages, drafts, read marks, names, options, keys. Messages stay on the device unless the user, or the app's preset, says otherwise. A member can keep theirs out of the history a group shares. Messages deleted for oneself stay deleted on the other devices.

After signing out the chats no longer move to the user's sync without asking: `leaveChat(pubkey)` asks (`<str-chat-leave>`). `pageChat` does so when messages would be lost; an app that called `saveChat` itself calls `leaveChat`.
