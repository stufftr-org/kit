# Post types and pages

A **manifest** is JSON that describes a post type (the fields of a form, and the events they become) or a page of components.
Components draw it, so a new kind of post or page needs no code.
This page shows how to make and use one; every key is in the [Manifest reference](/reference/manifest.md), and the whole format is one [JSON Schema](https://stufftr-org.github.io/kit/manifest.schema.json).

Without code, make one in the [manifest creator](https://stufftr.org/kit/manifest-creator/).

## A post type

A manifest is an envelope around a [json-render](https://github.com/vercel-labs/json-render) spec.
For a post type, the spec's root is a `StrPost`: its `publishFormats` say which kinds it publishes, and its children are the fields, each mapped to the events (`mapTo`).

```ts
import type { Envelope } from "@stufftr/manifest/envelope";

const review: Envelope = {
  $schema: "stufftr:manifest@0.1.0",
  id: "review-v1",
  version: "1.0.0",
  metadata: { name: "Review" },
  body: [
    {
      format: "json-render@0.24",
      spec: {
        root: "post",
        elements: {
          post: {
            type: "StrPost",
            props: { publishFormats: [{ id: "note", label: "Note", kinds: [1], default: true }] },
            children: ["text", "rating", "notes"],
          },
          text: {
            type: "StrTextarea",
            props: { label: "Review", type: "string", mapTo: [{ kind: 1, target: "content" }], required: true },
            children: [],
          },
          rating: {
            type: "StrStars",
            props: {
              label: "Rating",
              type: "number",
              schema: { minimum: 1, maximum: 5, default: 3 },
              mapTo: [{ kind: 1, target: "tag", tagName: "rating" }],
            },
            children: [],
          },
          notes: {
            type: "StrTextarea",
            props: { label: "Notes", type: "string", mapTo: [{ kind: 1, target: "tag", tagName: "notes" }] },
            children: [],
            // Shown while composing, not to readers
            visible: { $state: "/host/mode", neq: "view" },
          },
        },
      },
    },
  ],
};
```

- A field's element type is its component (`StrStars` for the `stars` field); its options are props ([Components](/components/)).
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
- **Kept in the app** (an id): it can change with the app; posts made with it don't name it, so other apps show them by their kind.

## Checking it

`loadEnvelope` returns the post as code reads it and the issues found, each with a severity, a code and a JSON pointer into the envelope:

```ts
import { loadEnvelope } from "@stufftr/manifest/envelopeLoader";

const { post, issues } = loadEnvelope(review);
for (const issue of issues) console.warn(issue.severity, issue.code, issue.path);
```

Editors check a manifest against the components' contracts before publishing (`checkManifest` of `@stufftr/render`).

## Writing one in a form

A manifest is written as a post of the manifest form: `editManifest(postForm, manifest?)` of `@stufftr/web/manifest-editor` makes a `<str-post>` its editor, its keys as fields and its body as the spec field (`@stufftr/plugin-spec/web`: the elements as a tree, each one's props as a form from its contract).
The post's ⋯ menu switches between the form and the manifest as JSON, and shows the event Publish would send.
Components changed since the manifest was opened are warned about at the body, with "Migrate" where a migration is registered, and Publish asks first while their elements are unchanged (Q32, Q33 on #698).
A `<str-post mode="edit">` given a manifest's own event opens it by itself.
Preview a page beside it with `<str-dashboard .manifest>`.
See the [web README](https://github.com/stufftr-org/kit/blob/main/packages/web/README.md#writing-a-manifest-stufftrwebmanifest-editor).

## Pages

A page is a manifest too: its spec's root is a layout (tabs, a grid, sections) and its elements are any components: feeds, an agenda, a map, a post form.
`<str-dashboard>` draws it.

A page of components ([Manifest reference](/reference/manifest.md#dashboards)), from `@stufftr/web/render`.
Import the components it may place (`@stufftr/web/components`, `@stufftr/calendar/components`, …: [Plugins](/guide/plugins.md#components)); `@stufftr/web/components` also registers `StrPost`, `StrDashboard` and `StrAggregate`.

- `src` (a published page, `30078:…` or `naddr1…`) or `.manifest` (the object; JSON in the attribute), `relays`, `.host` (adds to the host's context: the user, `signedIn` and the screen are kept current), `.messages` (`DashboardMessages`)
- `.state`: the page's state now; `str-state-change` (detail `{ changes, state, scope }`) comes from it when it changed
- Parts: `container`, `message`, `error`

```html
<str-dashboard src="30078:<pubkey>:stufftr:my-page"></str-dashboard>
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
