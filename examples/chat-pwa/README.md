# Chat app (PWA example)

A plain-HTML installable app (no build) around `<str-chat-panel>` from the CDN's `split/chat.js`.

- **Several accounts**: you sign in with the page's signer (nostr-shard-signer's widget, or an
  extension). "Another account" (Settings, or the account list) then keeps bunkers beside it, with
  notifications for all of them while the app is open. The chat list offers notifications once you
  have a chat (or Settings turns them on).
- **Private posts** (a Marmot chat's Details, experimental): posts only the group's members can read.
- **Sync** (offered in the chat list, and in Settings): Marmot messages on all your devices, back after signing out and in. A chat's
  "Message history" (Details) shares them with people added later. Both use Evolu's test relay, which may
  delete data: use your own for a real app.
- **On this device** (a chat's Details): the space chats take, and the offline cache of profiles,
  follow lists and relay lists, with their limits.
- **Settings** (⚙): the theme, and a playground for the panel's parameters that shows the HTML to
  copy.

It loads stufftr from its site's root (`../../`), as GitHub Pages and the PR previews serve it. A
copy on another site uses `https://stufftr-org.github.io/kit/`.

To run it here: `pnpm preview:pages`, then open `/examples/chat-pwa/`.
