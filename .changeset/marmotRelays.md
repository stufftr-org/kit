---
"@stufftr/chat-marmot": patch
---

An invitation to a Marmot group can't make the app connect to an address on the user's device or network anymore: of a group's relays only public `wss://` ones are used, and the ones the app lists in `marmotTransport({ relays })`. A group with no other relays can't connect; sending in it says why.
