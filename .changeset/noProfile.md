---
"@stufftr/signer": patch
"@stufftr/chat": patch
---

People without a profile are looked up once in 10 minutes, not again with every message of a chat (`fetchProfile`, `{ again: true }` asks anyway). `fetchEvents` has `onAnswered(relay)`.
