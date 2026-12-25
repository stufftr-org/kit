# stufftr basic example

The easiest page with the kit, in one file ([index.html](./index.html)): sign-in, a post form and a feed.
The docs' [Getting started](https://stufftr-org.github.io/kit/docs/guide/getting-started) shows the same file.

```bash
# From the monorepo root, after `pnpm install` and `pnpm build`
cd examples/basic
pnpm dev   # optional: VITE_WEB3AUTH_CLIENT_ID=<your client id> pnpm dev
```

## What it does

- `<str-post>` (`StrPost`) with no post type composes a kind 1 note.
- `<str-post-feed kinds="[1]">` shows notes; after sign-in, the signed-in user's own (`feed.authors`), refreshed when a post is published (`str-post-published`).
- `str-post-status` says when publishing was refused (the post shows it too).
- The page follows the system's light or dark mode with the `dark` class.

## Sign-in

The components sign with any signer that installs `window.nostr` (a NIP-07 extension, a NIP-46 bunker, any sign-in widget).
This example uses [nostr-shard-signer](https://github.com/saintego/nostr-shard-signer)'s script, with the button in the bottom-right corner.
Without a client ID it offers Nostr-only sign-in (NIP-07 extension or NIP-46 bunker such as Amber).
Setting `VITE_WEB3AUTH_CLIENT_ID` to a Web3Auth client ID adds Google/Apple/X sign-in, so people without a Nostr key can start too.
Register it for your origin in the [portal](https://saintego.github.io/nostr-shard-signer/portal/) (localhost cannot be registered).

If the sign-in button doesn't load, check the client ID's origin in the portal and the browser console for nostr-bridge errors.

## More

- The [components](https://stufftr-org.github.io/kit/docs/components/), each with a live example
- Chats: [`@stufftr/chat`](../../packages/chat/README.md) and the [chat PWA](../chat-pwa/)
- Post types (manifests): [Manifest reference](https://stufftr.org/kit/docs/reference/manifest) and the [manifest creator](../../tools/manifest-creator/)
