---
"@stufftr/core": patch
"@stufftr/ui": patch
"@stufftr/local": patch
"@stufftr/ai": patch
"@stufftr/chat": patch
"@stufftr/chat-marmot": patch
"@stufftr/calendar": patch
"@stufftr/posts": patch
"@stufftr/web": patch
"@stufftr/cdn": patch
---

A backup file: "On this device" and the question after signing out save what the browser keeps for an account (own posts, drafts with their photos, private chats, settings with their passwords and keys, the AI's key) in one file only its signer opens, and load it back without doubles. By itself: `<str-post-backup>`; a package adds its data with `registerBackupPart` of `@stufftr/local`.
