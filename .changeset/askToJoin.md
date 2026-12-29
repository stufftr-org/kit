---
"@stufftr/chat": minor
"@stufftr/chat-marmot": minor
"@stufftr/plugin-profile": minor
"@stufftr/cdn": minor
---

"Ask to join" for a public page (`<str-ask-to-join>`, `StrAskToJoin`): it sends a group's admins a private message, after showing it, and never sends by itself. In the admin's chat the request has "Add" and "Decline"; after "Add" the admin may follow the person and put them on the page's public list.

`chat.canBeAdded()` says whether others can add the user to a private group now, and publishes the key package it takes. `addPersonToList` of `@stufftr/plugin-profile` adds someone to the user's follow list or a list of people.
