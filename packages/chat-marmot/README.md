# @stufftr/chat-marmot

The Marmot transport of [`@stufftr/chat`](../chat/README.md): private chats and groups with MLS
encryption over Nostr relays, built on [marmot-ts](https://github.com/marmot-protocol/marmot-ts).

**Experimental.** marmot-ts is alpha software: its next versions may change how groups are kept.
Groups kept with marmot-ts 0.9 are moved to 0.10's database when the chat first opens; one that can't
be read stays where it was, for a later version to try.

```bash
npm install @stufftr/chat-marmot
```

```ts
import '@stufftr/chat-marmot/register'; // the page's chats use it; loads with the first chat
```

Or add it to a chat of your own:

```ts
import { marmotTransport } from '@stufftr/chat-marmot';
import { indexedDbMarmotStorage, oneTab } from '@stufftr/chat-marmot/browser';

marmotTransport({ storage: indexedDbMarmotStorage, exclusive: oneTab });
```

`storage` gives an account's `MarmotStorage`: a function that returns a key-value store per name, with
marmot-ts' own database as its `database`
([its adapters](https://github.com/marmot-protocol/marmot-ts/blob/master/docs/client/storage.md)).
Without it groups are kept in memory, for tests.

- Members are Nostr accounts. Each of their devices has keys of its own, kept on the device: without
  them its chats can't be read. Others see one person, whichever device they write from.
- When the chat opens, it publishes what others need to write to the user first: a key package, and
  their inbox relays (kind 10050) if they have none. `reachable: false` leaves that out.
  `chat.canBeAdded()` does it at once and says whether others can add the user.
- A new chat is on the devices its people have then (the last 5 of each). A device set up later asks the
  others (`chat.devices`), and the user compares a code there. Any site that can sign as the user could
  ask, so it's never added without that. The request expires after a day (NIP-40), so relays drop it
  and the other devices don't decrypt it once it's old.
- Is none of a person's other devices left, an admin adds them again (`chat.invite` with their pubkey,
  "Add a person" in the chat's Details): their new devices join, those still in the chat stay as they are.
- `chat.forget()` takes this device out of its chats and deletes their keys. `chat.forget(save)` gives them
  to `save` first, for one other device to take over (`chat.unpack`); the device stays in its chats.
  An app still on marmot-ts 0.9 can't take over chats given up with 0.10: they wait for a newer one.
- An admin can remove a person, with all their devices. The group gets new keys, so they can't read what
  comes after; what they have stays on their devices until they delete it. Their app says that they are no
  longer in the chat. They can be added again. An admin can't remove another admin.
- Disappearing messages are a timer of the group (MLS group data `messageRetention`), set by its admins
  (both people in a chat of two) and applied to every message, older ones too.
- What the user's signer is asked: a kind 450 proof that a device key is the account's, signed
  once for the key package and once for each new chat (Marmot binds every group member's key to the
  account, and a new group's key is a new one, so the key package's proof can't serve it); a kind 13
  seal per device invited (the gift-wrapped invitation); the 30443 key package and 10050 inbox once. Messages themselves
  are signed with the device's keys, without the signer.
- A group's relays are chosen by whoever made it. Only public `wss://` ones are contacted, so an
  invitation can't make the app connect to the user's device or network. The `relays` the app lists are
  always contacted, also `ws://` or private ones: list a self-hosted relay there. A group with no other
  relays can't connect, and sending in it says so.
- `relays` and `mediaServers` are for new groups.
- People's keys and inboxes are looked up on `relays`, on the relays of their own list (NIP-65), and on White
  Noise's: accounts made in White Noise may have them only there. Those relays see whom the user looks up,
  for a NIP-17 chat too. Chats without this transport don't ask them.
- One tab at a time runs the groups (`exclusive`), as two would break them. The others say so in the chat list, in a chat
  and in "New chat", with "Use here": the tab in use finishes what it's sending, lets go and says so too, and the new
  one shows what the other received. `chat.tab('marmot')` is that for an app's own UI: `state()` and `takeOver()`.
  When the tab in use closes, another one goes on by itself. Couldn't the chats start, the same place says why.
- What comes in and the user's own changes of a group take turns: with marmot-ts 0.10 two admins' changes at
  the same moment could split a group, whose halves then couldn't read each other's messages (#949).

## Limits

- An invitation by somebody the user knows is joined automatically; others are
  [requests](../chat/README.md#requests). Of those, the title and the admins are known before joining,
  not the other members.
- A new device reads messages from when it was added. Older ones come from the user's sync or the group's
  [history](../chat/README.md#where-messages-are-kept), if the app has them.
- Where the user isn't an admin, an admin's app adds their later devices, once it's open. Other Marmot
  apps don't do that.
- After two admins changed a group at the same moment, each may see the other's change, e.g. another timer for
  disappearing messages, until the next one. Messages arrive on both sides.
- Apps on marmot-ts without this package refuse a second device of the same account.
- Groups of more than about 150 people are too big for relays.
