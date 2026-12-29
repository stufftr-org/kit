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

<!-- #region core -->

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

<!-- #endregion core -->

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

<!-- #region web -->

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
    <!-- Composer for creating posts (no post type: a kind 1 note) -->
    <str-post mode="compose"></str-post>

    <!-- View single event -->
    <str-post mode="view" address="30023:<pubkey>:<d-tag>"></str-post>

    <!-- Feed of events -->
    <str-post-feed kinds="[1]" limit="20"></str-post-feed>
  </body>
</html>
```

### Components

The components and what they take are in [packages/web/README.md](packages/web/README.md), and the guide shows them by task:

- [Posts and feeds](https://stufftr.org/kit/docs/guide/posts): `<str-post>` (writing, filling in and locking fields, read-only and hidden fields, showing and editing a post, replies) and `<str-post-feed>`
- [Post types and pages](https://stufftr.org/kit/docs/guide/post-types): `<str-dashboard>`, writing a page or a post type, a support page
- [Fields](https://stufftr.org/kit/docs/guide/fields): what each field publishes

#### Default values in the manifest

A field's default value is the `default` of its value schema (`schema: { minimum: 1, maximum: 5, default: 3 }`); [Post types and pages](https://stufftr.org/kit/docs/guide/post-types) has a whole post type with one.

#### Field Visibility Controls

A field's `visible` shows and hides it, e.g. only while composing (`{ "$state": "/host/mode", "neq": "view" }`): [Showing and hiding](https://stufftr.org/kit/docs/reference/manifest#showing-and-hiding). It doesn't make a value private: published values are public.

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
<str-post id="composer" mode="compose" post-type="venue-review-v1">
</str-post>

<script>
  const composer = document.getElementById("composer");

  // Prefill with just OSM identity → auto-resolves coordinates
  composer.values = {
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
import { StrPost } from "@stufftr/react";

export function VenueReview({ osmId, osmType }) {
  return (
    <StrPost
      mode="compose"
      postType="venue-review-v1"
      values={{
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
str-post::part(card) {
  border-left: 4px solid var(--str-color-primary);
}
```

3. **Full override**: add CSS to a component, or replace all its styles:

```js
import { registerStyles, unstyled } from '@stufftr/ui';
registerStyles('str-post', '.str-button { text-transform: uppercase; }');
registerStyles('*', myStyles, { mode: 'replace' }); // every component
```

Dark mode is applied when an ancestor has the class `dark` (`followColorScheme` of `@stufftr/ui/browser` sets it from a light / dark / system choice):

```html
<div class="dark">
  <str-post mode="compose"></str-post>
</div>
```

<!-- #endregion web -->

---

<!-- #region react -->

## @stufftr/react

React hooks and components for React and Next.js applications.

### Installation

```bash
npm install @stufftr/react
```

### Hooks and components

The hooks (`useNostrAuth`, `useNostrPublish`, `useNostrEvents`) and the components' wrappers (`<StrPost>`, `<NostrPostFeed>`, `<NostrPostOutbox>`) are in [packages/react/README.md](packages/react/README.md); [React and Next.js](https://stufftr.org/kit/docs/guide/react) shows them in an app.

### Complete React Example

```tsx
import {
  StrPost,
  NostrPostFeed,
  useNostrAuth,
} from "@stufftr/react";
import { registerEnvelope } from "@stufftr/manifest/envelopeRegistry";

// An app's own post type, known by its id
registerEnvelope({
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
        <StrPost
          mode="compose"
          postType="blog-v1"
          onPublished={() => alert("Published!")}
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

With the App Router, components and hooks go in a client component (`"use client"`): [React and Next.js](https://stufftr.org/kit/docs/guide/react), and `examples/nextjs-demo`.

<!-- #endregion react -->

---

<!-- #region plugins -->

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
- Location and other metadata removed from photos and videos (JPEG, PNG, WebP, HEIC, AVIF, MP4, MOV; `keepMetadata: true` keeps them)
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

<!-- #endregion plugins -->

---

<!-- #region patterns -->

## Common Patterns

### Pattern 1: Draft Saving

`drafts` offers "Save draft": the values are saved in the browser's outbox (unsigned, with their photos to upload later), and removed once published; `<NostrPostOutbox>` lists them, and `openDraft(item)` opens one again: `<StrPost mode="compose" drafts />`. More in [Drafts, offline and sync](https://stufftr.org/kit/docs/guide/offline).

### Pattern 2: Manifest Linking

A `postType` that is a published manifest's address is linked from the events published (their `a` tag), so other apps find the manifest they were made with:

```tsx
import { StrPost } from "@stufftr/react";

