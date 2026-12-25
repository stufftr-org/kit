# @stufftr/nsite

<!-- #region main -->
Static sites on Nostr (NIP-5A) from the browser: files go to Blossom servers, a signed event lists
them, and gateways such as nsite.lol serve them. No UI, and it knows nothing of what the files are.

```bash
npm install @stufftr/nsite
```

```ts
import { deploySite } from '@stufftr/nsite';

const result = await deploySite(
  [{ path: '/index.html', type: 'text/html', content: '<h1>Hello</h1>' }],
  { name: 'hello', title: 'Hello' }
);
if (result.success) console.log(result.data.url);
```

- `deploySite(files, { name, title?, description?, signer?, servers?, relays?, gateway?, reuse?, replace?, onStep? })`:
  returns a `Result` with `{ url, reused, dryRun? }`.
  - `name`: 1–13 of a–z, 0–9 and `-` (`isSiteName`). The user's site of that name with other files
    is only replaced with `replace`; otherwise the error's message is `SITE_EXISTS`.
  - `reuse`: if anyone already deployed exactly these files, returns their page with nothing to
    sign. Otherwise it also publishes a snapshot, so others can reuse this one. Only snapshots are
    reused: they can't change, a named site can.
    Looking asks the signer nothing (the key as known, `knownPublicKey`, finds the user's own
    servers), and test mode (`setDryRun`) asks no relays or servers.
  - Signatures: one for all uploads (none when the servers have the files), one for the site, one
    for the snapshot.
  - `servers`: default the user's Blossom servers and `DEFAULT_SITE_SERVERS`.
  - In test mode (`setDryRun`) nothing is uploaded or published.
- `findDeployment(x, { relays?, gateway?, servers? })`: a snapshot's URL by its files' hash; only known servers (`servers`, default `DEFAULT_SITE_SERVERS`; `deploySite` passes the user's own and the defaults) that the snapshot names, and public `https://` ones, are asked for its files: anyone can publish a snapshot naming any server.
- `siteTemplate`, `snapshotTemplate`, `sitePaths`, `aggregateHash`, `siteUrl`, `snapshotUrl`.
<!-- #endregion main -->
