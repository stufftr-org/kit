# @stufftr/chat-concord

[Concord](https://github.com/concord-protocol/concord) communities as a transport of
[`@stufftr/chat`](../chat/README.md): channels, end-to-end encrypted with keys all members hold, over
Nostr relays. Built on [@applesauce/concord](https://jsr.io/@applesauce/concord), pinned exactly.

**Experimental, and in progress (#539).** It reads the communities the user joined in another app, and
leaves them. Joining, sending, files, replies in threads and creating communities follow.

```ts
import { concordTransport } from '@stufftr/chat-concord';
import { indexedDbConcordStorage } from '@stufftr/chat-concord/browser';

createChat({ signer, transports: [concordTransport({ storage: indexedDbConcordStorage })] });
```

`@applesauce/concord` is on JSR. A project that installs this package needs this line in its `.npmrc`:

```
@jsr:registry=https://npm.jsr.io
```

- Every channel the user can read is a conversation, `concord:<community>:<channel>`.
- `level` is `basic`: end-to-end encrypted, but who gets a community's key can read its messages since
  the last change of keys.
- A public channel's `members` are the community's, as far as known: Concord adds people once they
  join or write. A private channel lists none.
- `chat.leave` leaves the **whole community**, not one channel.
- Messages that expire (CORD-08) disappear as in other chats.

## Where the keys are

- The user's community list, with the keys, is on relays, encrypted to the user (kind 33302). The
  library publishes it when they join or leave.
- The device keeps a copy, so the communities open without waiting for relays. Every value in it is
  encrypted with a random key, which is kept encrypted to the user (NIP-44): the signer opens it once per
  page load.
- What the library reads from relays stays in memory and is read again after a reload. The messages
  themselves are kept by `@stufftr/chat`, as for every transport.

## Limits

- After leaving, the community's other channels stay in the list until the chat can remove them (#539).
- A message a moderator deletes stays visible if it was already read here (#539).
- The library ignores a relay in an invite link when its address is a name and an ending of more than
  6 letters, e.g. `wss://nostr.digital`.

The key derivations are tested against the spec's vectors (CORD-02, Appendix A.6), ported from
[quartz](https://github.com/vitorpamplona/quartz) (MIT).
