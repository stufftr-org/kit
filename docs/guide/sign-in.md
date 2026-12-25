# Sign-in

The components sign with whatever signer gives the page `window.nostr` (NIP-07).
The kit has no sign-in of its own and needs none in particular:

- **A browser extension** (Alby, nos2x, …) installs `window.nostr` by itself.
- **A sign-in widget** installs it from a script tag. [nostr-shard-signer](https://github.com/saintego/nostr-shard-signer) does, with extensions, NIP-46 bunkers and (with its own client ID) Google, Apple or X; the [basic example](https://github.com/stufftr-org/kit/tree/main/examples/basic) uses it:

  ```html
  <script src="https://signer.shardsigner.com/nostr-bridge.js" data-permissions="posting,uploads"></script>
  ```

- **A NIP-46 bunker** (Amber, nsec.app, …) in your own code: `@stufftr/signer/bunker`, below.

The page's key never passes through the kit: it asks the signer to sign each event.

## When nobody is signed in

The components ask for a signer only when they need one: publishing, uploading a photo, saving to a list.
Reading needs none.
When a form or an upload needs a signed-in user and there is none, `onSignInNeeded` is called, so the page can open its signer's login:

```ts
import { onSignInNeeded } from "@stufftr/plugins/signIn";

onSignInNeeded((reason) => {
  // reason: 'upload' or 'publish'
  openMyLogin();
});
```

## In code

`@stufftr/signer` signs with the page's signer and publishes, without UI:

<!--@include: ../../packages/signer/README.md#example-->

In React, `useNostrAuth()` gives `pubkey`, `login()` and `logout()` ([React and Next.js](/guide/react.md)).

<!--@include: ../../packages/signer/README.md#api-->

## Bunkers and several accounts

<!--@include: ../../packages/signer/README.md#bunker-->

`<str-account-switcher>` (`@stufftr/ui/web/account-switcher`) shows the accounts.

The component pages of these docs use test mode (`setDryRun`), with a switch to turn it off.
