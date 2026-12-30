---
"@stufftr/chat-marmot": minor
"@stufftr/chat": minor
---

Marmot chats open in another tab: "Use here" takes them over, in the list, in the chat and in "New chat", instead of an error after "Start" (#1007). While they start, what the user does waits; when they can't start, it says why. `chat.tab(transport)` for an app's own UI. `exclusive` of `marmotTransport` gets `start`, `stop` and `show`, and returns `takeOver` and `end` (`oneTab` does).
