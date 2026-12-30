---
"@stufftr/chat": minor
"@stufftr/cdn": patch
"@stufftr/chat-marmot": patch
---

First messages and Marmot invitations of people the user doesn't follow or chat with are requests: folded under "Requests" in the chat list, with Accept and Decline, muted until the user unmutes it in its "⋯" menu; then each request notifies and counts once. A notification of an invitation (`notifyMessages`, `showNotifications`) has no `message`, but `conversation.invitedBy`: an own `title` or `text` that reads `message` must allow for that. `chat.list()` no longer has them: an app with its own UI shows `chat.requests()`, and answers with `chat.accept(id)` and `chat.decline(id)`. An app's own transport can set `fromAnyone`. After joining a Marmot group, messages that were written before are no longer missing.
