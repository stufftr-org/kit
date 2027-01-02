# Posts and feeds

`<str-post>` writes, edits and shows a post; `<str-post-feed>` lists posts from relays.
Both come with `@stufftr/web` and the CDN bundle.
This page shows how they are used; [`<str-post>` in full](#str-post-in-full) has every property, event and part.
In React they are `StrPost` and `NostrPostFeed` ([React and Next.js](/guide/react.md)); without our UI, the same logic is `@stufftr/posts` ([Your own UI](/guide/headless.md)).

```html
<script type="module" src="https://stufftr.org/kit/stufftr.js"></script>

<!-- A form for a note (no post type: kind 1) -->
<str-post mode="compose"></str-post>

<!-- One post, loaded by its address -->
<str-post mode="view" address="30023:<pubkey>:<d-tag>"></str-post>

<!-- Notes from relays -->
<str-post-feed kinds="[1]" limit="20"></str-post-feed>
```

## Writing a post

Without `post-type` the form writes a kind 1 note; with one, the post type's fields.
Publish checks the values, runs the post type's actions and the plugins' publish hooks, asks the signer, and sends; `str-post-published` says when it's done.
Every attribute, property and event is under [`<str-post>` in full](#str-post-in-full).

```html
<str-post id="composer" mode="compose"></str-post>

<script type="module">
  import '@stufftr/web';
  import { registerEnvelope } from '@stufftr/manifest/envelopeRegistry';

  const composer = document.getElementById('composer');

  composer.addEventListener('str-post-published', (e) => {
    console.log('Published:', e.detail.events);
  });

  // An app's own post type, known by its id without relays
  registerEnvelope({
    $schema: "stufftr:manifest@0.1.0",
    id: "custom-v1",
    version: "1.0.0",
    metadata: { name: "Custom post" },
    body: [{ format: "json-render@0.24", spec: { root: "post", elements: { post: { type: "StrPost", props: {}, children: [...] }, ... } } }],
  });
  composer.postType = "custom-v1";
</script>
```

## Filling in and locking fields

A post type shows and hides its fields with `visible` ([Manifest reference](/reference/manifest.md#showing-and-hiding)); the page that places the form decides the rest at run time:

- `values`: values to start with, e.g. a place picked on a map, or the post the user came from
- `readonly-fields` (`readonlyFields`): fields shown with their value, not editable
- `hide-fields` (`hideFields`): fields not drawn; still published with their value

```html
<str-post id="composer" mode="compose" post-type="review-v1"></str-post>

<script>
  const composer = document.getElementById("composer");

  // Make fields read-only
  composer.readonlyFields = ["author"];

  // Pre-fill field values
  composer.values = {
    title: "Default Title",
    content: "Pre-filled content...",
    geohash: "u09tvw", // From OSM map selection
  };
</script>
```

| What                | Use                                                         | Why                                          |
| ------------------- | ----------------------------------------------------------- | -------------------------------------------- |
| Draft-only fields   | Manifest `visible: { "$state": "/host/mode", "neq": "view" }` | Permanent business rule                    |
| Admin/system fields | Component `readonlyFields` + `values`                       | Shown, not editable                          |
| OSM-derived data    | Manifest `visible: false` + Component `values`              | User doesn't enter; filled programmatically  |
| Conditional display | Component `readonly-fields`, `hideFields`                   | Runtime decision (user role, context)        |
| Default values      | The value schema's `default` in manifest                   | Static defaults                              |
| Dynamic pre-fill    | Component `values`                                          | Data from context (OSM, previous post, etc.) |

`visible` only shows and hides: published values are public.

## Showing a post

In view mode `<str-post>` shows the post in its card: author and time, the event's actions and the "⋯" menu, its source line, linked posts, update comments and suggested changes.
`show-tags` adds the event's raw data, `hide-parts` leaves parts out ([in full](#str-post-in-full)).

## Editing a post

The "⋯" menu has "Edit", or "Suggest changes" for somebody else's post, and brings the form below the post into view.
Where the menu is hidden, `editable` shows an "Edit" button on the card instead.
What it does depends on the event kind:

| Event kind                    | Edit mechanism                                                                                                                                                                                                                                                                                                                                     |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Addressable** (30000–39999) | Opens an inline editor pre-filled with current values. For the event's author, it publishes a replacement event (NIP-33 overwrite). Anyone else's changes are published as an update comment, a NIP-22 comment (kind 1111) naming the event's address, so it stays with the next versions: applied for the event's editors, a suggestion otherwise. |
| **Kind 1**                    | Opens an inline editor pre-filled with current values. It publishes a kind-1 _update-comment_ reply in the format `update:{fieldId}:{value}` (one changed field per line). The view applies these comments client-side so the post appears updated, while the comment remains visible as plain text in other Nostr clients. |

Places, people, linked pages and dates are written as names with links, e.g. `update:performers:nostr:naddr1…; Faust`, and `-` for none. Only tables and values kept as JSON can't be changed with a comment: the editor shows them without an input.

Update comments apply when the event's editors wrote them (`eventEditors`): its author, the people it names in `p` tags with an editor role (`host`, `co-host`, `organizer`, `editor`, as NIP-52 events list organizers), and the view's `trustedEditors` (e.g. the maintainer of the calendar an agenda shows).
Others' update comments are suggested changes (`suggestedUpdates`): the view lists them with who suggested what, and each viewer can show the event with one applied ("Show with this change", only for them, nothing is published; `withUpdates`' `accepted`).
Comments on a note are kind-1 replies (NIP-10); on any other event NIP-22 comments (kind 1111), which on an addressable event name its address (`A`; `replyTo`'s `rootAddress`), so they stay with the event when it's republished.
See [Nostr conventions](/reference/nostr-conventions.md#comments).

When the user clicks "Edit", a cancelable `str-post-edit-request` CustomEvent is dispatched:

```typescript
element.addEventListener("str-post-edit-request", (e) => {
  // e.detail = { event: DisplayableEvent, dTag?: string }
  // Call e.preventDefault() to suppress the inline editor and handle editing yourself
});
```

To edit elsewhere, open a `StrPost` with `mode="edit"` and the `event`: it starts with the event's values, and an addressable event's new version keeps its `d` tag.

### Update comments in the view

To render existing update-comment replies into the merged view, pass them via the `interactionEvents` property:

```js
viewer.event = originalEvent;
viewer.interactionEvents = updateCommentReplies;
```

### Example

```html
<str-post id="viewer" mode="view" editable show-tags></str-post>

<script type="module">
  import "https://stufftr.org/kit/stufftr.js";

  const viewer = document.getElementById("viewer");

  // Optional: intercept the edit request instead of using the built-in editor
  viewer.addEventListener("str-post-edit-request", (e) => {
    e.preventDefault(); // suppress the inline editor
    console.log("Edit requested for", e.detail.event);
  });

  viewer.event = {
    id: "...",
    kind: 1,
    pubkey: "...",
    created_at: 1703865600,
    tags: [],
    content: "Great venue!",
    sig: "...",
  };
</script>
```

If the event names a published manifest (NIP-78 `a` tag, e.g. `["a", "30078:author:stufftr:review-v1"]`), it is fetched from relays and draws the post.

## Feeds

<!--@include: ../../packages/web/README.md#str-post-feed-->

## `<str-post>` in full

<!--@include: ../../packages/web/README.md#str-post-->

## Next

- [Post types and other manifests](/guide/post-types.md): your own post types, and components put together
- [Components](/components/): every component a manifest can place
