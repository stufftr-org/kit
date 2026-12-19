# stufftr Usage Guide

Complete guide for using stufftr packages in your projects.

## Overview

stufftr provides a manifest-driven architecture for creating and viewing complex Nostr content.
This guide covers installation, setup, and usage for each package.

---

## Package Overview

| Package                 | Use Case             | Best For                            |
| ----------------------- | -------------------- | ----------------------------------- |
| **@stufftr/manifest** | Headless logic      | Server-side, custom implementations |
| **@stufftr/core**    | Nostr helpers        | Events and NIP helpers, no dependencies |
| **@stufftr/signer**  | Signing & publishing | Browser-based signing with NIP-07   |
| **@stufftr/plugins** | Plugin system        | Creating custom UI plugins          |
| **@stufftr/posts**   | Posts without a UI   | Your own UI: publish, threads, feeds ([README](./packages/posts/README.md)) |
| **@stufftr/web**     | Web Components       | Any web project, framework-agnostic |
| **@stufftr/react**   | React components     | React, Next.js applications         |

---

## @stufftr/core

Pure TypeScript logic for manifest validation and event coordination.
Zero dependencies.

### Installation

```bash
npm install @stufftr/core
```

### Basic Usage

```typescript
import { coordinateEvents } from "@stufftr/manifest/coordinator";
import type { Envelope } from "@stufftr/manifest/envelope";
import { loadEnvelope } from "@stufftr/manifest/envelopeLoader";

// 1. Define your manifest: an envelope around a json-render spec (MANIFEST.md)
const envelope: Envelope = {
  $schema: "stufftr:manifest@0.1.0",
  id: "my-app-v1",
  version: "1.0.0",
  metadata: { name: "My app's post" },
  body: [
    {
      format: "json-render@0.24",
      spec: {
        root: "post",
        elements: {
          post: {
            type: "StrPost",
            props: { publishFormats: [{ id: "note", label: "Note", kinds: [1], default: true }] },
            children: ["content"],
          },
          content: {
            type: "StrTextarea",
            props: { type: "string", mapTo: [{ kind: 1, target: "content" }], required: true },
            children: [],
          },
        },
      },
    },
  ],
};

// 2. Load it: the post headless code reads, and the issues found
const { post: manifest, issues } = loadEnvelope(envelope);
if (!manifest || issues.some((i) => i.severity === "fatal" || i.severity === "event")) {
  throw new Error(issues.map((i) => `${i.code} ${i.path}`).join("; "));
}

// 3. Create events from form data
const result = coordinateEvents(
  manifest,
  { content: "Hello, Nostr!" },
  {
    pubkey: "your-pubkey-hex",
    createdAt: Math.floor(Date.now() / 1000),
  },
);

if (result.success) {
  const { events } = result.data;
  // Sign and publish events...
}
```

### API Reference

#### `coordinateEvents(manifest, formData, options)`

Creates unsigned Nostr events based on manifest and form data.

**Parameters:**

- `manifest: NostrPostManifest` - The post of your manifest (`loadEnvelope(envelope).post`, or `builtInPost(envelope)`)
- `formData: Record<string, unknown>` - Form data matching manifest fields
- `options: { pubkey: string, createdAt: number }` - Event metadata

**Returns:**

```typescript
{
  success: true,
  data: { events: UnsignedNostrEvent[] }
} | {
  success: false,
  error: string
}
```

#### `validateManifest(manifest)`

Validates a loaded post's structure (`loadEnvelope` runs it, with the envelope's own checks).

**Parameters:**

- `manifest: NostrPostManifest` - Manifest to validate

**Returns:**

```typescript
{ success: true } | { success: false, error: string }
```

#### `getFieldsByKind(manifest, kind)`

Returns all fields that map to a specific event kind.

**Parameters:**

- `manifest: NostrPostManifest`
- `kind: number` - Event kind (1, 30078, 30023, etc.)

**Returns:**

```typescript
PostField[]
```

#### `getRequiredFields(manifest)`

Returns all required fields from a manifest.

**Parameters:**

- `manifest: NostrPostManifest`

**Returns:**

```typescript
PostField[]
```

### Advanced: Working with NIP-78

```typescript
import { setNip78Value, getNip78Value } from "@stufftr/manifest/nip78";

const data = {};
setNip78Value(data, "venue.name", "Mario's");
setNip78Value(data, "venue.location.lat", 40.7128);

console.log(data);
// { venue: { name: "Mario's", location: { lat: 40.7128 } } }

const name = getNip78Value(data, "venue.name"); // "Mario's"
```

---

## @stufftr/signer

NIP-07 browser extension integration for signing and publishing events.

### Installation

```bash
npm install @stufftr/signer
```

### Basic Usage

```typescript
import { NostrSigner } from "@stufftr/signer";

const signer = new NostrSigner();

// Check if extension is available
if (await signer.isAvailable()) {
  // Get public key
  const pubkey = await signer.getPublicKey();

  // Sign an event
  const signedEvent = await signer.signEvent(unsignedEvent);

  // Publish to relays
  await signer.publishEvent(signedEvent, [
    "wss://relay.damus.io",
    "wss://relay.primal.net",
  ]);
}
```

### API Reference

#### `isAvailable()`

Check if NIP-07 extension is available.

**Returns:** `Promise<boolean>`

#### `getPublicKey()`

Get user's public key from extension.

**Returns:** `Promise<string>` - Hex-encoded public key

#### `signEvent(event)`

Sign an unsigned event.

**Parameters:**

- `event: UnsignedNostrEvent`

**Returns:** `Promise<NostrEvent>` - Signed event

#### `publishEvent(event, relays)`

Publish a signed event to relays.

**Parameters:**

- `event: NostrEvent` - Signed event
- `relays: string[]` - Array of relay URLs

**Returns:** `Promise<void>`

---

## @stufftr/web

Framework-independent Web Components built with Lit.

### Installation

```bash
npm install @stufftr/web
```

### Basic Usage

```html
<!DOCTYPE html>
<html>
  <head>
    <script type="module">
      import "@stufftr/web";
    </script>
  </head>
  <body>
    <!-- Composer for creating posts -->
    <str-post-composer></str-post-composer>

    <!-- View single event -->
    <str-post-view></str-post-view>

    <!-- Feed of events -->
    <str-post-feed kinds="[1]" limit="20"></str-post-feed>
  </body>
</html>
```

### Components

#### `<str-post-composer>`

Create and publish Nostr posts.

**Attributes:**

- `manifest-ref` - Address of a published manifest (`30078:<pubkey>:stufftr:<id>`), fetched from relays
- `auto-publish` - Sign and publish the post itself (boolean).
  Without it the composer only emits `str-post-submit`
