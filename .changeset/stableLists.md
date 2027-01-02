---
"@stufftr/react": patch
---

`useNostrEvents` no longer loads without end with its default `kinds` or with lists written inline: it compares lists by what is in them.
