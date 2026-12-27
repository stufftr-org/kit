---
"@stufftr/ai": patch
"@stufftr/web": patch
"@stufftr/cdn": patch
"@stufftr/plugin-hashtag": patch
---

"Fill with AI" works without a key too: copy the prompt to any AI and paste its answer. An image chosen there can be kept as the form's picture, a time the AI reads switches an event to "Timed", links are listed with the artist they belong to, and what wasn't found (e.g. a place) is said. `openComposerItem` opens it from the app's own button, with a text and an image. A hashtag field can have its own input and still take the hashtags of a text: `extractFrom`.

`aiSyncPart` and `keepAiKeysIn` of `@stufftr/ai/browser` sync the AI keys and the AI picked between the user's devices, without a store of the app's own.
