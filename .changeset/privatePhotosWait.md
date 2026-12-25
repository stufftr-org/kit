---
"@stufftr/core": minor
"@stufftr/local": minor
"@stufftr/posts": minor
"@stufftr/signer": minor
"@stufftr/web": minor
---

A post for a private space can wait for Wi-Fi with its photos: it stays in the outbox until the space is open, then its photos upload encrypted and it goes to the space, never to relays. The warning about photos anyone can open has a button that asks the file's server to delete one and takes it out of the post. New: `deleteFile` and `canAskToDelete` in `@stufftr/signer`, `blossomDeleteAuth` in `@stufftr/core`, `outboxConditions` in `@stufftr/local/browser`, `spaceSender` and `openSpaceIds` in `@stufftr/local/private`, `withoutFile` and `queuePost`'s `space` in `@stufftr/posts`. In `@stufftr/web` the text `messages.unencryptedFiles` is now a group (`UnencryptedFilesMessages`): an app that overrides the warning sets `messages.unencryptedFiles.warning`, with the group's other texts.
