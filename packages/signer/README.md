# @stufftr/signer

Nostr without UI: sign with the user's signer, publish to relays, and read events, profiles and relay lists.
Works with any signer that gives the page `window.nostr` (NIP-07): a browser extension, a bunker, a sign-in widget.

```bash
npm install @stufftr/signer
```

## Main entry (no UI)

<!-- #region example -->
```ts
import {
  fetchEvents,
  fetchProfile,
  getPublicKey,
  hasNostrSigner,
  signAndPublish,
} from '@stufftr/signer';

const notes = await fetchEvents({ kinds: [1], limit: 10 }, ['wss://relay.example.com']);
for (const note of notes) {
  const profile = await fetchProfile(note.pubkey);
  console.log(profile?.name ?? note.pubkey, note.content);
}

if (hasNostrSigner()) {
  const { signedEvent, publishResults } = await signAndPublish({
    pubkey: await getPublicKey(),
    kind: 1,
    created_at: Math.floor(Date.now() / 1000),
    tags: [],
    content: 'Hello Nostr',
  });
  console.log(signedEvent.id, `${publishResults.success} relays took it`);
}
```

Events from relays are checked: one with a wrong id or signature is left out.
<!-- #endregion example -->

<!-- #region api -->
**Signing**

| Export | Does |
| --- | --- |
| `hasNostrSigner()` | Whether the page has a signer |
| `getPublicKey()` | The user's public key; asks the signer once |
| `signEvent(event)` | Signs. `window` gets the event `stufftr:signing` while the signer is asked |
| `knownPublicKey()`, `onKnownPublicKeyChange(listener)` | Who is signed in, without asking the signer |
| `pageSigner({ cantEncrypt? })`, `pageSignerEncrypts()` | The page's signer with the shape accounts, chats and keepers take (`getPublicKey`, `signEvent`, `nip44`); whether it can encrypt |
| `createAccounts({ backends, storage? })`, `pageBackend`, `followPageSigner` | Several accounts on one device |

**Publishing**

| Export | Does |
| --- | --- |
| `signAndPublish(event, relays?)` | Signs and sends; without `relays`, to the user's own write relays and the defaults |
| `publishEvent(event, relays?)` | The same, returning the signed event; rejects when no relay took it |
| `publishToRelays(event, relays?)` | Sends a signed event. Resolves when the first relay took it; `all` has every relay's answer |
| `getPublishRelays(pubkey, relays?)` | Where a user publishes |
| `setDryRun(true)`, `getDryRunEntries()` | Test mode: events and files are kept on the device instead of sent |
| `dryRunFile(url)`, `isDryRunFile(url)`, `dryRunFilesIn(event)` | The files kept in test mode, by the URL they will have on their server. `publishDryRunEntries` uploads a post's files before it; removing it from the log or clearing the log removes them |
| `deleteFile(url)`, `canAskToDelete(url)` | Asks a file's Blossom server to delete it (BUD-12), signed for that file and server only: `deleted`, `kept` (accepted, but still there) or `refused` with the reason |
| `fetchBlob(url, others?)` | A file's bytes: kept in test mode, else from its server, else from other servers by its hash |

**Reading**

| Export | Does |
| --- | --- |
| `fetchEvents(filter, relays?, options?)` | Events from several relays, each once. `onUpdate(events)` gets them, each once, as they arrive, so a page shows them at once; `waitForAll` waits for every relay; `relayTimeoutMs` (default 10 000) gives up on a slow relay; `onAnswered(relay)` says which relays sent all they have. Events whose id or signature is wrong are dropped |
| `subscribeToRelay(…)` | A relay's events as they come |
| `fetchProfile(pubkey)`, `fetchProfiles(pubkeys)` | Profiles (kind 0), cached. That somebody has none is remembered for 10 minutes; `{ again: true }` asks anyway, and so does a lookup with a relay that wasn't asked |
| `fetchUserRelays(pubkeys, relays?)` | People's relays (NIP-65), from the newest list the relays have; looked up once per session |
| `resolveLists(addresses, tags, { relays, onChange })` | What is on Nostr lists under those tags (`p`, `a`, `e`, `i`, `r`, `t`): NIP-51 lists and sets, follow lists, calendars; lists on a list are opened. An empty, deleted or unreadable list gives nothing |
| `resolvePeople(…)` | The people of lists and follow lists, and pubkeys as they are |
| `addReadSource(source)` | Reads also from a store of yours, such as the offline cache of [`@stufftr/local`](https://github.com/stufftr-org/kit/blob/main/packages/local/README.md) |
<!-- #endregion api -->

## `/bunker`

<!-- #region bunker -->
Accounts of NIP-46 bunkers (Amber, nsec.app, …), each with a connection of its own.

```ts
import { createAccounts } from '@stufftr/signer';
import { bunkerBackend, connectBunker } from '@stufftr/signer/bunker';

const accounts = createAccounts({ backends: [bunkerBackend()], storage: localStorage });

document.querySelector('form')?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const address = new FormData(event.target as HTMLFormElement).get('bunker');
  const account = await connectBunker(String(address)); // bunker://…
  accounts.add(account);
  accounts.switchTo(account.pubkey);
});
```
<!-- #endregion bunker -->
