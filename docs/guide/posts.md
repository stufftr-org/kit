# Posts and feeds

`<str-post>` writes, edits and shows a post; `<str-post-feed>` lists posts from relays.
Both come with `@stufftr/web` and the CDN bundle.
The full list of properties, events and parts is in the [web README](https://github.com/stufftr-org/kit/blob/main/packages/web/README.md#str-post); this page shows how they are used.
In React they are `StrPost` and `NostrPostFeed` ([React and Next.js](/guide/react.md)); without our UI, the same logic is `@stufftr/posts` ([Your own UI](/guide/headless.md)).

```html
<script type="module" src="https://stufftr-org.github.io/kit/stufftr.js"></script>

<!-- A form for a note (no post type: kind 1) -->
<str-post mode="compose"></str-post>

<!-- One post, loaded by its address -->
<str-post mode="view" address="30023:<pubkey>:<d-tag>"></str-post>

<!-- Notes from relays -->
<str-post-feed kinds="[1]" limit="20"></str-post-feed>
```

## Writing a post

Without `post-type` the form writes a kind 1 note; with one, the post type's fields.

### Attributes and properties

- `mode` - `compose` (default), `edit` or `view`
- `post-type` (`postType`) - A post type's id, or a published manifest's address (`30078:<pubkey>:stufftr:<id>`, fetched from relays); events published with a published address link it with an `a` tag.
  Composing with no `postType`, no `event` and nothing placed inside writes a kind 1 note
- `event` (property) - The event edited or shown; `address` loads it from relays (in view mode, also `events`, its versions, and `shown`, the one shown)
- `values` (property) - Field values to start with (prefill)
- `relays` - Where to publish and read.
  Default: the signer's write relays, the author's NIP-65 write relays and the default relays
- `format` - The publish format (`publishFormats` entry)
- `replyTo` (property) - The event replied to and its root (`{ replyToEventId, replyToPubkey, rootEventId, rootPubkey, rootAddress }`; an addressable root makes the reply a NIP-22 comment, kind 1111); shown above the post unless `hideParts` has `reply`, editable with `editable: true` in it
- `d-tag` (`dTag`) - d-tag for an addressable post; editing an addressable `event`, its own (a new version of it)
- `readonly-fields` (`readonlyFields`) - Field ids shown with their value, not editable
- `extra-tags` (`extraTags`) - `tagname:value, …` added to every event
- `hide-parts` (`hideParts`) - Parts left out, e.g. `header` (the post type's name and description, as a reply box does) and `menu` (the "⋯" menu: what's on this device, Embed / Share)
- `drafts` - Offer "Save draft": the values go to the outbox (`@stufftr/local`), unsigned, with their photos to upload later; `draft-id` (`draftId`) names the draft it was opened from (`openDraft(item)`), replaced when saved and removed once published
- `upload-later` (`uploadLater`) - Offer "Upload later" at file fields: the post waits in the outbox until its files are up
- `schedule` - Offer "Publish at": the post is signed now and waits in the outbox until then (sent while the app is open, else when it opens; `ensureOutboxRunner()` at app start)
- `setComposerDefaults({ drafts?, schedule?, uploadLater? })` (`@stufftr/web`) turns these on for every post the page creates, also those packages open themselves (a list's "Add" dialog, `composeLinked`); a post's own attributes still decide for it
- `messages` (property) - Override the text (`DEFAULT_POST_MESSAGES`)
- `publisher` (property) - Publishes the post instead of `publishPost`: a function receiving `{ post, values, ... }` and returning `{ events, afterPublishErrors }`, for an app that wants the unsigned event or publishes itself

Publishing follows the device's advanced mode (`advancedMode()`): the post type may publish any kind and a custom `d` tag on kind 30078 (normal mode allows only the kinds in [Manifest reference](/reference/manifest.md), Kinds in normal mode); the signer stays the last check.

### Events

- `str-post-published` - The post was signed and published: `event.detail = { events, afterPublishErrors }`
- `str-post-queued` - The post waits in the outbox (a timed post, or files uploading later): `event.detail` is the outbox item
- `str-post-status` - How publishing goes (`{ state, message?, sendAt? }`)
- `str-state-change` - The values as they're typed

### Publishing

Its button publishes with `publishPost` of `@stufftr/posts`, which runs plugins' publish hooks: actions can publish related events before the post and link them (e.g. the manifest's `create-venue-page` creates the venue's wiki page and adds its `a` tag), and show what they'll do next to the publish button, with the consent tickboxes ([Manifest reference](/reference/manifest.md), Actions).
While publishing it shows the running step (uploads, linked pages, signing), waits for running uploads, says when it waits for the signer, and "Published, but: …" for after-publish steps that failed.
An app with its own `publisher` that publishes itself runs the actions with `runBeforePublish` and adds their tags with `withTags` (both from `@stufftr/web`).

### Example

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

- `show-tags` (or `show-kind`) - Show a collapsed "All data" section with the event's kind, author, ID, creation time, all tags and raw content (boolean).
  Fields are always shown in the post type's format; this adds the full view for whoever needs it
- `editable` - Show an "Edit" button on the event (boolean, see [Editing a post](#editing-a-post))
- `hideParts: ["menu"]` - Without the "⋯" menu in the header.
  The menu copies the author's npub, the post's naddr (addressable) or nevent (with the relays it was found on) and its JSON, and opens a raw-data panel: author, kind, d tag, every tag, the naddr/nevent, the relays, the JSON and the signature (`<str-post-menu>`, its data from `rawEventData` in `@stufftr/posts`).
  `menuMessages` (property) overrides its text (`DEFAULT_POST_MENU_MESSAGES`)
- `hide-fields` (`hideFields`) - Field ids not drawn in any mode, neither view nor input (e.g. what the page around it shows already, or a value a preset fills); still published with their value
- `interactionEvents` (property) - Update-comment replies merged into the displayed event (see [Editing a post](#editing-a-post)); `trustedEditors`

The post type is `postType`, else the one the event names (its manifest's `a` tag, else its manifest label), else its kind's: a note is drawn with the standard kind 1 post type.


## Editing a post

Set `editable` to show an "Edit" button.
The button's behaviour depends on the event kind:

| Event kind                    | Edit mechanism                                                                                                                                                                                                                                                                                                                                     |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Addressable** (30000–39999) | Opens an inline editor pre-filled with current values. For the event's author, it publishes a replacement event (NIP-33 overwrite). Anyone else's changes are published as an update comment, a NIP-22 comment (kind 1111) naming the event's address, so it stays with the next versions: applied for the event's editors, a suggestion otherwise. |
| **Kind 1**                    | Opens an inline editor pre-filled with current values. It publishes a kind-1 _update-comment_ reply in the format `update:{fieldId}:{value}` (one changed field per line). The view applies these comments client-side so the post appears updated, while the comment remains visible as plain text in other Nostr clients. |

Update comments apply when the event's editors wrote them (`eventEditors`): its author, the people it names in `p` tags with an editor role (`host`, `co-host`, `organizer`, `editor`, as NIP-52 events list organizers), and the view's `trustedEditors` (e.g. the maintainer of the calendar an agenda shows).
Others' update comments are suggested changes (`suggestedUpdates`): the view lists them with who suggested what, and each viewer can show the event with one applied ("Show with this change", only for them, nothing is published; `applyUpdateCommentsToEvent`'s `accepted`).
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
  import "https://stufftr-org.github.io/kit/stufftr.js";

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

Display a feed of Nostr events.
Filters go straight into the relay `REQ` (see [Filtering in the CDN docs](https://github.com/stufftr-org/kit/blob/main/packages/cdn/README.md#filtering-str-post-feed)).

### Attributes

- `kinds` - JSON array of event kinds (e.g. `"[1, 30023]"`)
- `authors` - Whose posts: pubkeys (hex or `npub1…`), addresses of lists of people, or both, as a JSON array or separated by commas, e.g. `authors="30000:<pubkey>:scene"` (see [authors from lists](#authors-from-lists))
- `ids`, `since`, `until`, `limit`, `search` - Standard filter fields
- `filter-tags` - Tag filters as a string (e.g. `"#g:u09tvw"`); `tagFilters` takes an object
- `manifest-ref` - Address of a published manifest to render posts with
- `show-tags` (or `show-kind`) - Show each post's collapsed "All data" section
- `comments-enabled`, `reactions-enabled` - Comments (kind-1 replies to notes, NIP-22 comments on other kinds) and reactions (NIP-25, with `k` and, on addressable events, `a`)
- `exclude-fields` - JSON array of field IDs to hide
- `editable` - Edit button on the author's addressable posts
- `hide-menu` - Posts without their "⋯" menu (see `<str-post>`); `menuMessages` overrides its text
- `filter-bar` - The reader can remove and change its filters ([removable filters](#removable-filters)); `lockFilters`, `hostLockFilters`, `filterMessages`

### Authors from lists

A follow set (NIP-51, kind 30000), a starter pack (39089) or a follow list (`3:<pubkey>:`) gives the people in its `p` tags, so an app's trusted publishers can be a list others maintain instead of hard-coded keys.
Several lists are their union, and a list may name other lists with `a` tags (each moderator keeps their own).
The newest versions count; the feed loads again when one adds or removes people.
A list that isn't found or is empty shows no posts.
Only public items are read.
`<str-calendar-agenda>` takes the same; `resolvePeople(source)` of `@stufftr/signer` resolves one in code.

`<str-post-gallery>` (`@stufftr/web/gallery`) is the same feed shown as its posts' photos and videos (`<str-media-gallery>`; import `@stufftr/plugin-media/stub` or `/web` so it loads); `self` (an address or event id) puts that post's own media first.

### Removable filters

With `filter-bar`, a feed shows its scope as chips the reader can remove (×) and add to, to see beyond a community: `authors` (People), the area (`#g`) and the topic (`#t`); a list's structural filters (the post it's about, `#a`/`#e`, kinds) are never shown.
The reader's change is the feed's own: its props stay as given, and "Reset to the community" goes back to them.
While the reader has widened it, the spam filter (`filterSpam` of `@stufftr/posts`; the web of trust of #571 registers it) is on, and the reader can turn it off.
`lockFilters` (`true`, or names: `authors`, `area`, `topic`, `calendar`) is the manifest's lock and `hostLockFilters` the host app's, which wins; a locked filter has no ×.
`filterMessages` overrides the bar's text (`ListFiltersMessages`).
On a page, `StrFeed` and `StrAgenda` show the bar, and the host app locks them with `/host/lockFilters` (`<str-dashboard .host=${{ lockFilters: true }}>`).
`<str-list-filters>` (`@stufftr/web/list-filters`) is the bar itself: `.scope`, `.override`, `.filters`, `.locked`, `spam-off`; it fires `str-scope-change` (`{ override, spamOff }`); parts `container`, `button`, `input`.

### Properties

- `relays: string[]` - Relays to read from.
  Default: when `authors` is set (up to 10), their NIP-65 relays plus the default relays, so posts published only to the authors' own relays are found; otherwise the default relays
- `manifest`, `commentManifest`, `reactionOptions`, `filters` (advanced: several REQ filters)

### Events

- `str-post-interaction-published` - A comment or reaction was published

### Example

```html
<!-- Feed from specific authors (read from their own relays) -->
<str-post-feed authors='["pubkey1", "pubkey2"]' kinds="[1]" limit="20"></str-post-feed>

<!-- Feed with a hashtag filter -->
<str-post-feed kinds="[1]" filter-tags="#t:nostr" limit="10"></str-post-feed>
```

## Next

- [Post types and pages](/guide/post-types.md): your own post types, and pages of components
- [Components](/components/): every component a post type or page can place
