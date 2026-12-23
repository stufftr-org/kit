# @stufftr/chat-concord

[Concord](https://github.com/concord-protocol/concord) communities as a transport of
[`@stufftr/chat`](../chat/README.md): channels, end-to-end encrypted with keys all members hold, over
Nostr relays. Built on [@applesauce/concord](https://jsr.io/@applesauce/concord), pinned exactly.

**Experimental, and in progress (#539).** The user can join a community from an invite link, read, write,
react, edit, delete, reply in threads, send files, and leave; found a community and run it: invite links, name
and description, channels. Someone else's messages can be removed. Roles, bans and
private channels follow.

```ts
import { concordTransport } from '@stufftr/chat-concord';
import { indexedDbConcordStorage } from '@stufftr/chat-concord/browser';

createChat({ signer, transports: [concordTransport({ storage: indexedDbConcordStorage })] });
```

Or `import '@stufftr/chat-concord/register'` adds it to the page's chats (`accountChat`, the chat elements);
its code loads with the first chat, and "On this device" lists what it keeps (id `concord`).

`@applesauce/concord` is on JSR. A project that installs this package needs this line in its `.npmrc`:

```
@jsr:registry=https://npm.jsr.io
```

- Every channel the user can read is a conversation, `concord:<community>:<channel>`.
- `level` is `basic`: end-to-end encrypted, but who gets a community's key can read its messages since
  the last change of keys.
- A public channel's `members` are the community's, as far as known: Concord adds people once they
  join or write. A private channel lists none.
- `chat.leave` leaves the **whole community**, not one channel. When the user leaves it in another app, its
  channels go from this device too.
- What a moderator removed, or a banned person wrote, stays on the device if it was read before, but
  hidden with the reason. Whether someone may remove a message is checked against the community's roles.
- A user who was removed can still read what is on the device, and sees that they are no longer in it.
- A deleted channel stays readable, and says that it was deleted.
- Files are encrypted with a key of their own (AES-GCM), which travels in the message, as in other Concord
  apps. They go to the user's media servers.
- A message gets its time, and so its id, when it goes out: `chat.send` returns it as sent.
- Messages that expire (CORD-08) disappear as in other chats.

## Invite links

```ts
const invite = await chat.preview('concord', link); // title, about, and `joined` if the user is in it
const joined = await chat.open('concord', link); // joins: only after the user's click
```

The part of a link after `#` opens the community's keys. It is in no conversation id, log or error text.
`chat.preview` tells nobody that the link was read, apart from the relays asked.

## Running a community

"New chat" founds one. With `./register`, the chat's Details show more to those whose roles allow it: invite
links to make, copy and withdraw, the name and description, new channels (community), "Delete channel"
(channel), and "Remove for everyone" (someone else's message). Without it, `registerConcordSections(messages?)` from `@stufftr/chat-concord/sections` adds them, in
other words if given. An open panel follows the user's roles.

From code:

```ts
import { managerOf } from '@stufftr/chat-concord';

const manager = managerOf(chat.pubkey); // while the account's chat is open
const first = await manager.create('Bakers', 'Bread'); // its first channel, a conversation
manager.rights(community); // { invite, edit, channels }: what the user may do, by their roles
await manager.invite(community, 'Friends'); // a link; `invites` lists the user's own, `withdraw` ends one
await manager.edit(community, { title: 'Millers' });
await manager.addChannel(community, 'flour'); // its conversation's id
await manager.deleteChannel(community, channel); // for everyone, and for good
```

Each change checks the user's rights when it runs, and returns an error if they are gone.

Invite links lead to a public Concord app (`https://vectorapp.io/invite/…`). An app that opens such links itself
names its address: `concordTransport({ inviteBase: 'https://chat.example.com' })`.

## Where the keys are

- The user's community list, with the keys, is on relays, encrypted to the user (kind 33302). The
  library publishes it when they join or leave.
- The device keeps a copy, so the communities open without waiting for relays. Every value in it is
  encrypted with a random key, which is kept encrypted to the user (NIP-44): the signer opens it once per
  page load. Someone without a community isn't asked.
- What the library reads from relays stays in memory and is read again after a reload. The messages
  themselves are kept by `@stufftr/chat`, as for every transport.

## Limits

- After a while away, about the last 1000 events of a channel are read.
- A community's picture isn't shown yet: it is an encrypted file.
- The media servers a community names aren't used for uploads.
- A file has no name: other Concord apps send none.
- The title of a forum post isn't shown, only its text.
- If the user was removed while this device was off, and another device already took the community off their
  list, this one can't tell that from leaving, and deletes it.
- The library ignores a relay in an invite link when its address is a name and an ending of more than
  6 letters, e.g. `wss://nostr.digital`.

The key derivations are tested against the spec's vectors (CORD-02, Appendix A.6), ported from
[quartz](https://github.com/vitorpamplona/quartz) (MIT).
