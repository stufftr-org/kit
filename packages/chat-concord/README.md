# @stufftr/chat-concord

[Concord](https://github.com/concord-protocol/concord) communities as a transport of
[`@stufftr/chat`](../chat/README.md): channels, end-to-end encrypted with keys all members hold, over
Nostr relays. Built on [@applesauce/concord](https://jsr.io/@applesauce/concord), pinned exactly.

**Experimental, and in progress (#539).** The user can join a community from an invite link, read, write,
react, edit, delete, reply in threads, send files, and leave; found a community and run it: invite links, name
and description, channels, roles and bans. Someone else's messages can be removed. A channel can be private, or let only some write.

```ts
import { concordTransport } from '@stufftr/chat-concord';
import {
  browserPictures,
  indexedDbConcordHistory,
  indexedDbConcordStorage,
} from '@stufftr/chat-concord/browser';

const concord = concordTransport({
  storage: indexedDbConcordStorage,
  history: indexedDbConcordHistory,
  pictures: browserPictures,
});
createChat({ signer, transports: [concord] });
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
  join or write. A private channel lists who may read it, or none in a community on the older roles.
- `chat.leave` leaves the **whole community**, not one channel. When the user leaves it in another app, its
  channels go from this device too.
- What a moderator removed, or a banned person wrote, stays on the device if it was read before, but
  hidden with the reason. Whether someone may remove a message is checked against the community's roles.
- A community's picture is an encrypted file: it is downloaded once, and a small copy stays on the device,
  encrypted like the memberships there. The chat's own list keeps it too. Without `pictures` none show.
- A forum post shows its title above the text.
- When a moderator removes or bans the user, the community goes from their device with its messages, and from
  their list. A notice says so until they close it, and whether a new invite link lets them in again (not after a
  ban). As that can't be undone, only a removal counts that is newer than the membership and that still stands a
  few seconds later. On the older roles only a ban or new keys tell.
- A private channel the user was taken out of stays readable, and says so.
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
`chat.preview` tells nobody that the link was read, apart from the relays asked: those the link names
(`transport.inviteRelays(link)`), or only the ones given as its third argument.

A page can show a community by its id or an invite link: `StrChat`'s `community`
([README of `@stufftr/chat`](../chat/README.md#a-community-on-a-page)).

## Running a community

"New chat" founds one. With `./register`, the chat's Details show more to those whose roles allow it: invite
links to make, copy and withdraw, the name, description and picture, new channels (community), the name and
topic, "Who can read and write", "Delete channel" (channel), "Remove for everyone" and "Ban author" (someone else's message), and a person's roles, "Remove from
community" and "Ban" (person). "Banned people" (community) lifts bans. Without it, `registerConcordSections(messages?)` from `@stufftr/chat-concord/sections` adds them, in
other words if given. An open panel follows the user's roles.

From code:

```ts
import { managerOf } from '@stufftr/chat-concord';

const manager = managerOf(chat.pubkey); // while the account's chat is open
const first = await manager.create('Bakers', 'Bread'); // its first channel, a conversation
manager.rights(community); // { invite, edit, channels }: what the user may do, by their roles
await manager.invite(community, 'Friends'); // a link; `invites` lists the user's own, `withdraw` ends one, also for who may not invite anymore
await manager.edit(community, { title: 'Millers' });
await manager.setPicture(community, file); // a PNG, JPEG, WebP or GIF; `undefined` takes it away
await manager.addChannel(community, 'flour', { isPrivate: true }); // its conversation's id
manager.access(community, channel); // { isPrivate, isRestricted, mayChange, guests }: who may read and write
await manager.setAccess(community, channel, { isPrivate: true, isRestricted: false, guests }); // roles and members
await manager.editChannel(community, channel, { title: 'rye', about: 'All about rye' });
await manager.deleteChannel(community, channel); // for everyone, and for good

manager.person(community, pubkey); // { isBanned, mayRemove, mayBan, endingBans, roles }: what the user may do about them
await manager.setRole(community, pubkey, 'moderator', true, 'Moderator'); // makes the role if there is none
await manager.kick(community, pubkey);
await manager.ban(community, pubkey, { newKeys: true }); // `unban` lifts it, `banned` lists all
```

Each change checks the user's rights when it runs, and returns an error if they are gone.

### New and older roles

- A community founded here starts on Concord's newer roles (Roles v2, CORD-04 §2). That is one change right after
  it is made: it happens or it doesn't. Until it did, the community works with the older roles, and the switch
  is tried again before the next change and after a start.
- A community from elsewhere stays on the roles it has; this package never switches it.
  `manager.hasNewRoles(community)` tells. On the older roles every channel made here is open to all, and "Who can read
  and write" says why that can't be changed.

### Who may read and write

- **Private:** only the owner and the roles and members let in read a channel. The others can see that there is one,
  but not its name. Who is taken out gets no new keys, and keeps what they read.
- **Only some write:** the others read and react, e.g. in a channel for news.
- **Not both at once:** the library (0.4.0) can't write in a private channel in which only some may write. One made in
  another app shows, but sending there fails and says so.
- When another app lets the user write in such a channel, this one may only notice after a new start: the library
  (0.4.0) doesn't take the key while it runs. Changed here, it works right away.

### Roles, removing and banning

- Two ready-made roles: **Moderator** removes messages, removes and bans people, and can give roles below their
  own (banning takes the person's roles, so Concord asks for that right). **Admin** can do everything but remove
  the owner. A role with the same rights made in another app counts as the same; others show, but aren't
  changed here. Someone can only change people and roles that rank below them.
- **When an admin or moderator loses their role**, by a change of roles, removing or a ban, their bans stay. On the
  new roles whoever takes it seals what was decided with it (CORD-04 §9), so roles they gave stay too. On the older ones
  the bans are signed again first, in one change: if that fails, the role isn't taken. Roles they gave end there. Bans
  that the user has no right to make would end: `endingBans` lists them, and the panel asks first.
- **Removing** takes the roles and the membership. The person has the keys, so they can still read, on the older
  roles also write, and come back with an invite link.
- **Banning** hides what the person writes, in every app. Without `newKeys` they can still read.
- **With `newKeys`** all other members get new keys, so the person can't read anything new. The invite links made
  before are retired: the library always marks such a change with `sever` (CORD-06 §3). The user's own links are
  withdrawn right away, those of others once their app sees the change; an app that doesn't follow `sever`
  may keep its links working. The panel suggests new keys unless the community has a public invite link.
  If the new keys fail, the person stays banned, and `ban` can be called again.

Invite links lead to a public Concord app (`https://vectorapp.io/invite/…`). An app that opens such links itself
names its address: `setInviteBase('https://chat.example.com')` of `@stufftr/chat-concord/register`, before the first chat,
or `concordTransport({ inviteBase })`. To open one, it takes the link out of the address, as the part after `#` is a secret, and
gives it to `openLink(link)` of `<str-chat-new no-button>` (`@stufftr/chat/web`), which shows where it leads.

## Where the keys are

- The user's community list, with the keys, is on relays, encrypted to the user (kind 33302). The
  library publishes it when they join or leave.
- The device keeps a copy, so the communities open without waiting for relays. Every value in it is
  encrypted with a random key, which is kept encrypted to the user (NIP-44): the signer opens it once per
  page load. Someone without a community isn't asked.
  It never leaves the device: `communityKeys` of `@stufftr/chat`'s `CHAT_CONTRACT` (at most `device`,
  a `secret`). `forgetChat` removes it.
- What the library read from relays (members, roles, messages) is kept too, so a community opens without
  being read again: an IndexedDB database per community (`stufftr-concord-history:…`,
  `indexedDbConcordHistory` of `/browser`, the `history` option of `concordTransport`). Like the messages
  `@stufftr/chat` keeps, it isn't encrypted; the keys aren't in it. It is emptied when the user leaves the
  community, and removed by `forgetChat`. Whoever is in the community can read all of it from the relays
  again, so signing out doesn't ask about it, and the user's sync doesn't take it.

## Joining a large community
The community opens as soon as its channels are known. Members and messages follow, and the join is
announced after them; if that fails, it is tried once more. Measured with 400 members and 200 messages on
a relay that answers at once: open after 1 s, the first message after 9 s. The time grows faster than the
number of members, inside the library. Signatures found valid are remembered while the page is open
(`src/signatures.ts`), as the library checks each one 5 to 10 times.

## Limits

- After a while away, about the last 1000 events of a channel are read.
- The preview of an invite link doesn't show the community's picture yet.
- The media servers a community names are used for its picture, not for files in messages.
- A file has no name: other Concord apps send none.
- A forum looks like any other channel, and a new post can't have a title. Posts of old clients (kind 11) aren't
  read.
- If the user was removed while this device was off, and another device already took the community off their
  list, this one can't tell that from leaving: it deletes it without the notice.
- The library ignores a relay in an invite link when its address is a name and an ending of more than
  6 letters, e.g. `wss://nostr.digital`.

The key derivations are tested against the spec's vectors (CORD-02, Appendix A.6), ported from
[quartz](https://github.com/vitorpamplona/quartz) (MIT).
