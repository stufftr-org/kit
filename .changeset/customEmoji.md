---
"@stufftr/chat": patch
"@stufftr/core": patch
"@stufftr/posts": patch
"@stufftr/plugin-markdown": patch
"@stufftr/ui": patch
"@stufftr/cdn": patch
---

Custom emoji (NIP-30) in public chats: the user's own (kind 10030 and the sets on it) after a colon, in the picker and as reactions, shown as pictures in messages. Private chats show the shortcode only. New: `customEmojiIn`, `splitCustomEmoji` and `customEmojiTags` (`@stufftr/core/nostr/customEmoji`), `customEmojiOf` (`@stufftr/posts`), `custom` on `<str-emoji-picker>`, `<str-emoji-button>` and `findEmoji`, `emoji` for `renderMarkdown`.