- `pubkey` - Author's public key (with `auto-publish` it's read from the signer when not set)
- `d-tag` - d-tag for an addressable post (to update an existing one)
- `exclude-fields`, `readonly-fields` - JSON arrays of field IDs
- `extra-tags` - Extra tags added to the post
- `default-format-id`, `hide-publish-format-selector` - Publish format choice
- `hide-header` - Leave out the manifest's name and description above the form (e.g. a reply box)
- `reply-to-event-id`, `reply-to-pubkey`, `root-event-id`, `root-pubkey`, `root-address` (an addressable root: the reply is a NIP-22 comment, kind 1111), `show-reply-target`, `editable-reply-target` - Replies
- `drafts` - Offer "Save draft": the form goes to the outbox (`@stufftr/local`), unsigned, with its photos to upload later
- `setComposerDefaults({ drafts?, schedule?, uploadLater? })` (`@stufftr/web`) turns these on for every composer the page creates, also those packages open themselves (a list's "Add" dialog, `composeLinked`); a composer's own attributes still decide for it
- `upload-later` - Offer "Upload later, on wifi" in media fields: the post waits in the outbox until its photos are up
- `advanced` - Advanced mode: the manifest may publish any kind and a custom `d` tag on kind 30078 (normal mode allows only the kinds in MANIFEST.md, Kinds in normal mode); the signer stays the last check
- `schedule` - Offer "Publish at": the post is signed now and waits in the outbox until then (sent while the app is open, else when it opens; `ensureOutboxRunner()` at app start)
- `draft-id` - The draft being edited (`openDraft(item)` gives it with `manifest`/`manifestRef`, `prefill` and `dTag`): saving replaces it, publishing removes it

**Properties:**

- `manifest: NostrPostManifest` - Set the manifest programmatically
- `prefill: Record<string, unknown>` - Initial field values
- `relays: string[]` - Where to publish.
  Default: the signer's write relays, the author's NIP-65 write relays and the default relays

**Events:**

- `str-post-published` - With `auto-publish`: the post was signed and published
  ```typescript
  event.detail = SignedEvent[]
  ```
- `str-post-queued` - With `auto-publish`, when photos upload later ("Upload later, on wifi" in the media field): the signed post waits in the outbox, `event.detail` is the outbox item
- `str-post-draft-saved` - "Save draft": `event.detail` is the outbox item
- `str-post-submit` - Without `auto-publish`: the post is ready for the app to sign and publish
  ```typescript
  event.detail = { bundle: EventBundle; dTag?: string; formData: Record<string, unknown>; manifest: NostrPostManifest }
  ```
- `str-post-form-change` - A field changed: `event.detail = { formData }`
- `str-post-error` - Validation or publishing failed: `event.detail = { message: string }`

**Publish actions:** with `auto-publish`, actions can publish related events before the post and link them (e.g. the manifest's `create-venue-page` creates the venue's wiki page and adds its `a` tag), and show what they'll do next to the publish button, with the consent tickboxes (MANIFEST.md, Actions).
An app that publishes `str-post-submit` itself runs them with `runBeforePublish` and adds their tags with `withTags` (both from `@stufftr/web`):

```js
composer.addEventListener("str-post-submit", async (e) => {
  const { bundle, formData, manifest } = e.detail;
  const pubkey = await getPublicKey();
  const { tags } = await runBeforePublish(manifest, formData, { pubkey, publish: publishEvent });
  const post = withTags(bundle, tags); // then sign and publish post.events
});
```

**Example:**

```html
<str-post-composer id="composer"></str-post-composer>

<script type="module">
  import '@stufftr/web';
  import { builtInPost } from '@stufftr/manifest/envelopeLoader';

  const composer = document.getElementById('composer');

  composer.addEventListener('str-post-published', (e) => {
    console.log('Published:', e.detail);
  });

  // Set manifest programmatically: the post of an envelope
  composer.manifest = builtInPost({
    $schema: "stufftr:manifest@0.1.0",
    id: "custom-v1",
    version: "1.0.0",
    metadata: { name: "Custom post" },
    body: [{ format: "json-render@0.24", spec: { root: "post", elements: { post: { type: "StrPost", props: {}, children: [...] }, ... } } }],
  });
</script>
```

#### `<str-post-view>`

Display a single Nostr event with automatic field rendering based on manifest.

**Attributes:**

- `show-tags` (or `show-kind`) - Show a collapsed "All data" section with the event's kind, author, ID, creation time, all tags and raw content (boolean).
  Fields are always shown in the manifest's format; this adds the full view for whoever needs it
- `editable` - Show an "Edit" button on the event (boolean, see [Inline Editing](#inline-editing))
- `hide-menu` - Without the "⋯" menu in the header.
  The menu copies the author's npub, the post's naddr (addressable) or nevent (with the relays it was found on) and its JSON, and opens a raw-data panel: author, kind, d tag, every tag, the naddr/nevent, the relays, the JSON and the signature (`<str-post-menu>`, its data from `rawEventData` in `@stufftr/posts`).
  `menuMessages` (property) overrides its text (`DEFAULT_POST_MENU_MESSAGES`)

**Properties:**

- `event: DisplayableEvent` - Event to display
- `manifest: NostrPostManifest` - Manifest to guide field rendering (optional, auto-fetched from event via NIP-78 if not provided)
- `messages: Partial<RawDataMessages & EditMessages & SuggestionMessages>` - Override the "All data" section's, the edit form's and the suggested changes' text (e.g. translations; `DEFAULT_EDIT_MESSAGES`, `DEFAULT_SUGGESTION_MESSAGES`)
- `interactionEvents: DisplayableEvent[]` - Kind-1 update-comment replies that should be merged into the displayed event (see [Inline Editing](#inline-editing))

**Field Visibility**

A field's element is shown unless its `visible` condition says otherwise ([MANIFEST.md](./MANIFEST.md#showing-and-hiding)):

- no `visible` (default) — Field is shown to viewers
- `"visible": { "$state": "/host/mode", "neq": "view" }` — Field is shown while composing, not to viewers (e.g., author draft notes)

**Inline Editing**

Set `editable` to show an "Edit" button.
The button's behaviour depends on the event kind:

| Event kind                    | Edit mechanism                                                                                                                                                                                                                                                                                                                                     |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Addressable** (30000–39999) | Opens an inline composer pre-filled with current values. For the event's author, on submit the component publishes a replacement event (NIP-33 overwrite). Anyone else's changes are published as an update comment, a NIP-22 comment (kind 1111) naming the event's address, so it stays with the next versions: applied for the event's editors, a suggestion otherwise. |
| **Kind 1**                    | Opens an inline composer pre-filled with current values. On submit the component publishes a kind-1 _update-comment_ reply in the format `update:{fieldId}:{value}` (one changed field per line). The view applies these comments client-side so the post appears updated, while the comment remains visible as plain text in other Nostr clients. |

Update comments apply when the event's editors wrote them (`eventEditors`): its author, the people it names in `p` tags with an editor role (`host`, `co-host`, `organizer`, `editor`, as NIP-52 events list organizers), and the view's `trustedEditors` (e.g. the maintainer of the calendar an agenda shows).
Others' update comments are suggested changes (`suggestedUpdates`): the view lists them with who suggested what, and each viewer can show the event with one applied ("Show with this change", only for them, nothing is published; `applyUpdateCommentsToEvent`'s `accepted`).
Comments on a note are kind-1 replies (NIP-10); on any other event NIP-22 comments (kind 1111), which on an addressable event name its address (`A`; the composer's `root-address`), so they stay with the event when it's republished.
See [NOSTR_CONVENTIONS.md](./NOSTR_CONVENTIONS.md#comments).

When the user clicks "Edit", a cancelable `str-post-edit-request` CustomEvent is dispatched:

```typescript
element.addEventListener("str-post-edit-request", (e) => {
  // e.detail = { event: DisplayableEvent, dTag?: string }
  // Call e.preventDefault() to suppress the inline composer and handle editing yourself
});
```

To edit in your own composer, `extractPrefillFromEvent(event, manifest)` (from `@stufftr/web` and the CDN bundle) gives the event's values as form data: set it as the composer's `prefill`, with the event's `dTag` for an addressable event.

**Feeding update-comments into the view:**

To render existing update-comment replies into the merged view, pass them via the `interactionEvents` property.
Only events from the same author as the original event are trusted:

```js
viewer.event = originalEvent;
viewer.interactionEvents = updateCommentReplies; // kind-1 events from same pubkey
```

**Example:**

```html
<str-post-view id="viewer" editable show-tags="true"></str-post-view>

<script type="module">
  import { builtInPost } from "https://stufftr-org.github.io/kit/stufftr.js";

  const viewer = document.getElementById("viewer");

  // Optional: intercept the edit request instead of using the built-in composer
  viewer.addEventListener("str-post-edit-request", (e) => {
    e.preventDefault(); // suppress inline composer
    console.log("Edit requested for", e.detail.event);
  });

  viewer.manifest = builtInPost({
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
              props: { publishFormats: [{ id: "default", label: "Default", kinds: [1], default: true }] },
              children: ["review"],
            },
            review: {
              type: "StrTextarea",
              props: { type: "string", mapTo: [{ kind: 1, target: "content" }] },
              children: [],
            },
          },
        },
      },
    ],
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

**With NIP-78 Auto-Fetch:**

If the event includes a manifest reference (NIP-78 `a` tag), the view component automatically fetches and applies the manifest:

```html
<str-post-view id="viewer"></str-post-view>

<script>
  // Event includes ["a", "30078:author:review-v1"] tag
  // View component will auto-fetch the manifest from Nostr
  viewer.event = eventWithManifestRef;
</script>
```

#### `<str-post-feed>`

Display a feed of Nostr events.
Filters go straight into the relay `REQ` (see [Filtering in the CDN docs](./packages/cdn/README.md#filtering-str-post-feed)).

**Attributes:**

- `kinds` - JSON array of event kinds (e.g. `"[1, 30023]"`)
- `authors` - Whose posts: pubkeys (hex or `npub1…`), addresses of lists of people, or both, as a JSON array or separated by commas, e.g. `authors="30000:<pubkey>:scene"` (see [authors from lists](#authors-from-lists))
- `ids`, `since`, `until`, `limit`, `search` - Standard filter fields
- `filter-tags` - Tag filters as a string (e.g. `"#g:u09tvw"`); `tagFilters` takes an object
- `manifest-ref` - Address of a published manifest to render posts with
- `show-tags` (or `show-kind`) - Show each post's collapsed "All data" section
- `comments-enabled`, `reactions-enabled` - Comments (kind-1 replies to notes, NIP-22 comments on other kinds) and reactions (NIP-25, with `k` and, on addressable events, `a`)
- `exclude-fields` - JSON array of field IDs to hide
- `editable` - Edit button on the author's addressable posts
- `hide-menu` - Posts without their "⋯" menu (see `<str-post-view>`); `menuMessages` overrides its text
- `filter-bar` - The reader can remove and change its filters ([removable filters](#removable-filters)); `lockFilters`, `hostLockFilters`, `filterMessages`

<a id="authors-from-lists"></a>
**Authors from lists:** a follow set (NIP-51, kind 30000), a starter pack (39089) or a follow list (`3:<pubkey>:`) gives the people in its `p` tags, so an app's trusted publishers can be a list others maintain instead of hard-coded keys.
Several lists are their union, and a list may name other lists with `a` tags (each moderator keeps their own).
The newest versions count; the feed loads again when one adds or removes people.
A list that isn't found or is empty shows no posts.
Only public items are read.
`<str-calendar-agenda>` takes the same; `resolvePeople(source)` of `@stufftr/signer` resolves one in code.

`<str-post-gallery>` (`@stufftr/web/gallery`) is the same feed shown as its posts' photos and videos (`<str-media-gallery>`; import `@stufftr/plugin-media/stub` or `/web` so it loads); `self` (an address or event id) puts that post's own media first.

<a id="removable-filters"></a>
**Removable filters (#700):** with `filter-bar`, a feed shows its scope as chips the reader can remove (×) and add to, to see beyond a community: `authors` (People), the area (`#g`) and the topic (`#t`); a list's structural filters (the post it's about, `#a`/`#e`, kinds) are never shown.
The reader's change is the feed's own: its props stay as given, and "Reset to the community" goes back to them.
While the reader has widened it, the spam filter (`filterSpam` of `@stufftr/posts`; the web of trust of #571 registers it) is on, and the reader can turn it off.
`lockFilters` (`true`, or names: `authors`, `area`, `topic`, `calendar`) is the manifest's lock and `hostLockFilters` the host app's, which wins; a locked filter has no ×. `filterMessages` overrides the bar's text (`ListFiltersMessages`).
On a page, `StrFeed` and `StrAgenda` show the bar, and the host app locks them with `/host/lockFilters` (`<str-dashboard .host=${{ lockFilters: true }}>`).
`<str-list-filters>` (`@stufftr/web/list-filters`) is the bar itself: `.scope`, `.override`, `.filters`, `.locked`, `spam-off`; it fires `str-scope-change` (`{ override, spamOff }`); parts `container`, `button`, `input`.

**Properties:**

- `relays: string[]` - Relays to read from.
  Default: when `authors` is set (up to 10), their NIP-65 relays plus the default relays, so posts published only to the authors' own relays are found; otherwise the default relays
- `manifest`, `commentManifest`, `reactionOptions`, `filters` (advanced: several REQ filters)

**Events:**

- `str-post-interaction-published` - A comment or reaction was published

**Example:**

```html
<!-- Feed from specific authors (read from their own relays) -->
<str-post-feed authors='["pubkey1", "pubkey2"]' kinds="[1]" limit="20"></str-post-feed>

<!-- Feed with a hashtag filter -->
<str-post-feed kinds="[1]" filter-tags="#t:nostr" limit="10"></str-post-feed>
```

#### A support page (a manifest, no special component)

A page of ways to support a person or project is a post like any other: one addressable event of theirs (e.g. kind 30078 with a fixed d-tag) made with a manifest whose fields are components:
- `StrMarkdown`: an intro;
- `StrPayment`: Lightning zaps and invoices, on-chain Bitcoin;
- `StrLinks`: tip pages as their own buttons.

A payment view zaps the event's author.
Show it with `<str-post-address address="30078:<pubkey>:<d-tag>" .manifest>`, and create or edit it with `<str-post-composer .manifest d-tag="<d-tag>" auto-publish>`.
`<str-dialog-button label="♥ Support">` (`@stufftr/ui`) puts it behind a button.
`examples/support` has the whole page, with a `support-v1` manifest.

#### `<str-dashboard>`

A page of components ([MANIFEST.md](./MANIFEST.md#dashboards)), from `@stufftr/web/render`.
Import the components it may place (`@stufftr/web/components`, `@stufftr/calendar/components`, …: [PLUGINS.md](./PLUGINS.md#components)); `@stufftr/web/components` also registers `StrPost`, `StrDashboard` and `StrAggregate`.

- `src` (a published page, `30078:…` or `naddr1…`) or `.manifest` (the object; JSON in the attribute), `relays`, `.host` (adds to the host's context: the user, `signedIn` and the screen are kept current), `.messages` (`DashboardMessages`)
- `.state`: the page's state now; `str-state-change` (detail `{ changes, state, scope }`) comes from it when it changed
- Parts: `container`, `message`, `error`

#### `<str-dashboard-composer>`

Writes a page, or any manifest, element by element (`<str-spec-editor>`: the elements as a tree, each one's props as a form from its contract) or as raw JSON, from `@stufftr/web/dashboard-composer`: checked while typing, with a preview beside it (below it on a narrow screen) as a new post's form, a post edited, or shown.
Text around the JSON is ignored, so an AI's answer can be pasted whole.

- `.manifest` or `src`: the one to start from; `relays`, `pubkey`, `auto-publish`, `.messages` (`DashboardComposerMessages`)
- `str-post-published` (the event) with `auto-publish`, else `str-post-submit` (`{ event, manifest }`); `str-post-form-change` (`{ manifest, issues }`) after each check; `str-post-error` (`{ message }`)
- Parts: `container`, `input`, `error`, `button`, `primary`, `content`

### Advanced Composer Features

#### Field-Level Controls

Control field visibility at two levels:

1. **Manifest-level** (permanent): an element's `visible` condition in your manifest
2. **Component-level** (runtime): Control at the component via HTML attributes or JavaScript properties

##### Approach 1: Manifest-Level Visibility (Recommended)

Show and hide fields in your manifest with `visible` ([MANIFEST.md](./MANIFEST.md#showing-and-hiding)); an element without it is always shown:

```typescript
const field = (type: string, props: Record<string, unknown>) => ({ type, props, children: [] });

// Elements of the envelope's spec
const elements = {
  review: field("StrTextarea", { label: "Review", type: "string", mapTo: [{ kind: 1, target: "content" }] }),
  // Derived from OSM, don't ask user, don't repeat in view
  geohash: { ...field("StrGeo", { type: "geo", mapTo: [{ kind: 1, target: "tag", tagName: "g" }] }), visible: false },
  // Shown while composing, not in the view
  notes: {
    ...field("StrTextarea", { label: "Notes", type: "string", mapTo: [{ kind: 1, target: "tag", tagName: "notes" }] }),
    visible: { $state: "/host/mode", neq: "view" },
  },
};
```

`visible` only shows and hides; a field that is shown but can't be changed is the composer's `readonlyFields` (below).

##### Approach 2: Component-Level Control (Runtime Override)

Override visibility at the component level via HTML attributes or JavaScript:

**Web Components (HTML attributes):**

```html
<!-- Using HTML attributes -->
<str-post-composer
  manifest="..."
  exclude-fields='["rating", "tags"]'
  readonly-fields='["author"]'
></str-post-composer>
```

**Web Components (JavaScript properties):**

```html
<str-post-composer id="composer" manifest="..."></str-post-composer>

<script>
  const composer = document.getElementById("composer");

  // Hide fields from the form
  composer.excludeFields = ["rating", "tags"];

  // Make fields read-only
  composer.readonlyFields = ["author"];

  // Pre-fill field values
  composer.prefill = {
    title: "Default Title",
    content: "Pre-filled content...",
    geohash: "u09tvw", // From OSM map selection
  };
</script>
```

**React Component:**

```tsx
import { NostrPostComposer } from "@stufftr/react";

export function ReviewForm() {
  const [osmData, setOsmData] = useState({ geohash: "u09tvw", osmId: "123" });

  return (
    <NostrPostComposer
      manifest={venueManifest}
      excludeFields={["geohash", "osm_id"]} // Hidden; filled from osmData
      readonlyFields={["author_id"]}
      prefill={{
        author_id: currentUser.pubkey,
        geohash: osmData.geohash, // From map selection
      }}
    />
  );
}
```

**Properties:**

- `excludeFields: string[]` - Hide specific fields from the form
- `readonlyFields: string[]` - Make fields read-only (displayed but not editable)
- `prefill: Record<string, unknown>` - Pre-populate field values

##### When to Use Each Approach

| Scenario            | Use                                                         | Reason                                       |
| ------------------- | ----------------------------------------------------------- | -------------------------------------------- |
| Draft-only fields   | Manifest `visible: { "$state": "/host/mode", "neq": "view" }` | Permanent business rule                    |
| Admin/system fields | Component `readonlyFields` + `prefill`                      | Shown, not editable                          |
| OSM-derived data    | Manifest `visible: false` + Component `prefill`             | User doesn't enter; filled programmatically  |
| Conditional display | Component `excludeFields`/`readonly-fields`                 | Runtime decision (user role, context)        |
| Default values      | The value schema's `default` in manifest                   | Static defaults                              |
| Dynamic pre-fill    | Component `prefill`                                         | Data from context (OSM, previous post, etc.) |

#### Default values in the manifest

Define default field values in the manifest itself, as the `default` of the field's value schema:

```typescript
const field = (type: string, props: Record<string, unknown>) => ({ type, props, children: [] });

// Elements of the envelope's spec
const elements = {
  post: {
    type: "StrPost",
    props: { publishFormats: [{ id: "default", label: "Default", kinds: [1], default: true }] },
    children: ["title", "rating"],
  },
  title: field("StrTextarea", {
    type: "string",
    schema: { default: "Untitled Post" }, // ← Sets default
    mapTo: [{ kind: 1, target: "content" }],
  }),
  rating: field("StrStars", {
    type: "number",
    schema: { minimum: 1, maximum: 5, default: 3 }, // ← Pre-selected rating
    mapTo: [{ kind: 1, target: "tag", tagName: "rating" }],
  }),
};
```

#### Field Visibility Controls

Control field visibility in edit and view modes:

```typescript
const field = (type: string, props: Record<string, unknown>) => ({ type, props, children: [] });

// Elements of the envelope's spec
const elements = {
  post: {
    type: "StrPost",
    props: { publishFormats: [{ id: "default", label: "Default", kinds: [30023], default: true }] },
    children: ["title", "draft-notes", "author-name"],
  },
  // Shown in editor and viewer
  title: field("StrText", { type: "string", mapTo: [{ kind: 30023, target: "tag", tagName: "title" }] }),
  // Shown in editor, hidden from viewers
  "draft-notes": {
    ...field("StrTextarea", { type: "string", mapTo: [{ kind: 30023, target: "tag", tagName: "notes" }] }),
    visible: { $state: "/host/mode", neq: "view" },
  },
  // Shown; not editable with the composer's readonlyFields={["author-name"]}
  "author-name": field("StrText", { type: "string", mapTo: [{ kind: 30023, target: "content", path: "author" }] }),
};
```

#### OSM Venue Auto-Resolution

The venue plugin (`@stufftr/plugin-venue`) automatically validates and resolves OpenStreetMap data when prefilling venue fields.

**How it works:**

1. When you prefill a venue field with only `osmType` and `osmId` (without geohash/coordinates), the component automatically fetches the complete data from the OSM Nominatim API
2. If resolution fails (invalid OSM ID), an error is displayed
3. The resolved data includes geohash, coordinates, and venue name
4. This validation also happens on prefill to ensure the OSM data is valid

**Example: Minimal OSM Prefill**

```html
<!-- Web Component -->
<str-post-composer id="composer" manifest="venue-manifest">
</str-post-composer>

<script>
  const composer = document.getElementById("composer");

  // Prefill with just OSM identity → auto-resolves coordinates
  composer.prefill = {
    venue: {
      osmType: "way", // node, way, or relation
      osmId: "34633854", // OSM entity ID
      // geohash, lat, lon, name will be fetched automatically
    },
  };
</script>
```

```tsx
// React Component
import { NostrPostComposer } from "@stufftr/react";

export function VenueReview({ osmId, osmType }) {
  return (
    <NostrPostComposer
      manifest={venueManifest}
      prefill={{
        venue: { osmType, osmId },
        // Component auto-resolves coordinates before submit
      }}
    />
  );
}
```

**Error Handling:**

If the OSM ID is invalid or the API request fails, the component displays an error message.
You can also manually validate before submission:

```typescript
// Get reference to the venue input component
const venueInput = document.querySelector("str-venue-input");

// Ensure data is complete before form submission
try {
  await venueInput.ensureComplete();
  // Data is valid and complete
} catch (error) {
  console.error("Venue resolution failed:", error);
}
```

### Theming

The components share one visual language from `@stufftr/ui` (Material 3 style tokens and primitives).
A page restyles them on three levels; see `packages/ui/README.md` for every token.

1. **Tokens**: CSS custom properties, inherited into every component:

```css
:root {
  --str-color-primary: #0b57d0;
  --str-font-size: 15px;
  --str-radius: 12px;
}
.dark {
  --str-color-primary: #a8c7fa; /* the dark theme's value */
}
```

2. **Parts**: `::part()` with the shared part names (`card`, `header`, `button`, `primary`, `input`, `chip`, …):

```css
str-post-view::part(card) {
  border-left: 4px solid var(--str-color-primary);
}
```

3. **Full override**: add CSS to a component, or replace all its styles:

```js
import { registerStyles, unstyled } from '@stufftr/ui';
registerStyles('str-post-composer', '.str-button { text-transform: uppercase; }');
registerStyles('*', myStyles, { mode: 'replace' }); // every component
```

Dark mode is applied when an ancestor has the class `dark` (`followColorScheme` of `@stufftr/ui/web` sets it from a light / dark / system choice):

```html
<div class="dark">
  <str-post-composer></str-post-composer>
</div>
```

---

## @stufftr/react

React hooks and components for React and Next.js applications.

### Installation

```bash
npm install @stufftr/react
```

### Hooks

#### `useNostrAuth()`

Handle Nostr authentication with NIP-07 extension.

**Returns:**

```typescript
{
  pubkey: string | null;
  login: () => Promise<void>;
  logout: () => void;
  isLoading: boolean;
  error: Error | null;
}
```

**Example:**

```tsx
import { useNostrAuth } from "@stufftr/react";

function App() {
  const { pubkey, login, logout, isLoading } = useNostrAuth();

  if (isLoading) {
    return <div>Loading...</div>;
  }

  if (!pubkey) {
    return <button onClick={login}>Login with Nostr</button>;
  }

  return (
    <div>
      <p>Connected: {pubkey.slice(0, 8)}...</p>
      <button onClick={logout}>Logout</button>
    </div>
  );
}
```

#### `useNostrPublish()`

Publish events with automatic relay coordination.

**Parameters:**

```typescript
{
  manifest?: NostrPostManifest;      // Manifest for multi-event coordination
  relays?: string[];                 // Relay URLs
  manifestRef?: {                    // Store manifest via NIP-78
    kind: number;
    dTag: string;
  };
  onSuccess?: () => void;            // Success callback
  onError?: (error: string) => void; // Error callback
}
```

**Returns:**

```typescript
{
  publish: (formData: Record<string, unknown>) => Promise<NostrEvent[]>;
  publishContent: (content: string) => Promise<NostrEvent[]>; // Simple Kind 1
  isPublishing: boolean;
}
```

**Example:**

```tsx
import { useNostrPublish } from "@stufftr/react";

function CustomPublisher() {
  const { publish, isPublishing } = useNostrPublish({
    relays: ["wss://relay.damus.io", "wss://relay.primal.net"],
    onSuccess: () => alert("Published!"),
    onError: (err) => alert(`Error: ${err}`),
  });

  const handleSubmit = async (formData) => {
    await publish(formData);
  };

  return <button disabled={isPublishing}>Publish</button>;
}
```

#### `useNostrEvents()`

Fetch events from relays with filtering.

**Parameters:**

```typescript
{
  kinds?: number[];
  authors?: string[];
  limit?: number;
  relays?: string[];
  enabled?: boolean;  // Pause/resume fetching
  tags?: Record<string, string[]>;  // Tag filters
}
```

**Returns:**

```typescript
{
  events: NostrEvent[];
  isLoading: boolean;
  refetch: () => Promise<void>;
  addEvent: (event: NostrEvent) => void;  // Add local event
}
```

**Example:**

```tsx
import { useNostrEvents } from "@stufftr/react";

function UserFeed({ pubkey }: { pubkey: string }) {
  const { events, isLoading, refetch } = useNostrEvents({
    authors: [pubkey],
    kinds: [1, 30023],
    limit: 50,
    relays: ["wss://relay.damus.io"],
  });

  if (isLoading) return <div>Loading...</div>;

  return (
    <div>
      {events.map((e) => (
        <div key={e.id}>{e.content}</div>
      ))}
      <button onClick={refetch}>Refresh</button>
    </div>
  );
}
```

### Components

#### `<StrPost>` and the components' wrappers

`StrPost` wraps `<str-post-form>` (`@stufftr/web/render`): a post composed, edited or shown with its card, with the element's properties as props (`mode`, `postType`, `event`, `values`, `replyTo`, `format`, `space`, `schedule`, `drafts`, `draftId`, `uploadLater`, `interactionEvents`, `editable`, `hideParts`, `thread`, …) and its events as `onPublished`, `onQueued`, `onStatus`, `onEditRequest` and `onSuggestions` (each gets the DOM event).
It replaces `NostrPostComposer` and `NostrPostView` (#698).

```tsx
import { StrPost } from "@stufftr/react";

<StrPost mode="compose" postType="30078:<pubkey>:stufftr:venue-review" onPublished={(e) => console.log(e.detail.events)} />
<StrPost mode="view" event={event} interactionEvents={replies} editable />
```

Every registered component has its wrapper in the same way: `StrDashboard`, `StrAggregate` (`onChange`), `StrRender` (`onStateChange`), `StrComposeLinked`, `StrSpecEditor` (`onSpecChange`), and the layout and controls `StrSplit` (`onResize`, `onCollapse`), `StrTabs` (`onSelect`), `StrTab`, `StrGrid`, `StrDrawer` (`onToggle`, `onSelect`), `StrButton`, `StrCombo` (`onChange`) and `StrDatePicker` (`onChange`).
A wrapper loads its element on first use (by its component id, `loadComponent`), sets its props as the element's properties (objects and arrays too), and keeps `className`, `slot`, `id`, `style` and `children` as React's.
`strComponent(tagName, componentIdOrLoader, events)` makes one for another element, e.g. a domain's.

#### `<NostrPostOutbox>`

React wrapper for `<str-post-outbox>` (`@stufftr/local/web`): posts not published yet (drafts, timed posts, photos to upload later), kept in this browser.
Props: `outbox?`, `pubkey?` (default the signer's), `messages?`, `onEdit?(item)` (a draft to edit: `openDraft(item)` gives the composer's `manifest`/`manifestRef`, `prefill`, `dTag` and `draftId`), `dark?`.

#### `<NostrPostComposer>`

React wrapper for the composer component.

**Props:**

```typescript
{
  pubkey?: string;
  manifest?: NostrPostManifest;
  initialData?: Record<string, unknown>;
  excludeFields?: string[];          // Hide specific fields
  readonlyFields?: string[];         // Make fields read-only
  prefill?: Record<string, unknown>; // Pre-fill field values
  manifestRef?: { kind: number, dTag: string }; // NIP-78 manifest linking
  relays?: string[];                 // Relay URLs for signing
  dark?: boolean;                    // Enable dark mode (colors: the --str-* tokens, see Theming)
  drafts?: boolean;                  // "Save draft" (the outbox)
  draftId?: string;                  // The draft being edited (openDraft)
  schedule?: boolean;                // "Publish at" (a timed post in the outbox)
  uploadLater?: boolean;             // "Upload later, on wifi" in media fields
  advanced?: boolean;                // Advanced mode: any kind (see the `advanced` attribute)
  onQueued?: (item: OutboxItem) => void;     // Waits in the outbox (upload later, timed)
  onDraftSaved?: (item: OutboxItem) => void; // "Save draft" saved it
  onPublish?: (events: NostrEvent[]) => void;
  onError?: (error: string) => void;
  onChange?: (data: Record<string, unknown>) => void;
  style?: React.CSSProperties;
  className?: string;
}
```

**Example:**

```tsx
import { NostrPostComposer } from "@stufftr/react";

function App({ pubkey }: { pubkey: string }) {
  return (
    <NostrPostComposer
      pubkey={pubkey}
      onPublish={(events) => {
        console.log("Published:", events);
        alert("Post published!");
      }}
      onError={(error) => {
        console.error("Error:", error);
      }}
    />
  );
}
```

#### `<NostrPostView>`

Display a single Nostr event.

**Props:**

```typescript
{
  event: NostrEvent;
  manifest?: NostrPostManifest;      // Optional manifest for structured display
  excludeFields?: string[];          // Hide specific fields from display
  linkedEvents?: NostrEvent[];       // Related events (NIP-78 linked)
  showTags?: boolean;                // Show event tags
  showKind?: boolean;                // Show event kind
  showTimestamp?: boolean;           // Show creation timestamp
  dark?: boolean;                    // Enable dark mode
  relays?: string[];                 // Relay URLs for fetching manifest
  style?: React.CSSProperties;
  className?: string;
}
```

**Features:**

- Automatically fetches manifest from NIP-78 if not provided
- Auto-detects and renders linked events
- Applies the fields' `visible` conditions
- Uses plugin-specific view components

**Example:**

```tsx
import { NostrPostView } from "@stufftr/react";

function EventDisplay({ event }: { event: NostrEvent }) {
  return (
    <NostrPostView
      event={event}
      excludeFields={["draft-notes"]} // Hide sensitive fields
      showTags={true}
      showTimestamp={true}
      dark={true}
    />
  );
}
```

#### `<NostrPostFeed>`

Display a feed of events.

**Props:**

```typescript
{
  authors?: string[];
  kinds?: number[];
  tags?: Record<string, string[]>;
  limit?: number;
  manifest?: NostrPostManifest;
  /** Show an "Edit" button on each post in the feed */
  editable?: boolean;
  /** Posts without their "⋯" menu (copy npub, naddr/nevent, JSON; raw data) */
  hideMenu?: boolean;
  /**
   * Called when the user clicks Edit on a post.
   * When provided, the built-in inline composer is suppressed so you can
   * handle editing in your own UI.
   */
  onEditRequest?: (event: SignedEvent, dTag: string | undefined) => void;
  onEventsLoaded?: (events: NostrEvent[]) => void;
  style?: React.CSSProperties;
  className?: string;
}
```

**Inline Editing in React:**

```tsx
import { NostrPostFeed } from "@stufftr/react";

function EditableFeed({ pubkey }: { pubkey: string }) {
  const handleEdit = (event, dTag) => {
    console.log("Edit requested:", event.id, dTag);
    // Open your own editor here; the inline composer is suppressed when
    // onEditRequest is provided.
  };

  return (
    <NostrPostFeed
      authors={[pubkey]}
      kinds={[30023]}
      limit={20}
      editable
      onEditRequest={handleEdit}
    />
  );
}
```

**Example:**

```tsx
import { NostrPostFeed } from "@stufftr/react";

function UserFeed({ pubkey }: { pubkey: string }) {
  return (
    <NostrPostFeed
      authors={[pubkey]}
      kinds={[1]}
      limit={20}
      onEventsLoaded={(events) => {
        console.log("Loaded", events.length, "events");
      }}
    />
  );
}
```

### Complete React Example

```tsx
import {
  NostrPostComposer,
  NostrPostFeed,
  useNostrAuth,
} from "@stufftr/react";
import { builtInPost } from "@stufftr/manifest/envelopeLoader";

const manifest = builtInPost({
  $schema: "stufftr:manifest@0.1.0",
  id: "blog-v1",
  version: "1.0.0",
  metadata: { name: "Blog post" },
  body: [
    {
      format: "json-render@0.24",
      spec: {
        root: "post",
        elements: {
          post: {
            type: "StrPost",
            props: { publishFormats: [{ id: "default", label: "Default", kinds: [1], default: true }] },
            children: ["content"],
          },
          content: {
            type: "StrMarkdown",
            props: { type: "string", mapTo: [{ kind: 1, target: "content" }], required: true },
            children: [],
          },
        },
      },
    },
  ],
});

export default function App() {
  const { pubkey, login, logout, isLoading } = useNostrAuth();

  if (isLoading) {
    return <div>Connecting...</div>;
  }

  if (!pubkey) {
    return (
      <div>
        <h1>My Nostr Blog</h1>
        <button onClick={login}>Login with Nostr</button>
      </div>
    );
  }

  return (
    <div>
      <header>
        <h1>My Nostr Blog</h1>
        <button onClick={logout}>Logout</button>
      </header>

      <section>
        <h2>Create Post</h2>
        <NostrPostComposer
          pubkey={pubkey}
          manifest={manifest}
          onPublish={() => alert("Published!")}
        />
      </section>

      <section>
        <h2>Your Posts</h2>
        <NostrPostFeed authors={[pubkey]} kinds={[1]} limit={50} />
      </section>
    </div>
  );
}
```

### Next.js Setup

For Next.js 13+ with App Router:

```tsx
// app/page.tsx
"use client";

import { NostrPostComposer, useNostrAuth } from "@stufftr/react";

export default function Home() {
  const { pubkey, login } = useNostrAuth();

  return (
    <main>
      {!pubkey ? (
        <button onClick={login}>Login</button>
      ) : (
        <NostrPostComposer pubkey={pubkey} />
      )}
    </main>
  );
}
```

---

## @stufftr/plugins

Plugin system for creating custom UI plugins.

### Installation

```bash
npm install @stufftr/plugins
```

### Using Existing Plugins

```typescript
// Each field's stub registers it; its input and view load when a manifest uses it
import "@stufftr/plugin-stars/stub";
import "@stufftr/plugin-markdown/stub";
import "@stufftr/plugin-geo/stub";
import { getField, loadField } from "@stufftr/plugins/fields";

await loadField("stars");
const starsPlugin = getField("stars");
```

### Available Plugins

Each plugin is a field component: a manifest uses it as an element type (`StrStars` for `stars`), with the plugin's options as props ([MANIFEST.md](./MANIFEST.md#component-props)).

#### **stars** - Star Rating Input

Rate items on a scale (1-5, customizable).

**Field Configuration:**

```typescript
rating: {
  type: "StrStars",
  props: {
    type: "number",
    schema: { minimum: 1, maximum: 5 }, // its number of stars: the maximum
    mapTo: [{ kind: 1, target: "tag", tagName: "rating" }],
  },
  children: [],
}
```

**Tag Format:** Single `["rating", "3/5"]` tag

**View Output:** `★★★☆☆ 3/5`

#### **geo** - Geographic Location Picker

Select location via map or geohash string (NIP-52 compatible).

**Field Configuration:**

```typescript
location: {
  type: "StrGeo",
  props: {
    type: "geo",
    precision: 6, // Geohash length (4-9)
    mapTo: [{ kind: 1, target: "tag", tagName: "g" }],
  },
  children: [],
}
```

**Component Props:**

- `hideSearch: boolean` - Hide search bar (used by venue plugin to wrap geo)

**Tag Format:**

- Primary: `["g", "u09tvw"]` (geohash)
- NIP-52 Prefix Tags: `["g", "u09tv"]`, `["g", "u09t"]`, etc. (auto-generated for relay filtering)

**Features:**

- Interactive Leaflet map
- Auto "Use my location" button
- Automatic prefix tag generation
- OSM + Google Maps links in view

**Example:**

```typescript
venue: {
  type: "StrGeo",
  props: {
    type: "geo",
    schema: { default: "u09tvw" }, // Pre-set location
    precision: 7,
    mapTo: [{ kind: 30023, target: "tag", tagName: "g" }],
  },
  children: [],
}
```

#### **venue** - Venue/Business Selection

Search and select venues (wraps geo, adds OSM integration).

**Field Configuration:**

```typescript
venue: {
  type: "StrVenue",
  props: {
    type: "geo[]",
    schema: { maxItems: 1 },
    precision: 8,
    mapTo: [{ kind: 30023, target: "tag", tagName: "g" }],
  },
  children: [],
}
```

**Tag Format:**

- Location: `["g", "u09tvw"]` + NIP-52 prefixes
- Identity: `["i", "osm:node:12345", ""]` (`i` tag; `osm:` is our namespace, not NIP-73)
- Address: `["location", "123 Main St, City"]`

**Features:**

- Nominatim OpenStreetMap search
- Venue information display (name, address, OSM ID)
- Links to OSM and Google Maps
- Composition over duplication (wraps geo plugin)

**Example:**

```typescript
restaurant: {
  type: "StrVenue",
  props: {
    type: "geo[]",
    schema: { maxItems: 1, default: [{ geohash: "u09tvw" }] },
    mapTo: [{ kind: 30023, target: "tag", tagName: "g" }],
  },
  children: [],
}
```

#### **media** - Media Upload (Images/Videos)

Upload and manage image and video files with array support.

**Field Configuration:**

```typescript
photos: {
  type: "StrMedia",
  props: {
    type: "string[]",
    schema: { maxItems: 10 },
    accept: ["image/*", "video/*"],
    mapTo: [{ kind: 1, target: "tag", tagName: "r" }],
  },
  children: [],
}
```

**Tag Format:** Multiple `["r", "https://example.com/image.jpg"]` tags

**Features:**

- Drag-and-drop file upload
- Multi-file picker
- URL paste support
- Upload to the user's Blossom servers (kind 10063), then nostr.build (NIP-98)
- `imeta` tags (NIP-92) with `imeta: true`, or mapped to the `imeta` tag (NIP-68 pictures)
- Location and other metadata removed from JPEG photos (`keepMetadata: true` keeps them)
- "Upload later, on wifi" (only in a composer with `upload-later`; a field's `uploadLater: false` refuses it): photos wait in the outbox (`@stufftr/local`) with the post, and upload on wifi or when the user asks; the post is published after.
  With a Blossom server the post is signed now; otherwise it's signed when the photos upload (the signer is asked then)
- Image gallery with lightbox
- Video player with controls
- Auto-detection of image/video types

**Example:**

```typescript
gallery: {
  type: "StrMedia",
  props: { type: "string[]", schema: { maxItems: 20 }, mapTo: [{ kind: 30023, target: "tag", tagName: "r" }] },
  children: [],
}
```

#### **markdown** - Markdown Editor

Rich text editor with live preview and HTML rendering.

**Field Configuration:**

```typescript
content: {
  type: "StrMarkdown",
  props: {
    type: "string",
    schema: { maxLength: 50000 },
    defaultMode: "wysiwyg",
    mapTo: [{ kind: 30023, target: "content" }],
  },
  children: [],
}
```

**Tag Format:** Single content field (usually Kind 30023 `content` target)

**Features:**

- Toolbar (Bold, Italic, Headings, Code, Links, Separator)
- Split-pane editor (left input, right preview)
- Raw HTML / WYSIWYG toggle
- Live character count
- Auto-formatting

**Example:**

```typescript
article: {
  type: "StrMarkdown",
  props: {
    type: "string",
    schema: { default: "# Untitled Article\n\n" },
    mapTo: [{ kind: 30023, target: "content" }],
  },
  children: [],
}
```

#### **hashtag** - Hashtag Array Input

Add and manage hashtags with array support.

**Field Configuration:**

```typescript
tags: {
  type: "StrHashtag",
  props: { type: "string[]", mapTo: [{ kind: 1, target: "tag", tagName: "t" }] },
  children: [],
}
```

**Tag Format:** Multiple `["t", "nostr"]` tags

**Features:**

- Inline chip editor
- Enter/comma adds tags
- Backspace removes tags
- Auto-extracted from Kind 1 content
- Clickable tags (future: search integration)

**Example:**

```typescript
topics: {
  type: "StrHashtag",
  props: {
    type: "string[]",
    schema: { default: ["nostr", "bitcoin"] },
    mapTo: [{ kind: 1, target: "tag", tagName: "t" }],
  },
  children: [],
}
```

### Creating Custom Plugins

See [PLUGINS.md](./PLUGINS.md) for detailed guide on creating custom plugins.

### Plugin Hooks

#### `extraTags` Hook

Emit additional tags when a field value changes (advanced field transformations).

**Use Case:** Plugin venue needs to emit both geohash tags (`g`) and identity tags (`i`).

**Function Signature:**

```typescript
extraTagsFn?: (
  fieldId: string,
  value: unknown,
  manifest: NostrPostManifest,
  options: { pubkey: string }
) => Array<[string, ...string[]]>
```

**Example Implementation:**

```typescript
// In plugin-venue core.ts
export const venue = {
  inputTagName: "str-venue-input",
  viewTagName: "str-venue-view",
  extraTagsFn: (fieldId, value, manifest, { pubkey }) => {
    const venueName = value.name;
    const geohash = value.geohash;
    const osmId = value.osmId;

    return [
      ["g", geohash], // Geohash tag
      ["i", `osm:node:${osmId}`, ""], // NIP-73 identity
      ["location", value.address], // Readable address
    ];
  },
};
```

#### `resolveFromTags` Hook

Reconstruct field values from event tags (inverse of extraTags).

**Use Case:** Plugin venue needs to read `g` + `i` + `location` tags and build venue object.

**Function Signature:**

```typescript
resolveFromTagsFn?: (
  fieldId: string,
  tags: Array<[string, ...string[]]>,
  manifest: NostrPostManifest
) => unknown
```

**Example Implementation:**

```typescript
// In plugin-venue core.ts
export const venue = {
  inputTagName: "str-venue-input",
  viewTagName: "str-venue-view",
  resolveFromTagsFn: (fieldId, tags) => {
    const gTag = tags.find((t) => t[0] === "g")?.[1];
    const iTag = tags.find((t) => t[0] === "i")?.[1];
    const locationTag = tags.find((t) => t[0] === "location")?.[1];

    return {
      geohash: gTag,
      osmId: iTag?.replace("osm:node:", ""),
      address: locationTag,
      lat: decodeGeohash(gTag).latitude,
      lon: decodeGeohash(gTag).longitude,
    };
  },
};
```

### Supported NIPs

| NIP        | Purpose                   | Support                                       |
| ---------- | ------------------------- | --------------------------------------------- |
| **NIP-01** | Base Protocol             | Full - Core event structure                   |
| **NIP-07** | Nostr Sign-in Flow        | Full - Browser extension signing              |
| **NIP-23** | Kind 30023 (Long-form)    | Full - Article/Blog posting                   |
| **NIP-52** | Relay Hints with Geohash  | Full - Geo plugin emits prefix tags           |
| **NIP-73** | External Identity         | Partial - `iso3166:` and URLs; OSM IDs use our own `osm:` namespace, no `k` tags |
| **NIP-78** | Application-Specific Data | Full - Manifest storage & discovery           |
| **NIP-98** | HTTP File Server Auth     | Full - Media plugin uses for nostr.build      |
| **NIP-92** | Media metadata (`imeta`)  | Full - Media plugin writes and reads them     |

**NIP-78 Usage Example:**

Store and retrieve manifests:

```typescript
import { envelopeToEvent, eventToEnvelope } from "@stufftr/manifest/envelopeNostr";
import { loadEnvelope } from "@stufftr/manifest/envelopeLoader";

// Create manifest event (Kind 30078, d tag "stufftr:<id>")
const manifestEvent = envelopeToEvent(envelope, "your-pubkey");

// Sign and publish to relay...

// Later, fetch and parse manifest
const event = await fetchManifestFromRelay();
const recovered = eventToEnvelope(event); // the envelope, unchecked
const { post, issues } = loadEnvelope(recovered); // checked; `resolveEnvelope` also fetches its `extends`
```

New manifests get the d-tag `stufftr:<id>`; `parseManifestATag`, `parseManifestDTag` and `manifestLabelOf` also read links and labels from before the rename (`nostr-post:<id>`), whose author and id find the converted manifest.
To look a manifest up on relays, ask for `{ kinds: [30078], '#d': [buildManifestDTag(id)] }` only (`stufftr:<id>`, ADR-0018): the old events are format 1, which readers don't read (from `@stufftr/manifest/nip78`, with `NAMESPACE`, `LEGACY_NAMESPACE` and `NAMESPACES`).

---

## Common Patterns

### Pattern 1: Draft Saving with Auto-Recovery

```tsx
import { useState, useEffect } from "react";
import { NostrPostComposer } from "@stufftr/react";

function DraftComposer({ pubkey }: { pubkey: string }) {
  const [draft, setDraft] = useState({});
  const DRAFT_KEY = "nostr-post-draft";

  useEffect(() => {
    const saved = localStorage.getItem(DRAFT_KEY);
    if (saved) {
      try {
        setDraft(JSON.parse(saved));
      } catch (e) {
        console.warn("Failed to restore draft");
      }
    }
  }, []);

  return (
    <NostrPostComposer
      pubkey={pubkey}
      prefill={draft}
      onChange={(data) => {
        setDraft(data);
        localStorage.setItem(DRAFT_KEY, JSON.stringify(data));
      }}
      onPublish={() => {
        localStorage.removeItem(DRAFT_KEY);
        alert("Published! Draft cleared.");
      }}
    />
  );
}
```

### Pattern 2: Multi-Kind Coordination with Manifest Linking

```tsx
import { NostrPostComposer } from "@stufftr/react";
import type { SpecElement } from "@stufftr/manifest/envelope";
import { builtInPost } from "@stufftr/manifest/envelopeLoader";

const field = (type: string, props: Record<string, unknown>): SpecElement => ({ type, props, children: [] });

const articleManifest = builtInPost({
  $schema: "stufftr:manifest@0.1.0",
  id: "article-v1",
  version: "1.0.0",
  metadata: { name: "Article" },
  body: [
    {
      format: "json-render@0.24",
      spec: {
        root: "post",
        elements: {
          post: {
            type: "StrPost",
            // The article; manifestRef below links it to the published manifest
            props: { publishFormats: [{ id: "default", label: "Default", kinds: [30023], default: true }] },
            children: ["title", "content", "summary"],
          },
          title: field("StrTextarea", {
            type: "string",
            mapTo: [{ kind: 30023, target: "tag", tagName: "title" }],
            required: true,
          }),
          content: field("StrMarkdown", { type: "string", mapTo: [{ kind: 30023, target: "content" }], required: true }),
          summary: field("StrText", { type: "string", mapTo: [{ kind: 30023, target: "tag", tagName: "summary" }] }),
        },
      },
    },
  ],
});

export function ArticlePublisher({ pubkey }: { pubkey: string }) {
  return (
    <NostrPostComposer
      pubkey={pubkey}
      manifest={articleManifest}
      manifestRef={{
        kind: 30078,
        dTag: "article-manifest-v1",
      }}
      relays={["wss://relay.damus.io", "wss://relay.primal.net"]}
      onPublish={(events) => {
        console.log(`Published ${events.length} events`);
      }}
    />
  );
}
```

### Pattern 3: Field Visibility & Read-Only Fields

```tsx
import { NostrPostComposer, NostrPostView } from "@stufftr/react";
import type { SpecElement } from "@stufftr/manifest/envelope";
import { builtInPost } from "@stufftr/manifest/envelopeLoader";

const field = (type: string, props: Record<string, unknown>): SpecElement => ({ type, props, children: [] });

const manifest = builtInPost({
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
            props: { publishFormats: [{ id: "default", label: "Default", kinds: [1], default: true }] },
            children: ["subject", "rating", "private-notes", "reviewer-name"],
          },
          subject: field("StrText", { type: "string", mapTo: [{ kind: 1, target: "content" }] }),
          rating: field("StrStars", {
            type: "number",
            schema: { minimum: 1, maximum: 5 },
            mapTo: [{ kind: 1, target: "tag", tagName: "rating" }],
          }),
          "private-notes": {
            ...field("StrTextarea", { type: "string", mapTo: [{ kind: 1, target: "tag", tagName: "notes" }] }),
            visible: { $state: "/host/mode", neq: "view" }, // ← Only while composing
          },
          // ← Shown but not edited: readonlyFields below
          "reviewer-name": field("StrText", { type: "string", mapTo: [{ kind: 1, target: "tag", tagName: "reviewer" }] }),
        },
      },
    },
  ],
});

export function ReviewPublisher({ pubkey }: { pubkey: string }) {
  return (
    <NostrPostComposer
      pubkey={pubkey}
      manifest={manifest}
      readonlyFields={["reviewer-name"]}
      prefill={{ "reviewer-name": "Your Name" }}
    />
  );
}
```

### Pattern 4: Complex Form with Arrays

```tsx
import { NostrPostComposer } from "@stufftr/react";
import type { SpecElement } from "@stufftr/manifest/envelope";
import { builtInPost } from "@stufftr/manifest/envelopeLoader";

const field = (type: string, props: Record<string, unknown>): SpecElement => ({ type, props, children: [] });

const eventManifest = builtInPost({
  $schema: "stufftr:manifest@0.1.0",
  id: "event-v1",
  version: "1.0.0",
  metadata: { name: "Event" },
  body: [
    {
      format: "json-render@0.24",
      spec: {
        root: "post",
        elements: {
          post: {
            type: "StrPost",
            props: { publishFormats: [{ id: "default", label: "Default", kinds: [1], default: true }] },
            children: ["event-name", "venue", "photos", "topics"],
          },
          "event-name": field("StrText", { type: "string", mapTo: [{ kind: 1, target: "content" }], required: true }),
          venue: field("StrVenue", {
            type: "geo[]",
            schema: { maxItems: 1 },
            mapTo: [{ kind: 1, target: "tag", tagName: "g" }],
          }),
          photos: field("StrMedia", {
            type: "string[]",
            schema: { maxItems: 10 },
            mapTo: [{ kind: 1, target: "tag", tagName: "r" }],
          }),
          topics: field("StrHashtag", {
            type: "string[]",
            schema: { default: ["event"] },
            mapTo: [{ kind: 1, target: "tag", tagName: "t" }],
          }),
        },
      },
    },
  ],
});

export function EventPublisher({ pubkey }: { pubkey: string }) {
  return (
    <NostrPostComposer
      pubkey={pubkey}
      manifest={eventManifest}
      prefill={{
        topics: ["nostr", "bitcoin", "event"],
      }}
    />
  );
}
```

### Pattern 5: Custom Validation Before Publishing

```typescript
import { coordinateEvents } from "@stufftr/manifest/coordinator";
import { validateManifest } from "@stufftr/manifest/manifest";
import type { NostrPostManifest } from "@stufftr/manifest/types";

async function publishWithValidation(
  manifest: NostrPostManifest,
  formData: Record<string, unknown>,
  pubkey: string,
) {
  // 1. Validate manifest structure
  const manifestValidation = validateManifest(manifest);
  if (!manifestValidation.success) {
    throw new Error(`Invalid manifest: ${manifestValidation.error}`);
  }

  // 2. Custom business logic validation
  if (formData.content && (formData.content as string).length < 10) {
    throw new Error("Content must be at least 10 characters");
  }

  if (manifest.id.includes("article") && !formData.title) {
    throw new Error("Articles require a title");
  }

  // 3. Coordinate events
  const result = coordinateEvents(manifest, formData, {
    pubkey,
    createdAt: Math.floor(Date.now() / 1000),
  });

  if (!result.success) {
    throw new Error(`Event coordination failed: ${result.error}`);
  }

  return result.data.events;
}
```

---

## Best Practices

1. **Always validate manifests** before using them in production

   ```typescript
   const { post, issues } = loadEnvelope(envelope);
   if (!post || issues.some((i) => i.severity === "fatal" || i.severity === "event")) throw new Error("Invalid manifest");
   ```

2. **Use TypeScript** for better type safety and autocomplete

   ```typescript
   import type { Envelope } from "@stufftr/manifest/envelope";
   import type { NostrPostManifest, PostField } from "@stufftr/manifest/types";
   ```

3. **Define default values in manifests** rather than component props

   ```typescript
   // A field element's props; ← preferred over prefill component prop
   props: { type: "string", schema: { default: "Initial value" } }
   ```

4. **Leverage field visibility** for sensitive or administrative fields

   ```typescript
   // On the field's element: shown while composing, hidden from viewers
   visible: { $state: "/host/mode", neq: "view" }
   ```

5. **Use plugin hooks** (extraTags, resolveFromTags) for complex field transformations
   - Don't manually transform tags in component code
   - Let plugins handle their own serialization/deserialization

6. **Enable NIP-78 manifest linking** for complex multi-event forms

   ```typescript
   <NostrPostComposer
     manifestRef={{ kind: 30078, dTag: "my-manifest-v1" }}
   />
   ```

7. **Provide feedback during signing and publishing**

   ```tsx
   const { isPublishing } = useNostrPublish();
   return (
     <button disabled={isPublishing}>
       {isPublishing ? "Publishing..." : "Publish"}
     </button>
   );
   ```

8. **Use arrays only with array-capable plugins** (media, hashtag)

   ```typescript
   // ✅ Correct
   { type: "StrMedia", props: { type: "string[]" } }

   // ❌ Wrong: a load issue (plugin-type)
   { type: "StrTextarea", props: { type: "string[]" } }
   ```

9. **Exclude sensitive fields from public view**

   ```tsx
   <NostrPostView excludeFields={["draft-notes", "private-metadata"]} />
   ```

10. **Test with multiple relays** for reliability

    ```typescript
    const relays = [
      "wss://relay.damus.io",
      "wss://relay.primal.net",
      "wss://nostr.wine",
    ];
    ```

11. **Use semantic versioning** for manifest IDs

    ```typescript
    id: "my-app-v1",      // Version in ID
    version: "1.0.0",     // Semantic version field
    ```

12. **Save drafts locally** to prevent data loss
    ```typescript
    onChange={(data) => {
      localStorage.setItem('draft', JSON.stringify(data));
    }}
    ```

---

## Troubleshooting

### "No NIP-07 extension found"

Make sure users have a Nostr extension installed and properly configured.

**Solution:**

```tsx
import { useNostrAuth } from '@stufftr/react';

function AppWithFallback() {
  const { pubkey, error } = useNostrAuth();

  if (error?.message.includes('NIP-07')) {
    return (
      <div role="alert" style={{ padding: '1rem', background: '#fee' }}>
        <p>Please install a Nostr extension:</p>
        <ul>
          <li><a href="https://getalby.com">Alby</a> - Recommended</li>
          <li><a href="https://github.com/fiatjaf/nos2x">nos2x</a></li>
          <li><a href="https://www.flamingo.app">Flamingo</a></li>
        </ul>
      </div>
    );
  }

  return pubkey ? <App pubkey={pubkey} /> : <button onClick={...}>Login</button>;
}
```

### "Manifest validation failed"

Check your manifest structure for required fields and valid types.

**Solution:**

```typescript
import { loadEnvelope } from "@stufftr/manifest/envelopeLoader";

const { post, issues } = loadEnvelope(envelope);
if (!post || issues.length > 0) {
  // Each issue: severity, code, and a JSON pointer into the envelope
  console.error("Issues:", issues.map((i) => `${i.severity} ${i.code} at ${i.path}`));

  // Common issues:
  // 1. Missing $schema, id, version or body (fatal)
  // 2. A field without mapTo (structure)
  // 3. An element type no component is registered for (presentation)
  // 4. A list type with a component that takes one value (plugin-type)
}
```

### "Events not appearing in feed"

Check relay connectivity, event publishing, and filter matching.

**Debugging Steps:**

```typescript
import { useNostrEvents } from "@stufftr/react";

const { events, isLoading } = useNostrEvents({
  kinds: [1],
  authors: ["your-pubkey"],
  relays: ["wss://relay.damus.io"],
});

console.log("Loading:", isLoading);
console.log("Events found:", events.length);
console.log("Sample event:", events[0]);

// Check:
// 1. Relay URL is correct and accessible
// 2. Kind numbers match your events
// 3. Author pubkey is correct (hex format)
// 4. Wait 5+ seconds after publishing for relay propagation
```

### "Media upload returns 401 Unauthorized"

The NIP-98 authentication header might be missing or invalid.

**Solution:**

```typescript
// Media plugin automatically signs uploads (Blossom: kind 24242, nostr.build: NIP-98)
// If upload fails:
// 1. Ensure NIP-07 extension is connected
// 2. Check that nostr.build is accessible
// 3. Verify file size limits (~50MB typical)

// For custom uploads, manually implement NIP-98:
import { signEvent } from "@stufftr/signer";

const httpEvent = {
  kind: 27235,
  created_at: Math.floor(Date.now() / 1000),
  tags: [
    ["u", "https://nostr.build/upload"],
    ["method", "POST"],
  ],
  content: "",
  pubkey: "your-pubkey",
};

const signed = await signEvent(httpEvent);
const auth = `Nostr ${btoa(JSON.stringify(signed))}`;

// Use auth header in fetch request
```

### "Readonly fields not working"

Ensure readonly field values are set via `prefill` not `onChange`.

**Solution:**

```tsx
// ✅ Correct
<NostrPostComposer
  readonlyFields={["author-name"]}
  prefill={{ "author-name": "Alice" }}
/>

// ❌ Wrong - won't prevent editing
<NostrPostComposer
  readonlyFields={["author-name"]}
  initialData={{ "author-name": "Alice" }}
/>
```

### "Field value not showing in view"

Check the fields' `visible` conditions and manifest linkage.

**Solution:**

```typescript
// 1. Check the field element's `visible`: none, or a condition true in view mode
const element = {
  type: "StrText",
  props: { type: "string", mapTo: [/* … */] },
  children: [],
  // no `visible`, or e.g. { $state: "/host/mode", eq: "view" }
};

// 2. If using NIP-78 manifest, ensure it was properly saved
composer.manifestRef = { kind: 30078, dTag: "my-manifest-v1" };

// 3. Use excludeFields carefully
<NostrPostView
  excludeFields={["private-data"]}  // Don't exclude display fields
/>
```

### "Dark mode not applying"

The dark mode selector requires specific CSS setup.

**Solution:**

```tsx
// Option 1: Wrap component in dark div
<div className="dark">
  <NostrPostComposer />
</div>

// Option 2: Use dark prop (React only)
<NostrPostComposer dark={true} />

// Option 3: Add CSS
document.querySelector('str-post-composer')?.classList.add('dark');

// Ensure CSS supports :host-context(.dark)
css`
  :host-context(.dark) {
    --background-color: #1a1a1a;
    --text-color: #ffffff;
  }
`
```

### "Plugin not rendering"

Ensure plugin is imported and registered.

**Solution:**

```typescript
// ✅ Correct - import registers plugin
import "@stufftr/plugin-geo"; // Side effect registration
import { NostrPostComposer } from "@stufftr/react";

// ❌ Wrong - plugin not registered
import { NostrPostComposer } from "@stufftr/react";
// Missing: import '@stufftr/plugin-geo/stub';

// Verify the field is registered:
import { getField } from "@stufftr/plugins/fields";
console.log(getField("geo")); // Should not be undefined
```

---

## Next Steps

- 📖 [Quick Start Guide](./QUICKSTART.md) - Get started quickly
- 💡 [Examples](./EXAMPLES.md) - See complete code examples
- 🏗️ [Architecture](./ARCHITECTURE.md) - Understand the design
- 🔌 [Plugins Guide](./PLUGINS.md) - Create custom plugins

## Support

- 🐛 [Report Issues](https://github.com/stufftr-org/kit/issues)
- 💬 [Discussions](https://github.com/stufftr-org/kit/discussions)
- 📚 [Main README](./README.md)
