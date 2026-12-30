---
"@stufftr/local": patch
"@stufftr/chat": patch
---

A group's private posts, history and read marks go on in a new storage when the relay between the members is full, and the older ones stay readable. A chat's Details have "Shared storage": a code that is the same for each member, the size, and the relays with their status. They work again after the browser ended the database's worker in the background. New in `@stufftr/local`: `details` and `onDetails` of a storage's rows, `refusedBy`, and `/web/storage-details`.
