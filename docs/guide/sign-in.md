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

`knownPublicKey()` is who is signed in as far as the page knows, without asking the signer; `onKnownPublicKeyChange(listener)` tells when it changes.

## In code

```ts
import { getPublicKey, hasNostrSigner, signAndPublish } from "@stufftr/signer";

if (hasNostrSigner()) {
  const { signedEvent, publishResults } = await signAndPublish({
    pubkey: await getPublicKey(),
    kind: 1,
    created_at: Math.floor(Date.now() / 1000),
    tags: [],
    content: "Hello Nostr",
  });
}
```

Without `relays`, `signAndPublish` sends to the user's own write relays (their NIP-65 list) and the defaults.
While the signer is asked, `window` gets the event `stufftr:signing` (`{ pending, kind? }`), e.g. to show "waiting for approval".

In React, `useNostrAuth()` gives `pubkey`, `login()` and `logout()` ([React and Next.js](/guide/react.md)).

## Several accounts and bunkers

`createAccounts` keeps several accounts on one device, each with its own signer: the page's (`pageBackend`) and NIP-46 bunkers (`bunkerBackend` of `@stufftr/signer/bunker`):

```ts
import { createAccounts } from "@stufftr/signer";
import { bunkerBackend, connectBunker } from "@stufftr/signer/bunker";

const accounts = createAccounts({ backends: [bunkerBackend()], storage: localStorage });
const account = await connectBunker("bunker://…");
accounts.add(account);
accounts.switchTo(account.pubkey);
```

`<str-account-switcher>` (`@stufftr/ui/web/account-switcher`) shows them.

## Test mode

`setDryRun(true)` keeps events on the device instead of sending them; `getDryRunEntries()` lists them.
The component pages of these docs use it, with a switch to turn it off.

Everything else (reading events, profiles and relay lists) is in the [signer README](https://github.com/stufftr-org/kit/blob/main/packages/signer/README.md).
