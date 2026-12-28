---
"@stufftr/local": patch
"@stufftr/chat": patch
---

Sync sends a changed draft or setting once it settles (`settleMs`, default 5 s) and not when nothing changed, so Evolu's relay fills up much slower. Before it is full (`maxBytes`, default 100,000), what syncs moves to a fresh storage and the user's other devices follow; storages from before move at the update. Choosing another account in the signer and back keeps read marks, and an answer counts as reading what came before it.
