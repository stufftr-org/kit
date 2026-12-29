---
"@stufftr/chat": minor
"@stufftr/chat-marmot": minor
---

- An admin can remove somebody from a Marmot group: "Remove from the group" in the person's Details, `chat.remove(id, pubkey)`. A transport of your own says it can with `capabilities.remove` and has `remove`, and `deleteClosed` for what it keeps itself of a chat the user deletes.
- "Add people" in a group's Details finds people by name and adds several at once. Who can't be added yet is marked (`chat.canInvite`).
- A Marmot chat the user left or deleted, and was added to again without a reload, shows its messages again.
- The text `notPeople` is gone from `ChatMessages`: nothing shows it anymore.