export function ArticlePublisher() {
  return (
    <StrPost
      mode="compose"
      postType="30078:<pubkey>:stufftr:article-v1"
      relays={["wss://relay.damus.io", "wss://relay.primal.net"]}
      onPublished={(e) => {
        console.log(`Published ${e.detail.events.length} events`);
      }}
    />
  );
}
```

### Pattern 3: Field Visibility & Read-Only Fields

```tsx
import { StrPost } from "@stufftr/react";
import type { SpecElement } from "@stufftr/manifest/envelope";
import { registerEnvelope } from "@stufftr/manifest/envelopeRegistry";

const field = (type: string, props: Record<string, unknown>): SpecElement => ({ type, props, children: [] });

registerEnvelope({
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

export function ReviewPublisher() {
  return (
    <StrPost
      mode="compose"
      postType="review-v1"
      readonlyFields={["reviewer-name"]}
      values={{ "reviewer-name": "Your Name" }}
    />
  );
}
```

### Pattern 4: Complex Form with Arrays

```tsx
import { StrPost } from "@stufftr/react";
import type { SpecElement } from "@stufftr/manifest/envelope";
import { registerEnvelope } from "@stufftr/manifest/envelopeRegistry";

const field = (type: string, props: Record<string, unknown>): SpecElement => ({ type, props, children: [] });

registerEnvelope({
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

export function EventPublisher() {
  return (
    <StrPost
      mode="compose"
      postType="event-v1"
      values={{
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

<!-- #endregion patterns -->

---

<!-- #region best-practices -->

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

   ```tsx
   <StrPost mode="compose" postType="30078:<pubkey>:stufftr:my-manifest-v1" />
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
   <StrPost mode="view" event={event} hideFields={["draft-notes", "private-metadata"]} />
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

<!-- #endregion best-practices -->

---

<!-- #region troubleshooting -->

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

Set the read-only field's value with `values`, and its id in `readonlyFields`.

**Solution:**

```tsx
<StrPost
  mode="compose"
  readonlyFields={["author-name"]}
  values={{ "author-name": "Alice" }}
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

// 2. If using a published manifest, ensure it was properly saved
post.postType = "30078:<pubkey>:stufftr:my-manifest-v1";

// 3. Use hideFields carefully
<StrPost
  mode="view"
  event={event}
  hideFields={["private-data"]}  // Don't hide display fields
/>
```

### "Dark mode not applying"

The dark mode selector requires specific CSS setup.

**Solution:**

```tsx
// Option 1: Wrap component in dark div
<div className="dark">
  <StrPost mode="compose" />
</div>

// Option 2: Add the class on an ancestor from code
document.documentElement.classList.add('dark');

// The `dark` class swaps the --str-* token values (see Theming)
```

### "Plugin not rendering"

Ensure plugin is imported and registered.

**Solution:**

```typescript
// ✅ Correct - import registers plugin
import "@stufftr/plugin-geo"; // Side effect registration
import { StrPost } from "@stufftr/react";

// ❌ Wrong - plugin not registered
import { StrPost } from "@stufftr/react";
// Missing: import '@stufftr/plugin-geo/stub';

// Verify the field is registered:
import { getField } from "@stufftr/plugins/fields";
console.log(getField("geo")); // Should not be undefined
```

<!-- #endregion troubleshooting -->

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
