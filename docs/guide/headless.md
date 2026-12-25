# Your own UI

Every component is built on packages without a UI: no Lit, no React, no DOM.
An app with its own design, another framework or a server uses them directly.

| Package | Has |
| --- | --- |
| [`@stufftr/manifest`](https://github.com/stufftr-org/kit/blob/main/packages/manifest/README.md) | Manifests: loading and checking, merging, the events a post's values make (`coordinateEvents`), finding a post's manifest |
| [`@stufftr/posts`](https://github.com/stufftr-org/kit/blob/main/packages/posts/README.md) | Publishing (`publishPost`: checks, plugins' publish hooks, signing), replies, threads, reactions, feeds, update comments |
| [`@stufftr/signer`](https://github.com/stufftr-org/kit/blob/main/packages/signer/README.md) | Signing with the user's signer, publishing to relays, reading events, profiles and relay lists |
| [`@stufftr/render`](https://github.com/stufftr-org/kit/blob/main/packages/render/README.md) | Drawing a manifest's body with the registered components: the catalog, checks, state, actions |
| [`@stufftr/local`](https://github.com/stufftr-org/kit/blob/main/packages/local/README.md) | The outbox (drafts, timed posts, uploads later), the offline cache, private spaces, keeping values |
| [`@stufftr/core`](https://github.com/stufftr-org/kit/blob/main/packages/core/README.md) | Nostr events and NIP helpers, no dependencies |

Packages that need the browser but no UI framework have a `/browser` entry; Lit is in `/web`, React in `/react`.

## A post's events from its values

```ts
import { coordinateEvents } from "@stufftr/manifest/coordinator";
import { loadEnvelope } from "@stufftr/manifest/envelopeLoader";

const { post, issues } = loadEnvelope(envelope); // a manifest (Post types and pages)
if (!post) throw new Error(issues.map((i) => `${i.code} ${i.path}`).join("; "));

const result = coordinateEvents(post, { text: "Great place!", rating: 4 }, { pubkey });
if (result.success) {
  console.log(result.data.events); // unsigned; sign them with any library
}
```

`coordinateEvents` checks the values and maps them (`mapTo`) into the events of the chosen format.
It doesn't sign, run plugins' publish hooks or ask relays.

## Publishing as the components do

`publishPost` does what a form's Publish button does: signs the user in if needed, checks the values, builds the events, runs the post's actions and the plugins' publish hooks, and signs and sends:

```ts
import { publishPost } from "@stufftr/posts";

const outcome = await publishPost({ post, values: { text: "Great place!", rating: 4 } });
if ("refused" in outcome) {
  console.warn(outcome.refused.errors); // by field id
} else {
  console.log(outcome.events);
}
```

## Reading

```ts
import { fetchEvents, fetchProfile } from "@stufftr/signer";

const notes = await fetchEvents({ kinds: [1], limit: 10 });
const author = await fetchProfile(notes[0].pubkey);
```

Events from relays are checked: one with a wrong id or signature is left out.
`fetchManifestForEvent(event)` (`@stufftr/manifest/lookup`) finds the manifest a post was made with, to show its fields.

Each package's README lists all it exports.
