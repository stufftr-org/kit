---
"@stufftr/core": patch
"@stufftr/calendar": patch
"@stufftr/chat": patch
"@stufftr/embed": patch
"@stufftr/manifest": patch
"@stufftr/map": patch
"@stufftr/nsite": patch
"@stufftr/plugin-links": patch
"@stufftr/plugin-media": patch
"@stufftr/plugin-profile": patch
"@stufftr/plugin-reference": patch
"@stufftr/plugin-wiki-entity": patch
"@stufftr/pwa": patch
"@stufftr/web": patch
"@stufftr/wiki": patch
---

What counts as a web address, and when two links are the same, is decided in one place: `@stufftr/core/helpers/url` (it replaces `helpers/webUrl`). `https://X.com/a/` and `https://x.com/a` are the same link everywhere, links in a text end before the sentence's punctuation, and links and pictures from posts are only used when they are web addresses.
