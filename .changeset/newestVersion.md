---
"@stufftr/core": patch
"@stufftr/signer": patch
"@stufftr/local": patch
"@stufftr/chat": patch
"@stufftr/chat-marmot": patch
"@stufftr/render": patch
"@stufftr/posts": patch
"@stufftr/list": patch
"@stufftr/calendar": patch
"@stufftr/wiki": patch
"@stufftr/web": patch
"@stufftr/manifest": patch
"@stufftr/plugin-profile": patch
"@stufftr/plugin-wiki-entity": patch
---

Of two versions of an event from the same second, every place now takes the same one: the one with the lower id, as NIP-01 says. `newestOf`, `newestPerAddress` and `newestBy` in `@stufftr/core/helpers/compare` pick it.
