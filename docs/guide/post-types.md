# Post types and other manifests

A **manifest** is JSON that describes a post type (the fields of a form, and the events they become) or components put together: a feed beside a map, tabs, filters.
Components draw it, so neither needs code.
This page shows how to make and use one; every key is in the [Manifest reference](/reference/manifest.md), and the whole format is one [JSON Schema](https://stufftr.org/kit/manifest.schema.json).

Without code, make one in the [manifest creator](https://stufftr.org/kit/manifest-creator/), or [describe it to an AI](/guide/with-ai).

## A post type

A manifest is an envelope around a [json-render](https://github.com/vercel-labs/json-render) spec.
For a post type, the spec's root is a `StrPost`: its `publishFormats` say which kinds it publishes, and its children are the fields, each mapped to the events (`mapTo`).

```ts
import type { Envelope } from "@stufftr/manifest/envelope";

// The fields, each with its component, value and where it goes in the event
const text = {
  type: "StrTextarea",
  props: { label: "Review", type: "string", required: true, mapTo: [{ kind: 1, target: "content" }] },
  children: [],
};
const rating = {
  type: "StrStars",
  props: {
    label: "Rating",
    type: "number",
    mapTo: [{ kind: 1, target: "tag", tagName: "rating" }],
    // 1 to 5 stars, 3 until the author picks
    schema: { minimum: 1, maximum: 5, default: 3 },
  },
  children: [],
};
const notes = {
  type: "StrTextarea",
  props: { label: "Notes", type: "string", mapTo: [{ kind: 1, target: "tag", tagName: "notes" }] },
  children: [],
  // Shown while composing, not to readers
  visible: { $state: "/host/mode", neq: "view" },
};
// The post around them: what it publishes, and its fields in order
const post = {
  type: "StrPost",
  props: { publishFormats: [{ id: "review", label: "Review", kinds: [1], default: true }] },
  children: ["text", "rating", "notes"],
};

const review: Envelope = {
  $schema: "stufftr:manifest@0.1.0",
  id: "review-v1",
  version: "1.0.0",
  metadata: { name: "Review" },
  body: [{ format: "json-render@0.24", spec: { root: "post", elements: { post, text, rating, notes } } }],
};
```

- A field's element type is its component (`StrStars` for the `stars` field); its options are props ([Components](/components/)).
- What each field plugin publishes: [Fields](/guide/fields.md). Post types that link each other's pages: [places and venue pages](/guide/example-venues.md), [beers and breweries](/guide/example-beers.md), [a store of pages](/guide/example-store.md).
- A default value is the `default` of the field's value schema.
- `visible` shows and hides a field ([Showing and hiding](/reference/manifest.md#showing-and-hiding)); it doesn't make a value private: published values are public.

## Using it in an app

Register it, and a form names it by its id:

```ts
import { registerEnvelope } from "@stufftr/manifest/envelopeRegistry";

registerEnvelope(review);
```

```html
<str-post mode="compose" post-type="review-v1"></str-post>
```

Or set it on the element (`element.manifest = review`).
A field of another package (stars, a map, a date) loads when a post type uses it, once its stub is imported (`import '@stufftr/plugin-stars/stub'`); the CDN bundle has them all.

## Publishing it

A post type registered in one app is known there only.
Published, it is a kind 30078 event (NIP-78) with the d-tag `stufftr:<id>`, and anyone can use it by its address:

```html
<str-post mode="compose" post-type="30078:<pubkey>:stufftr:review-v1"></str-post>
```

Posts made with a published post type link it (an `a` tag), so other apps find out how to show them.

```ts
import { envelopeToEvent } from "@stufftr/manifest/envelopeNostr";
import { fetchManifestAt } from "@stufftr/manifest/lookup";
import { getPublicKey, signAndPublish } from "@stufftr/signer";

// The manifest's event: kind 30078, d-tag "stufftr:review-v1"
await signAndPublish(envelopeToEvent(review, await getPublicKey()));

// Anyone, later: the envelope as written, the author's newest at that address
const published = await fetchManifestAt("30078:<pubkey>:stufftr:review-v1");
```

A post type is either:

- **Published** (an address): anyone sees which fields a post has and can build on it (`extends`); changes are new versions.
- **Kept in the app** (an id): it can change with the app; posts made with it carry only the id, which your app knows and other apps can't look up, so those show them by their kind.

## Checking it

`loadEnvelope` returns the post as code reads it and the issues found, each with a severity, a code and a JSON pointer into the envelope:

```ts
import { loadEnvelope } from "@stufftr/manifest/envelopeLoader";

const { post, issues } = loadEnvelope(review);
for (const issue of issues) console.warn(issue.severity, issue.code, issue.path);
```

Editors check a manifest against the components' contracts before publishing (`checkManifest` of `@stufftr/render`).

## Writing one in a form

<!--@include: ../../packages/web/README.md#manifest-editor-->

## Other manifests

The root of a manifest's spec can also be a layout (tabs, a grid, sections), and its elements any components: feeds, an agenda, a map.
A `StrPost` inside it is a form: write its fields as its children, or name a post type of its own (`postType`).
After it publishes, the lists beside it load again.
`<str-dashboard>` draws it.

<!--@include: ../../packages/web/README.md#dashboard-->

```html
<str-dashboard src="30078:<pubkey>:stufftr:my-manifest"></str-dashboard>
```

The [dashboard example](https://stufftr.org/kit/examples/dashboard-demo/) edits one live.

## Example: a support page

A page of ways to support a person or project is a post like any other: one addressable event of theirs (e.g. kind 30078 with a fixed d-tag) made with a manifest whose fields are components:
- `StrMarkdown`: an intro;
- `StrPayment`: Lightning zaps and invoices, on-chain Bitcoin;
- `StrLinks`: tip pages as their own buttons.

A payment view zaps the event's author.
Show it with `<str-post-address address="30078:<pubkey>:<d-tag>" .manifest>`, and create it with `<str-post mode="compose" post-type="support-v1" d-tag="<d-tag>">` (edit it with `mode="edit"` and the `event`).
`<str-dialog-button label="♥ Support">` (`@stufftr/ui`) puts it behind a button.
`examples/support` has the whole page, with a `support-v1` manifest.
