---
"@stufftr/ai": patch
"@stufftr/wiki": patch
"@stufftr/web": patch
"@stufftr/posts": patch
"@stufftr/local": patch
"@stufftr/core": patch
"@stufftr/cdn": patch
---

"Enhance with AI" on wiki pages, in apps with `@stufftr/ai/web`: takes what other people's versions have, and the AI's suggestions for missing and thin texts, each ticked by the user. `<str-ai-fill>` has `improve` for it.

Posts an AI filled in parts of are published with the label `ai-draft` (NIP-32, namespace `stufftr.ai`) and shown as "Drafted with AI, checked by the author": `aiDraft` of `StrPost` and `publishPost`, `isAiDraft(event)` of `@stufftr/core/nostr/aiDraft`.
