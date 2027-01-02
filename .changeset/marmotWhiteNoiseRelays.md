---
"@stufftr/chat": patch
"@stufftr/chat-marmot": patch
---

People whose relay list, inbox and Marmot keys are only on White Noise's relays are found, so a Marmot chat with them can be started. Who can't be added is told apart better: keys in an older format count as too old, and otherwise the app says that it found no keys that work with it. A chat transport can name relays where its users' inboxes are looked up too (`lookupRelays`)
