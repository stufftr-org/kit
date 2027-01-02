---
"@stufftr/local": patch
"@stufftr/chat": patch
---

After a member is removed, a group's private storage is copied to the new key by one app, that of the member who removed them, and not by every member's at once: a relay counted each copy, so the storage's limit filled faster the more members were online.
The others copy what is still missing after about a minute.
A key provider of your own says with `isMine(secret)` who made a key; without it nothing changes.
