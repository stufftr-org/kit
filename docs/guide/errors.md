# Errors and fixes

## Nothing happens on Publish, or "No signer"

The page has no `window.nostr`: no extension is installed, or the sign-in widget hasn't loaded or nobody signed in.
Add a signer ([Sign-in](/guide/sign-in.md)), and open its login from `onSignInNeeded` so the form can ask for one.
While the signer is asked, nothing is sent until the user approves in it.

## A field shows as an error, or not at all

A field of another package (stars, a map, a date, media) loads when a post type uses it, once its stub is imported:

```ts
import "@stufftr/plugin-stars/stub";
import { getField } from "@stufftr/plugins/fields";

console.log(getField("stars")); // registered?
```

The CDN bundle has them all.
`@stufftr/web/post` and `/feed` don't register the fields of a normal note either: import `@stufftr/web/standard-fields` with them, or use `@stufftr/web`.

## "Manifest validation failed", or the post type doesn't load

`loadEnvelope` says what is wrong, each issue with a JSON pointer into the manifest:

```ts
import { loadEnvelope } from "@stufftr/manifest/envelopeLoader";

const { post, issues } = loadEnvelope(envelope);
for (const i of issues) console.warn(`${i.severity} ${i.code} at ${i.path}`);
```

The usual ones: a missing `$schema`, `id`, `version` or `body`; a field without `mapTo`; an element type no component is registered for (its stub isn't imported); a list type (`string[]`) on a component that takes one value.
The [JSON Schema](https://stufftr.org/kit/manifest.schema.json) checks a manifest in any editor.

## Posts don't show in the feed

- The filter matches nothing: check `kinds`, and that `authors` are the right keys (hex or `npub1…`).
- The relays don't have them: a post goes to the author's write relays and the defaults; a feed with `authors` reads their relays too, one without reads the defaults.
  Give the feed `relays` where the posts are.
- Just published: some relays take a few seconds.
- Test mode is on (`setDryRun(true)`): nothing was sent, so only this browser shows the post.

## A field's value isn't shown when viewing

- The field's `visible` hides it in view mode ([Showing and hiding](/reference/manifest.md#showing-and-hiding)).
- The view has it in `hideFields`.
- The post doesn't name its post type, and the view doesn't know it: give the view `postType`, or publish the post type, so posts link it.

## Read-only fields can be changed, or are empty

A read-only field needs its value from the page: its id in `readonlyFields` and its value in `values`.

## Uploads fail

Uploads go to the user's Blossom servers (their kind 10063 list), then nostr.build.
Each is signed (a kind 24242 authorization, or NIP-98 for nostr.build): the user must be signed in and approve it.
A failed upload is tried twice more, and a stalled one (no progress for 30 s) is aborted.

## Dark mode doesn't apply

The `dark` class on an ancestor switches the components ([Light and dark](/guide/styling.md#light-and-dark)):

```js
document.documentElement.classList.add("dark");
```

Still stuck? Search or open an [issue](https://github.com/stufftr-org/kit/issues).
