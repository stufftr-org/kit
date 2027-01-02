---
"@stufftr/chat-concord": patch
---

A large Concord community doesn't freeze the page at every start: what was read from relays stays on the device (`history` of `concordTransport`, `indexedDbConcordHistory` of `/browser`; `/register` sets it), and the first reading takes about half the time.
