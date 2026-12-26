---
"@stufftr/chat-marmot": minor
---

Marmot chats use marmot-ts 0.10. Groups people have on their devices are moved over when the chat first opens, and apps on 0.9 and 0.10 can write to each other in one group. Files can now be opened however often the group changed since. A `storage` of your own must adapt: the function it returns also needs marmot-ts' database as its `database` (`Object.assign(named, { database: indexedDBDatabase({ prefix }) })`); `indexedDbMarmotStorage` and `memoryStorage` have it. Chats given up with `chat.forget(save)` on 0.10 can't be taken over by an app still on 0.9.
