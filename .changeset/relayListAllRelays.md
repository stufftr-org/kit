---
"@stufftr/signer": patch
"@stufftr/chat": patch
"@stufftr/local": patch
---

A user's relay list is taken from the newest one all relays have. Before, the first answer counted until the page was reloaded, also when it was an old list, so posts could go to relays the user had left. New: `pageSigner()` and `pageSignerEncrypts()`, the page's signer with the shape accounts, chats and keepers take.
