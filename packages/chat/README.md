# @stufftr/chat

<!-- #region intro -->
Private chats, groups and public channels on Nostr, for any app.
The main entry has no UI and no browser code; `/web` has the elements, `/react` their components.

```bash
npm install @stufftr/chat
```

| Transport | Protocol | Protection |
| --- | --- | --- |
| `marmot` | Marmot (MLS groups), **experimental**; from [`@stufftr/chat-marmot`](https://github.com/stufftr-org/kit/blob/main/packages/chat-marmot/README.md) | High: end-to-end encrypted, and old messages stay safe if a key leaks |
| `nip17` | NIP-17 private messages | Basic: end-to-end encrypted |
| `nip28` | NIP-28 public channels | Public: anyone can read |
| `nip29` | NIP-29 relay groups, on a public `wss://` relay | Public: the relay decides who reads |

```ts
import { createChat, nip17Transport, openConversation, textMessage } from '@stufftr/chat';

const chat = await createChat({ signer, transports: [nip17Transport()] });
const opened = await openConversation(chat, { members: ['npub1…'] });
if (opened.type === 'open') {
  await chat.send(opened.conversation.id, textMessage('Hello!'));
}
```

`signer` signs and encrypts as one account (`ChatSigner`: `getPublicKey`, `signEvent`, `nip44`).
<!-- #endregion intro -->

## The chat

- `list()`: every conversation with its last message and unread count.
  `messages(id)` are its events; `timeline(messages)` folds edits, reactions and deletions into what to show.
- `send(id, draft)`: drafts come from `textMessage`, `reaction`, `edit`, `deletion` and `typedMessage`.
  `retry` sends a failed one again.
- `requests()`: what people the user doesn't know want, not in `list()`; `accept(id)` and `decline(id)` answer it ([Requests](#requests)).
- `create(transport, { members, title })`, `open(transport, target)`, `invite`, `leave`.
  `canInvite(id, pubkeys)` says whom `invite` can add now.
  `remove(id, pubkey)` takes somebody out of a Marmot group, for its admins.
  `removeFromGroup(chat, id, pubkey, text)` also does so in a NIP-17 group, for any member: such a group is its members, so it goes on as a new chat of the others, and returns that. They read `text` there, the group's private space moves along (`keys.moveTo`), and the person removed isn't told. `movedTo(chat, conversation)` finds the new chat from the old one, where `<str-chat>` shows a note with "Open it" in the input's place, and the input only after "Write here anyway".
- `prepareFile` and `openFile` encrypt and decrypt files in private chats.
- `tab(transport)` says whether chats that one tab at a time can use (Marmot) are used here or in another tab, and takes them over (`takeOver()`).
- `devices` adds another device of the account to chats that are on each device (Marmot): `ask` there, `answer` here.
  `<str-chat-list>` shows both.
  `forget()` removes the chats from this device.
- `subscribe(listener)` hears every change.
  `locked()` is how many messages the signer hasn't decrypted yet, after the user refused; `unlock()` asks again.

### Requests

Anybody can write to the user or invite them. The first messages of a stranger (NIP-17) and a stranger's invitation (Marmot) are a request: folded under "Requests" above the chats.
Opened, it has Accept and Decline in place of the input.

- **Known** is whom the user follows, and who is in one of their private chats. `createChat({ knows: async (pubkey) => … })` decides otherwise than by the follow list.
- **Accept** makes it a chat; so does an answer, or starting a chat with these people. An invitation is only joined then: until that, the app doesn't connect to the group's relays.
- **Decline** hides the chat, with whatever comes in it later. Nobody is told. NIP-17 messages stay on the device, and show when the user starts that chat themselves. A Marmot invitation is thrown away.
- **Muted** as a chat can be, for a time or for good, in the "⋯" of "Requests"; until the user unmutes it, it is. Unmuted, each request notifies once and counts one until it's opened, however much they write.
  In code: `configure('requests', { muted: false })`. An invitation's notification has no `message`, but `conversation.invitedBy`.
- The answer is one of the chat's settings (`request`), so it holds on the user's other devices that sync them.

A blocked person has no requests, also one the user follows; the list's `blocked` filter shows their chat.
A chat from before the user had requests, in which only strangers wrote, is a request too.

**Disappearing messages.** `disappearing(id)` says how a chat's messages disappear and whether the user may change it; `setDisappearing(id, seconds)` changes it (0 is off, `DISAPPEAR_CHOICES` are the usual times).
Where the chat has a timer for everyone (`scope: 'chat'`, Marmot), its admins set it and it applies to older messages too.
Elsewhere (`'message'`: NIP-17, channels, relay groups) it's the user's own choice: what they send gets a NIP-40 `expiration` tag, and apps that don't support it may keep the message.
The chat removes what's due from the store and its history.
`expiresAt(message, conversation)` says when.

<!-- #region security -->
**Security.** A private chat uses the most secure transport everyone has.
When someone lacks it, the user decides (`choose` returns `needsChoice`): it never gets weaker silently.
`missing` says who, and `outdated` who of them only has to open their app again.
The elements then offer an invitation, whose text the user can change: sent as a private message (`sendPrivately(chat, people, draft)`), copied or shared.
It has a link to a chat with the user where [the app's address](#browser) is known (`personChatLink`).
Sent to one person, it stands in the NIP-17 chat with them, which offers to switch once they can use the secure one, each time it is opened.
`minSecurity` and `allowDowngrade` limit the choice, `setDefaultTransport` is the user's own default.
With the same people, a chat is continued on its transport; asking for another one (`openConversation` with `transport`, or picking it in New chat) starts that one beside it.

A channel of a community (`conversation.community`) is never "the chat with these people", whoever its members are: writing to someone opens a private chat with them, and only transports that can start one are offered (`capabilities.create`).

An invite link never joins by itself. `openConversation` returns `{ type: 'notJoined', transport, target }` for it, and the app calls `chat.open(transport, target)` once the user clicked. Where `minSecurity` asks for more than its transport gives, it's an error. `target` holds the link's secret: don't show, log or keep it.
`chat.preview(transport, target)` says what it leads to, without joining.
[examples/communities](https://github.com/stufftr-org/kit/tree/main/examples/communities) has a transport with all of this in one file.
<!-- #endregion security -->

A transport may change a message on the way (its time, so its id). `send` then returns it as it went out; the chat shows that one, and a reaction, edit or reply the user made meanwhile waits for the final id.
**The chats as entries of a menu.** `chatEntries(list, { messages, self, … })` turns the chat's list into plain data for a menu of your own (`MenuEntry` of `@stufftr/plugins/menu`): a row per chat, a community with its channels and threads as `children`, each with what its "⋯" menu offers (`chatActions`).
An entry's id is a chat's, or a thread's: `chatEntryTarget(id)` gives `{ conversation, thread? }`, `chatEntryId` makes one.
`chatMenuSource()` of `@stufftr/chat/browser` keeps them up to date and does what the user picks; it's what `<str-app-nav>` uses.

`pubkeysFromText(text)` reads the people a typed text names (hex keys, `npub`s, `nprofile`s, separated by spaces, commas or `+`; each person once), or undefined when something in it isn't a person; one person's pubkey is `toPubkey` of `@stufftr/signer`.

**Blocking a person.** `chat.block(pubkey, true)` hides everything they send, in every chat and transport, and `false` shows it again; `chat.isBlocked(pubkey)` says whether they are. Nothing stops them from sending.
They go on the user's mute list on Nostr (NIP-51, kind 10000), into its encrypted part, so other apps hide them too; `createChat` takes it as `muteList: muteList(signer)`, and `accountChat` does so by itself.
The chat with a blocked person leaves the list (`filter="blocked"` shows only those); opened, e.g. by finding them in "New chat", it offers to unblock them.
`<str-chat>` has it in a message's menu and in a person's details.

**Public channels.** The user can hide a message for themselves (`hide`, NIP-28), in the message's menu. What hides a person there only (`mute`) is still followed.
Reactions and deletions name only the message there, so the chat asks the relays for those of the messages it has.

**The user's own settings.** Each chat's `ChatSettings` (`settings(id)`, `configure(id, change)`; or `chatSettings` and `updateChatSettings` on a `SettingsStore`): read marker, mute (`muted`, or `mutedUntil` with `MUTE_CHOICES`; `isMuted(settings)` says if it is now), pinned, archived, a name of their own (`title`), the draft, and messages hidden (`hideMessages`) or pinned (`togglePinnedMessage`) for them only.
`nicknames()` and `setNickname(pubkey, name)` give people names only the user sees; `nameOf(pubkey, nicknames)` uses them, `profileNameOf(pubkey)` is the profile's own.
With sync they go to all the user's devices, or stay on this one: the user chooses for all chats, a protocol or one chat (`CHAT_STORES`, paths `chats/${protocol}/${chat}`; `chatRef(data, conversation?)` names one of them).
A chat's draft is a draft of the outbox, as a post's is (`createChat`'s `outbox`, the browser's in `accountChat`): its photos wait there until it is sent, it syncs unless the user keeps drafts of chats here, and another device says which files it doesn't have. `chat.settings(id)` has it as `draft` and `draftFiles`, `chat.configure` changes it.
`createDraftSync()` saves the draft as the user types, and `shouldApplySyncedDraft` says when a draft from another device may replace the text box (not while they type).

**Keyboard.** `stepMessage(entries, id, 'up' | 'down')` moves a highlight through the messages (`navigableEntries`); `actionForMessage(entry, context)` says whether Enter edits the message or replies.
`toggleSelected` and `joinSelectedText` keep a selection of messages and their text, for copying.

### What others decide

A message a moderator removed, or whose author was banned (`hidden` on the message), stays on this device but is collapsed with the reason; its text, pictures and links show only after "Show".
Until then it isn't in search, quotes, pins or media, and it's no unread one.
One this device never had isn't fetched.
The transport says which with `onHidden(conversation, reason, isHidden)`: `isHidden` is also asked about each message that comes later, until the transport calls it again for that reason, which also undoes it.
What is hidden notifies nobody.

A message its author deleted is really gone: the device keeps only that there was one, also when a copy of it comes again.

A group the user was removed from, a channel they lost access to, and a deleted channel (`closed`: `removed`, `noAccess`, `deleted`) stay readable, and nothing can be written. In a `readOnly` conversation only others write; the user can react.
"Delete from this device" in the menu (`chat.deleteClosed`) deletes the channel; when the user was removed, with the other channels of its community.
When the user leaves, the transport's `onLeft` deletes each conversation at once.
The same happens when a moderator removes them from a community (Concord). `<str-chat-notices>` then says so, and whether a new invite link lets them in again, until they close it (`chat.removals`).

### A community on a page

`<str-chat community="concord:<id>">`, or `StrChat`'s `community` in a manifest, shows a community to its members: its channels beside the open one, or with `channel="<id>"` only that one.
Both are ids, as names can change. Others read that they need an invite link.

`community` also takes an invite link. Who isn't in the community sees what it leads to, and Join; only their click joins.
**Everyone who sees the page can join**, so this is for open communities ([ADR-0014](../../adr/0014-no-secrets-in-manifests.md)). Withdraw the link to end that: the page then says that the invite wasn't found or was withdrawn.

- **From a manifest, the link's relays are asked about first**, as a manifest's other relays are ("On this device"). Until one is allowed, the page says that there is an invite, without the community's name. With `manifestRelays: false` they aren't read at all.
  Joining uses all of the community's relays.
  In HTML of your own, the link's relays are read at once.
- A member sees the community at once: the public part of the link (before `#`) is kept with the community's settings.
- Signed out, the page says to sign in.
- A channel opens when the reader picks it, or right after joining; none is marked as read by itself.

### Threads

Where the transport has them (`capabilities.threads`), a message can have a thread: replies under it that don't show in the channel (NIP-22, kind 1111).
A plain "Reply" quotes, as in every chat; "Reply in thread" opens the thread in the same view, and 💬 at a message shows how many replies its thread has.

The user is in the threads they started, wrote in, or joined with the thread's menu (`joinedThreads`, and `threads` of `chat.list()`).
Each keeps its own read marker and draft, and only these notify.
After leaving one, only writing in it again joins again.
Its "⋯" menu, the same in the open thread and in the list (`threadActions`), mutes it (its replies don't notify, the user stays in it), leaves or joins it, and shows the details of its first message.
This is kept with the chat's settings and tells nobody.

### Asking to join a group

`<str-ask-to-join admins="npub1…" group="Book club" list="30000:<pubkey>:friends">` on a public page asks a group's admins to be added.
The page gives the group's name for readers; it never has the group's id or members.

- Signed out, it says to sign in first.
- Its button makes sure that others can add the reader to a group (`chat.canBeAdded()`: with Marmot, a key package is published), then shows the message. Only Send sends it, to each of `admins`, as a NIP-17 message, which every private messages app shows.
  When the reader can't be added yet, the message says so.
- The message names the group and the page's address, without what follows `?` or `#`.
- In an admin's chat it has "Add to …" and "Decline". Several groups: the admin picks one; the one called as in the request is picked first.
  Declining tells nobody, and can be undone.
- After Add, the admin may follow the person, and put them on `list` when that list is the admin's own. Both are public, so neither is ticked. A list that isn't found on the admin's relays isn't changed.
- The page then says that the reader asked, and later that they were added.
- Who is in the group sees its chat there instead (`<str-chat>`).
  The reader's own app finds it among their groups: one called so, with one of `admins` as its admin; the name alone isn't enough, as anybody can give a group a name.
  Of several, the first in the chat list. The page isn't told, and nothing leaves the device. A group renamed in the chat isn't found until the page has the new name.
- An admin who has no such group sees "Start the group …": it makes one with that name, with only them in it. Where another of their devices may have it already, it says so.

In code: `askToJoin(chat, admins, joinRequest(request, text))`, `joinStateOf(chat, admins, group)`, `joinRequestOf(message)`, `groupsToAddTo(chat)`, `groupOfPage(chat, admins, group)`, `startGroupOfPage(chat, group)` and `acceptJoin(chat, message, groupId, text)`.
A request of somebody the admin doesn't know is among their [Requests](#requests), like every first message of a stranger. Adding them accepts the chat.

## Typed messages, actions and views

Messages can carry data other code reads.
Clients that don't know the type show the text.

```ts
import { typedMessage } from '@stufftr/chat';
import { registerAction } from '@stufftr/plugins/actions';
import { registerView } from '@stufftr/plugins/views';

await chat.send(id, typedMessage({ type: 'my-app/offer', data: { price: 20 } }, 'Offer: 20 €'));

// A view with a `message` target shows typed messages of that type
registerView({
  id: 'my-app/offer',
  target: { message: 'my-app/offer' },
  render: ({ data }: MessageViewContext) => offerElement(data),
});
// An action at the place `message-menu` (a `MessageAction`)
registerAction({
  id: 'accept',
  label: 'Accept',
  place: 'message-menu',
  types: ['my-app/offer'],
  minSecurity: 'basic', // not offered in public chats
  run: ({ reply }) => reply(typedMessage({ type: 'my-app/accepted', data: null }, 'Accepted')),
});
```

**The input's form.** What the input offers is a form like a post composer's manifest (`ChatForm`): the field `content` is the text box (`uiPlugin: 'markdown'` formats it), a `media` field adds photos and files (its label, default "Photo or file"), and every other field is a value to attach under +, each with its plugin's own input and config (`input`, e.g. a photo `quality`, `alt`, `accept`, or a place's `precision`).
`chatFormOf(plugins)` makes the usual form from a plugin list (a place is exact there, and any file type is taken); `formParts(form)` says what each field is, `parseChatForm(json)` reads one.
`viewPluginsOf(form, list?)` are the plugins whose views show in messages: the form's, `links` and `profile` (names, `@` mentions), or the app's list (`*`: all).

Photos and files wait in the draft until Send, shrunk to the user's quality, and go with the text: `withFiles(text, files)` makes one message where the transport's file messages are text messages (Marmot, channels), else the files and then the text (NIP-17: a file message holds one file).

An action applies to message `kinds`, `types` or `manifests` (none: to all).
An element it returns opens in a dialog until it fires `close`.
Field plugins' values (a rating, a place, a date…) are typed messages too.
`reshare(message)` sends one again for people who joined later.

## Private posts of a group

Every end-to-end encrypted chat with members has a private space: normal posts only its members read (`hasPrivateSpace(chat, conversation)`: Marmot groups, NIP-17 groups and one-to-one chats; not channels or relay groups, NIP-28 and NIP-29, whose messages others can read).

```ts
import { groupSpace } from '@stufftr/chat';
import { spaceRows } from '@stufftr/local/evolu';

const rows = await spaceRows(['wss://free.evoluhq.com']);
const space = groupSpace(chat, conversation.id, 'Our group', rows);
await space.start(); // an admin (any member in a NIP-17 group) makes the first keys, others ask for them
```

`<str-chat>` does this from its menu (see below); call it yourself for your own UI.
Composers then offer the space as a destination, and manifests run in it (`<str-dashboard>`'s `host: { space: { id: space.id(), name: 'Our group' } }`) keep their `community` values there, for its members ([keepers](../local/README.md#private-spaces)).
Keys travel in the group's own messages (`groupKeys`).
When someone leaves, an admin's app makes new ones and moves the posts.
Only keys an admin shared (any member, in a group without admins) are written with and handed out again: what someone else posts as keys can't become an admin's.
What an admin who left shared stays readable for those who have it, but isn't handed out again: members who join later can't read those generations.
Generation numbers others posted may move the next one's up, by at most 100.

A NIP-17 group has no admins and no group key ([#720](https://github.com/stufftr-org/kit/issues/720)): any member makes a random secret (not one derived from the members' npubs, which are public) and may change it.
If two members change it at once, they make the same generation; every member writes with the one made first, so they end with the same key.

**The group's manifest** ([guide](../../docs/guide/app-menu.md#a-group-s-own-manifest)) is in the same storage, so only members know it: a published one's address, or the manifest itself when only the group has it.
In code: `chatManifests(chat, { open, settings, onChange })` has `manifest(id)` (its address), `own(id)` (the manifest itself, when only the group has it) and `set(id, address or manifest)`; one only the group has is known on each member's device at the address it would have under who set it (`registerManifestAt`), and a public post made with it doesn't name it (`isPrivateManifest` of `@stufftr/manifest/privateManifests`); `maySetManifest(conversation, pubkey)` says who may.
It stays when who set it is no admin anymore, until an admin sets another; a device that joins after that doesn't see it.
The member who shared the keys last answers requests from members who joined later.
A one-to-one NIP-17 chat works the same way, as a group of two without admins: either of the two makes the first key.
Removing someone from a NIP-17 group (`removeFromGroup`) makes a new conversation of the others; `space.keys.moveTo(newConversation.id)` carries the space there: the ring with a new generation, which the one who left can't read.
The space keeps its lasting id (`keys.spaceId()`, the first conversation's), so its posts and kept values stay the same space, and older generations stay readable.
The keys carry that id. A device uses it (`space.id()`) only when it sees the move: it is in the conversation the id names, and these keys hold a secret shared there. Until then, and for a member who wasn't in the old group, the space has the new conversation's id there; `space.onIdChange` tells when it changes.
What someone removed writes with an old key after the change is ignored ([#719](https://github.com/stufftr-org/kit/issues/719)).

See [private spaces](../local/README.md#private-spaces).

## Where messages are kept

NIP-17 messages stay on the relays: each device, and each site the account is used on, reads them again (the last 90 days; `inbox: { history }` in seconds changes that).
Each is decrypted by the user's signer, one at a time, so a signer that asks gets one question, and none once it allows chats.
A wrap that has expired (NIP-40 `expiration`) isn't decrypted.
The user's sync doesn't keep them: they would come back from it no faster than from the relays.

Marmot messages can be read once, so afterwards they are only where they were kept.
For privacy that is this browser only, until the user chooses otherwise, for all chats or one ("Where this chat is kept" in its menu); an app can start with another place (`presets` of `startEvolustrSync`: `{ chats: { messages: { default: 'private' } } }`).
Besides this browser, that can be:

- **the user's own sync:** on all their devices, and back after signing out and in.
  Messages deleted on one device are deleted from the copy too, and stay deleted on the others.
  At sign-out, if the user agrees, all chats and the browser's chat keys move there, and one browser takes them back at the next sign-in.
- **a history the group shares:** for new devices and people added later.
  An admin turns it on, and it starts with the messages sent from then on.
  Turning it off doesn't delete what members have.
  A member may keep theirs out: this browser takes back the messages it shared. Their other devices do it once they choose the same there.

```ts
import { startChatHistory } from '@stufftr/chat/browser';
import { startEvolustrSync } from '@stufftr/local/evolustr';

const sync = startEvolustrSync();
startChatHistory({
  sync, // the user chooses what goes there, in <str-post-sync> or <str-store-settings of="chats">
  open: async () => (await import('@stufftr/local/evolu')).spaceRows(['wss://your-evolu-relay']),
});
```

Both are encrypted; Evolu relays see only that something changed.
After sign-out the chats are only on those relays, so use one that keeps data: `wss://free.evoluhq.com` is for testing and may delete it.
### Who read what

✓ at an own message: a relay took it. ✓✓: someone read it; its title says who.
Members of an end-to-end encrypted chat (NIP-17, Marmot) may share up to where they read, in the storage of the chat's members (`open` above). Both choices are off, for all chats and for each: sending one's own mark ("Share mine with the group") and seeing the others' ("See the others'").
A mark is signed by the member's account and only the members can read it. Who answers has read what came before, so their app sends no mark then, else at most one a minute for each chat.
Turning it off takes this browser's mark back. Other chats have none, and no protocol tells whether a message was delivered.
`sharedReads(chat, { open, settings, places, onChange })` does it without a browser: `readers(message)`.

### Without a browser

`chatHistory(chat, { open, settings, places })` does the same; `places(conversation)` says where its messages go (`placesOf` of `@stufftr/local`), default everywhere that is on.

## `/browser`

- `keepChatInAddress(panel)`: the open chat in the page's address (`#chat=<id>`, with `&thread=<id>` in a thread), so a reload or a link opens it, and Back goes to the list.
  Give an invite link as `target`, never as `conversation`: behind its `#` is a secret, and the address stays in the browser's history. A `conversation` with a `#` isn't kept there; `{ keeps: (conversation) => boolean }` says otherwise which are.
- **A link to a person** (`<app>#chat=npub1…`, also `nprofile1…` or hex) opens the chat with them, or starts one; nothing is sent.
  Signed out, `<str-chat>` shows who it is and opens the chat after signing in.
  `personChatLink(pubkey)` makes one. "Copy chat link" in a person's details, and the user's own link with a QR code in "New chat", show once a page is known that opens it: the one with `keepChatInAddress`, or `setChatAddress('https://app.example/')` in an app that reads the address itself or has `<str-chat-new invites>`.
- <a id="a-link-in-the-address"></a>**An app that doesn't keep the open chat in its address**, such as one made of a manifest, has `<str-chat-new no-button invites>` on its page instead.
  It opens an invite link (`#invite=/invite/…`), or a link to a person: the chat with them if there is one, else "New chat" with them picked, so the user starts it.
  Signed out it shows who the person is. Open the chat it says in `chat-select`.
- `forwardMessage(chat, message, to)`: sends it to another chat as the user's own, files included.
  `forwardMessages(chat, items, to, sent?)` forwards several in order; when one fails it stops and says which went (`sent`), so trying again with them sends only the rest.
  `saveFiles(chat, message)` saves its files on the device; `copyText(text)` copies to the clipboard.
- `pageChat()`: the chat of whoever is signed in on the page (NIP-07).
  `accountChat(pubkey, signer)`: another account's; `closeChat(pubkey)` stops it.
  `setPageChat(chat)`: an app with several accounts says whose chats the page shows, also in a manifest's `StrChat` and menu (undefined: nobody's).
  Messages are kept in IndexedDB; `forgetChat(pubkey)` removes them, e.g. after signing out.
- `startChatHistory({ open, sync })`: [where messages are kept](#where-messages-are-kept).
- `leaveChat(pubkey)`: after signing out, asks what happens to the account's chats here (`<str-chat-leave>`): move them to the user's sync, keep them for the next sign-in, or remove them.
  It doesn't ask when the user already keeps all messages that can be read once in their sync: they move there (`saveChat(pubkey)`, if `canSaveChat(pubkey)`; when it fails they stay in this browser).
  `pageChat` calls it by itself when there are messages that would be lost. `setLeavePrompt(ask)`: your own question instead of `/web`'s.
  The question also offers a backup file.
- Backup file: an account's chats (messages, names, settings) go into the one `@stufftr/local` saves ([`/web/backup`](../local/README.md#webbackup)), and come back from it without doubles.
  Not in it: disappearing messages, and the keys of Marmot groups and communities. Those can be read after loading, and written in once the device is added to the group again or the community joined.
- `shareIntoChat(chat, { text?, files? }, messages?, into?)` (`/web`): asks which chat, unless `into` is its id, adds both to its draft, and resolves to its id to open it. For shares from other apps, offer it as a share action: `registerShareAction({ id: 'chat', label: 'Send in a chat', run })` of `@stufftr/pwa`, with `<str-share-chooser>` on the page. With `search: chatSearch(chat)` (main entry) that asks for the chat itself, and `run(shared, found)` gets it: `into` is `found.id`.
- `addDraftFiles(chat, conversation, files, { thread?, config?, max? })`: adds photos and files to a chat's draft; returns the names of those too large.
- `addChatTransport(id, load)`: adds a transport to every chat made from then on.
  Its `lookupRelays` are asked for people's inboxes too, where its users may have their lists only there.
- A manifest sent as JSON, a `.json` file, an app's link or an `naddr1…` shows as a card with its name; "Open" hands it to your app (`registerManifestOpener` of `@stufftr/posts/browser`), and nothing of it is drawn or loaded before.
- `sendFile(chat, conversation, file)`, `sendWithFiles(chat, conversation, files, text?)`, `loadFile`: through the user's media servers (Blossom), or public ones that take encrypted files when theirs don't.
  `loadFile` keeps the last 60 files of the page; `fileUrl` gives one's object URL, the same each time, revoked when the file is no longer kept.
  `sendFileLater` keeps a file until the device is online.
- `allowNotifications()`, `showNotifications(chats, { icon, isShown, onClick, url })`: while the app is open, for every account. On Android a press reaches the page through the service worker (`onNotificationClick` of `@stufftr/pwa/sw`, part of `startServiceWorker`); When the app was closed meanwhile, it opens at `url`, by default `#chat=<id>` (`keepChatInAddress`).
  Not for messages the user read or answered on another device, once the sync brought that here.
  Reaching a closed app needs a push server: write a `PushDriver` for it.
  While an app shows them and the browser hasn't asked yet, the chat list offers them once the user has a chat ("Get notified of new messages?"
  Turn on · Not now; Not now hides it for a week).

**Several accounts.** `createAccounts` (`@stufftr/signer`) lists them and gives each a signer; `bunkerBackend` (`@stufftr/signer/bunker`) adds NIP-46 bunkers, which also answer for accounts that aren't active.
A backend's `forget(account)` runs when an account is removed or added again with another connection: the bunker's connection closes (a reconnect is used at once), and signers handed out for it before stop signing. The bunker's approval page reaches `onAuth` only as an `https:` URL (`isApprovalUrl`).
The page's own signer has one account at a time.
`<str-account-switcher>` (`@stufftr/ui/web/account-switcher`) shows them.
[examples/chat-pwa](../../examples/chat-pwa) puts it together.
Signing out of the page's signer hides its accounts' chats.
Without sync they stay on the device, for the next sign-in.

## `/web`

<!-- #region elements -->
```html
<str-chat-panel layout="auto"></str-chat-panel>
<str-chat members="npub1…" heading="Ask us"></str-chat>
<str-chat transport="nip28" target="<channel id>" mode="read"></str-chat>
<str-chat community="concord:<id>"></str-chat>
<str-ask-to-join admins="npub1…" group="Book club"></str-ask-to-join>
```
<!-- #endregion elements -->

- In a manifest: `StrChatPanel`, `StrChat` and `StrAskToJoin` (`@stufftr/chat/components`; the CDN's `dashboard` part has them).
  A manifest names a chat by its id, never by people, and never learns which chat is open. Only [a community](#a-community-on-a-page) may be named by its invite link. `StrAskToJoin` names people, and writes to them only when the reader sends what it shows.
- `<str-chat-panel>`: the list and the open chat, beside each other or one at a time. Its `filter` (`ChatFilter`) also takes one `community` (`<transport>:<its id>`).
- `<str-chat-list>`: the list: an app's menu (`<str-app-nav>` of `@stufftr/web`) in its flat form, with the chats as its only page.
  Pinned chats are on top; a pinned channel is there too, and stays in its community.
  Fires `chat-select`, then `chat-thread` (the id of the thread's first message) when it was a thread, or `chat-message` (its id) for a message found in "Details"; `chat-left` when the user left one there.
  Each entry has a "⋯" menu that acts on it without opening it. A chat's or channel's is the same as in its open chat (`chatActions`): pin, mute, mark as unread, archive, search and Details.
  A community is a tree of its channels, each with the threads the user is in and what is unread; folding is kept with the user's settings.
  Its New chat picks people in a `<str-search-box>` with `peopleSearch` (`@stufftr/plugin-profile`): the people of the user's chats first, then those they follow, then found by name; a pasted `npub` or hex key works too.
  "Note to self" starts a chat only the user reads.
- `<str-chat>`: one chat.
  Fires `str-chat-open` (`{ conversation }`, an entry's id as in `chatEntryTarget`, or empty) when the reader opens a thread or another chat in it, or leaves it: what `StrChat` gives out, so a bound `conversation` follows.
  Also `chat-open`, `chat-left` and `chat-thread` (the id of the thread's first message, or empty for the channel).
  Public ones can be read without signing in.
  `showMessage(id)` goes to a message of its `conversation`, also while that is still opening: what an app with its own menu does on `chat-message`.
  In test mode (`setDryRun`) messages aren't sent: they show "Not sent, test mode is on" with "Try again".
- `<str-community-preview>`: what an invite link leads to: `.community` (`{ title, picture?, about? }`), `pending`, `error`.
  Fires `str-join` and `str-cancel`.
  `<str-chat target="<link>">` and New chat's "Open an invite link" show it; only its Join joins.
- `<str-chat-people>`: picking people for a chat (`.chat`, `.picked` to start with), part of "New chat" and of a group's "Add people". With a group as `.conversation` its members aren't offered, and who can't be added yet is marked. Fires `chat-people` with the pubkeys of those picked who can be in the chat.
- `<str-ask-to-join>`: ["Ask to join"](#asking-to-join-a-group) a group, for a public page.
- `<str-chat-person>`: a person's details (`pubkey`, `.chat`): picture, nickname and profile name, NIP-05, npub to copy, the chats with them, Follow (`<str-follow>`, the user's public follow list), mute and block.
  Fires `chat-open-id` with a chat's id.
  A message's author and the people in "Details" open it.
- The list's parts, for an app that puts its own together; each takes `.chat` and `.messages`, else the page's chat:
  - `<str-chat-new>`: "New chat" with its dialogs (`create`, `min-security`; `show(person?)` opens it, with a person picked, `openLink(link)` shows where an invite link leads, and with `invites` it opens [the link the page was opened with](#a-link-in-the-address), which leaves the address at once; `no-button`: only the dialogs, for a menu with its own "New"). Fires `chat-select`, and `chat-starting` (true, then false) while a chat is started, which it also says at the bottom of the screen.
  - `<str-chat-notices>`: messages to unlock, sync, another device to add, chats in use in another tab; nothing when there is nothing to do.
  - `<str-chat-list-details>`: "Details" of the chat or community whose entry's id is in `.action` (`{ id, action }`).
- `@stufftr/chat/menu` (import it for its effect) shows the chats in an app's menu, `<str-app-nav>` of `@stufftr/web`, in the section that places the chat list.
- `<str-chat-details>`: [Details](#details) of a community, chat, message or person, a panel at the side and on a phone a page; the list and the chat show it.

| Attribute | On | Values |
| --- | --- | --- |
| `conversation` | chat, panel | The open conversation's id |
| `thread` | chat, panel | The open [thread](#threads): its first message's id |
| `community`, `channel` | chat | A [community](#a-community-on-a-page)'s id or invite link, and the id of one channel of it |
| `members` | chat | npubs or hex keys, separated by commas |
| `transport`, `target`, `relays` | chat | A channel or group to open |
| `mode` | chat, panel | `read-write` (default), `read`, `write` |
| `min-security` | all | `public` (default), `basic`, `high`. In the list: for what New chat opens by a link or id |
| `allow-downgrade` | all | `true` (default), `false` |
| `files-button` | chat, panel | Photos and files as a button next to + instead of in its menu |
| `plugins` | chat, panel | Shorthand for the input's form and the views, e.g. `markdown,media,geo` |
| `input` | chat, panel | The input's form: JSON, a manifest's `30078:` address, or (`.input`) the object |
| `form` | chat | The app's own form in the text box's place: a manifest's `30078:` address |
| `view-plugins` | chat, panel | Which plugins' views show in messages, e.g. `markdown,media,stars`, or `*` |
| `selected`, `selected-thread` | list | The open conversation, and thread in it |
| `heading` | chat | Its title |
| `config` | chat | The attributes above as JSON |
| `layout` | panel | `auto` (default), `split`, `stacked` |
| `filter` | list, panel | e.g. `marmot,unread`, `archived`, or `blocked` |
| `create` | list, panel | What can be started: some of `dm,group,channel,community`, or `none` (default `dm,group,community`; a community only where a transport can found one) |
| `theme` | all | `light`, `dark`; default: the page's |

Set `.chat` to show another account's chat, and `.messages` (`DEFAULT_CHAT_MESSAGES`) to translate.
Slots of the panel: `start`, `end`.
Parts use the shared names (`header`, `button`, `primary`, `input`, `card`, `avatar`, `badge`, `chip`, `content`, `media`, `menu`: the people matching an `@`).
`--str-chat-end-space` keeps room next to Send for a button that floats over the page's corner, e.g. a sign-in widget.

The + menu has, each with its icon and name, photos and files first, Formatting, and the form's other fields; a place picked by name names the message.
Photos and files open the long text field's Add media panel in a dialog (choose or drop them, and the photo quality); with `files-button` they have that panel as a button of their own next to + instead (`<str-field-action-panel>`).
Chosen, dropped anywhere on the chat or pasted, they're kept with plugin-media's `keepFiles` (shrunk to the quality) and sent encrypted with the message.

With the `markdown` plugin, the text box shows the message as it will look (`<str-markdown-wysiwyg>`): bold, headings, lists and links formatted, Markdown signs typed at a line's start (`# `, `- `, `> `) make their block, and pasted Markdown shows formatted.
An `@` mention shows the person's name and is deleted as one, while the message keeps `nostr:npub1…`.
"Formatting" in its + menu opens a format bar with the same formats as a long text field (bold, italic, strikethrough, code, headings 1–3, quote, bulleted and numbered list, link, rule), also as Ctrl/⌘ B, I, Shift X, E and K.
The message is sent as Markdown: other apps show the signs.
The chat list's last line and notifications show it as plain text.

Typing `@` and a name in the text box lists the chat's people who match (`<str-search-list>`, in either text box).
While the list shows, ↑/↓ move through it, Enter (or a click) puts the mention in and Esc closes it until the text changes.
A `:` and the start of a name (`:beer`) lists emoji the same way; 🙂 beside the text box has all of them (not on touch screens, whose keyboards do).
A message's menu has six reactions, and + for any other emoji.
In public channels and relay groups, the user's own emoji (NIP-30, from their emoji list and the sets on it) are in both, and show as pictures in messages and reactions.
A private chat shows such an emoji as its `:shortcode:`, and doesn't offer them: the picture's server would see who reads the chat.

"Ask a question" in the + menu asks one with choices, answered by emoji: Yes 👍 and No 👎 to start with, up to ten, each with its own emoji.
Under the question each choice is a button with how many chose it.
A person has one choice: another one takes the earlier back, and the same again takes it back too.
Other apps show the question as a text with a line per choice (`👍 Yes`), and their users answer with a reaction (NIP-25).
In code: `questionMessage({ text, choices })`, `questionOf(message)` and `answersTo(question, entry.reactions)`.
A chat with its own form (`input`) doesn't offer it.

"Send a form" asks one that is answered by a form: a manifest's fields, searched or by its address.
The form stands under the question with Send and "Not now"; the text box stays, so nobody has to answer, and "Not now" sends nothing.
In a private chat it loads after a click on "Answer", as it comes from relays.
Only the manifest's fields show there (`<str-post-fields>`): no buttons, lists or pictures its author put around them, and nothing is published. Its fields don't need a `mapTo`, but then a `type` (`"type": "number"`), as that is what makes them fields.
A form with a field for photos or files can't be sent or answered yet.
The answer is a message with its text ("Are you coming?: Yes", or a line per field), which other apps show; "Show details" shows it with the form.
An app's own form (`<str-chat form="30078:…">`, e.g. an order or a bot's question) stands in the text box's place and sends the same answer, without a question.
"Write a message" always brings the text box back, and a reply or an edit shows it too: a form never keeps anybody from writing.
In code: `formQuestion(text, address)`, `askedForm(message)`, `answerText(question, manifest, values, { yes, no })` and `formAnswer(message, address, values, text)`; an answer's values are the `data` of its `typedContent(message)`, its type `FORM_ANSWER`.

With `<str-markdown-wysiwyg>`, whose editable area is in its own shadow root, screen readers reach the active option through element references (`ariaActiveDescendantElement`).
Otherwise, in the text box, ↑ (when it's empty) highlights the messages from the newest up, ↓ goes back down, Enter edits the user's own message or replies to another, and Esc stops.

Forwarding to a chat that protects less, leaving a chat and continuing it over another transport ("Details", with the chat there is with the same people, else a new one) ask first, in a `<str-confirm-dialog>` (leaving as a dangerous action).
A chat whose messages disappear shows ⏱ and the time in its header, and on each message that will.

With `startChatHistory`, a chat's Details have "Message history", and the list says when the user's sync must be unlocked to get their chats back.
Its Unlock asks the signer (or passkey) at once and shows the sync's progress in place; a recovery phrase or another choice is asked there.
While the sync is off (and the user has a chat) the list offers it ("Keep your chats on your other devices too?"), after notifications: Turn on starts it (`HistorySync.turnOn`) and shows its progress the same way.
Such a chat's Details also have "Private posts" (`<str-chat-posts>`): its [private posts](#private-posts-of-a-group), in rows from the same `open`, with a composer that publishes to the space by its lasting id (`space.id()`, the same after a group moved) and starts again after publishing.
"Shared storage" (`<str-chat-storage>`) shows what the members share beside the messages: a code that is the same for each member, the size, and [Evolu's relays](../local/README.md#evolu) with how they do, also when they refuse the data.
A post its author deletes leaves the open list at once, on every member's device.
While the group isn't open on this device yet it says so, with Try again.

A chat's Details have packages' items too, as posts' menus do: "On this device", and "Embed / Share" with `@stufftr/embed/web`.
"On this device" lists the chats' messages, files waiting to be sent and Marmot's groups and keys with their size (`addKeptData` of `@stufftr/local/browser`; ids `chats`, `chatFiles`, `marmot`).
`no-local` and `no-embed` leave them out.

### Details

The "⋯" menus keep what is used often (reply, react, copy, search, mark as unread) and have "Details", a panel for everything else; the chat's name in its header opens it too.

- **Community**: people, protocol and security, notifications (muting it mutes its later channels too), leaving it.
- **Chat or channel**: people (add some, found by name; who has no app for this kind of chat yet is marked), protocol and security (switching), notifications, name, disappearing messages, the group's page, search, media, archive, leaving it.
- **Message**: who sent it, when and how, reactions, raw data.
- **Person**: as `<str-chat-person>`; an admin of a Marmot group, or any member of a NIP-17 one, removes them here.

A package adds to a panel with `registerAction`, at the place `chat:community`, `chat:conversation`, `chat:message` or `chat:person`: a row the chat draws (`PanelRow`, with `run`), or an element of its own under its label (`PanelView`, with `tagName`, which gets `.context`).
Its code may come later (`load`); when that fails the panel says why, and offers to try again.
Both get a `PanelContext`: the chat, conversation, message or person, and the messages.

```ts
import { registerAction } from '@stufftr/plugins/actions';
import type { PanelRow } from '@stufftr/chat';

registerAction<PanelRow>({
  id: 'town-remove',
  label: 'Remove for everyone',
  place: 'chat:message',
  isDanger: true, // in red, at the end
  confirm: 'Remove this message for everyone?',
  isShown: ({ conversation }) => mayRemove(conversation), // asked again when the chat changes
  run: async ({ conversation, message }) => remove(conversation, message),
});
```

`isShown` only hides a row: a role can go while the panel is open, so `run` checks the rights again and returns an error, which the panel shows.
A transport calls `onChange` when the user's rights change.
[examples/communities](https://github.com/stufftr-org/kit/tree/main/examples/communities) shows both kinds.

## `/react`

- `StrChat` (`<str-chat>`, `onOpen`, `onLeft`, `onThread`): One chat; `onThread` gets the id of the thread’s first message, or empty for the channel
- `StrChatList` (`<str-chat-list>`, `onSelect`, `onThread`, `onMessage`, `onLeft`): The account’s chats
- `StrChatPanel` (`<str-chat-panel>`): The list and the open chat

In plain HTML, use the [CDN bundle](../cdn/README.md#chat).

## Limits

- Relays that ask for a login (NIP-42) get one: the signer may ask about it.
  Messages are sent with a one-time key, which relays that only take messages from people they know refuse.
- With a page signer, private NIP-17 messages of an account that isn't active stay locked until the user switches to it.
