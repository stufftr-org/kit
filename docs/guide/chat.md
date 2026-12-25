# Chat

`@stufftr/chat` has private chats, groups and public channels for any app, over several Nostr protocols.
Its main entry has no UI; `/web` has the elements, `/react` their components.

```bash
npm install @stufftr/chat
```

| Transport | Protocol | Protection |
| --- | --- | --- |
| `marmot` | Marmot (MLS groups), **experimental**; from [`@stufftr/chat-marmot`](https://github.com/stufftr-org/kit/blob/main/packages/chat-marmot/README.md), so apps without it don't load its code | High: end-to-end encrypted, and old messages stay safe if a key leaks |
| `nip17` | NIP-17 private messages | Basic: end-to-end encrypted |
| `nip28` | NIP-28 public channels | Public: anyone can read |
| `nip29` | NIP-29 relay groups | Public: the relay decides who reads |

## On a page

```html
<script type="module" src="https://stufftr-org.github.io/kit/split/chat.js"></script>

<!-- The list and the open chat -->
<str-chat-panel layout="auto"></str-chat-panel>

<!-- One chat: a support chat with you -->
<str-chat members="npub1…" heading="Ask us"></str-chat>

<!-- A public channel, readable without signing in -->
<str-chat transport="nip28" target="<channel id>" mode="read"></str-chat>
```

## In code

```ts
import { createChat, nip17Transport, openConversation, textMessage } from "@stufftr/chat";

const chat = await createChat({ signer, transports: [nip17Transport()] });
const opened = await openConversation(chat, { members: ["npub1…"] });
if (opened.type === "open") {
  await chat.send(opened.conversation.id, textMessage("Hello!"));
}
```

`signer` signs and encrypts as one account (`getPublicKey`, `signEvent`, `nip44`).

## What it decides for the user, and what it doesn't

- A private chat uses the most secure transport everyone in it has.
  When someone lacks it, the user decides: it never gets weaker silently.
- An invite link never joins by itself: the app shows what it leads to, and joins once the user clicked.
- Messages can disappear after a time: for everyone in a Marmot group (its admins set it), else for what the user sends (other apps may keep it).
- Every end-to-end encrypted chat with members has a private space: posts only its members read ([Private posts](/users/your-data.md#private-posts)).

The [chat app](https://stufftr.org/kit/examples/chat-pwa/) and [communities](https://stufftr.org/kit/examples/communities/) examples run it.
The [chat README](https://github.com/stufftr-org/kit/blob/main/packages/chat/README.md) has every option, the elements' events and parts, and where messages are kept.
