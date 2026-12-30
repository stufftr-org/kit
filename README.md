🚧 **ALPHA - API WILL CHANGE** 🚧

This project is in active development.
Expect breaking changes to the API, manifest format, and plugin system before v1.0.

---

# stufftr

> An easy-to-use library for showing and creating Nostr posts on any web page, with a deeper plugin + manifest system for complex structured content.

Use it in plain HTML through the CDN bundle, drop in Web Components, use the React wrappers, or run it headless.
Start with simple post creation and viewing, then scale up to manifest-driven structured content like reviews, articles, events, venues, and multi-event workflows.

## 🎯 What is stufftr?

**stufftr** enables you to:

✅ **Use it fast** - Add Nostr post creation, viewing, and feeds to almost any site with Web Components or the CDN bundle  
✅ **Stay simple when you want** - Works for basic kind 1 posts without needing manifests or custom plugins  
✅ **Define content once** via JSON manifest (what fields, which plugin, where data lives)  
✅ **Works everywhere** - Web Components, React, Next.js, or headless  
✅ **Automatic coordination** - Forms split into multi-event bundles with NIP-78 linking  
✅ **Composable plugins** - Media arrays, geohash locations, markdown editors, hashtags, ratings  
✅ **Field-level control** - Visibility, read-only modes, default values, prefill, exclude fields  
✅ **NIP support** - NIP-01, NIP-07 (signing), NIP-23 (articles), NIP-52 (geohash filtering), NIP-73 (identity tags), NIP-78 (manifest storage), NIP-92 (media metadata), NIP-98 (file upload auth), Blossom (media servers)

## 🧱 Architecture: The "Lego" System

## 🧱 Architecture: Package Layers

```
┌────────────────────────────────────┐
│  Your App (React, Vue, Next.js)    │
└────────────────┬───────────────────┘
                 │
    ┌────────────▼──────────────┐
    │ @stufftr/react         │  (Hooks + React Components)
    │ + Plugin Packages          │  (plugin-geo, plugin-media, etc.)
    └────────────┬──────────────┘
                 │
    ┌────────────▼──────────────────┐
    │ @stufftr/web               │  (Lit Web Components)
    │ <str-post> (StrPost)     │
    │ <str-post-feed>             │
    └────────────┬──────────────────┘
                 │
    ┌────────────▼──────────────────┐
    │ @stufftr/posts             │  (Publishing and reading posts,
    │ publish, threads, feeds       │   no UI: for any UI)
    └────────────┬──────────────────┘
                 │
    ┌────────────▼──────────────────┐
    │ @stufftr/signer            │  (NIP-07, Relay Publish/Fetch)
    │ @stufftr/plugins (Registry)│
    └────────────┬──────────────────┘
                 │
    ┌────────────▼──────────────────┐
    │ @stufftr/manifest          │  Pure TypeScript Logic
    │ Manifest validation           │
    │ Event coordination            │
    │ NIP-78 storage, lookup        │
    ├───────────────────────────────┤
    │ @stufftr/core              │  (Zero Dependencies)
    │ Nostr events, NIP helpers     │
    └───────────────────────────────┘
```

### Manifest fetching

- Manifest resolution and relay fetch logic lives in `@stufftr/signer`.
- There is a single centralized, cached helper `fetchManifestByATag` that consumer components (`feed`, post lookups) use to resolve an `a` tag (NIP-01 format for NIP-78 manifests).
  The helper deduplicates in-flight requests; for a bare id, or when asked (`fallbackToD: true`), it falls back to querying by `d` tag across authors. A full address gives that author's manifest or none.
- `fetchManifestForEvent` finds the manifest a post or wiki page was made with: its `a` address, else by its manifest label (see [MANIFEST.md](./MANIFEST.md#which-manifest-an-event-was-made-with)).

This keeps relay I/O in one place and avoids duplicate network requests.

### Packages & Plugins Status

| Package                 | Status          | Purpose                                                               |
| ----------------------- | --------------- | --------------------------------------------------------------------- |
| **@stufftr/manifest** | ✅ **Complete** | Manifest validation, event coordination, NIP-78 storage, finding a post's manifest |
| **@stufftr/core**    | ✅ **Complete** | Nostr events and standard NIP helpers (`/nostr/*`), plain helpers (`/helpers/*`); no dependencies |
| **@stufftr/signer**  | ✅ **Complete** | NIP-07 signing, relay publish/fetch                                   |
| **@stufftr/plugins** | ✅ **Complete** | Plugin registry + types (extraTags, resolveFromTags)                  |
| **@stufftr/posts**   | ✅ **Complete** | Publishing and reading posts without a UI (bundles, threads, feeds) — [README](./packages/posts/README.md) |
| **@stufftr/local**   | 🚧 **In progress** | Events on the device: the outbox (drafts, timed posts, upload later), an offline cache, sync, private spaces — [README](./packages/local/README.md) |
| **@stufftr/chat**    | 🚧 **In progress** | Private chats, groups and public channels; Marmot groups (experimental) with `@stufftr/chat-marmot`; Concord communities (experimental, in progress) with `@stufftr/chat-concord` — [README](./packages/chat/README.md) |
| **@stufftr/ai**      | 🚧 **In progress** | AI fill: a post's form filled from text with Claude or Gemini and the user's own key — [README](./packages/ai/README.md) |
| **@stufftr/embed**   | 🚧 **In progress** | Any component as a copy-paste snippet or a page to share — [README](./packages/embed/README.md) |
| **@stufftr/nsite**   | 🚧 **In progress** | Static sites on Nostr (NIP-5A), deployed from the browser — [README](./packages/nsite/README.md) |
| **@stufftr/json-render-lit** | 🚧 **In progress** | [json-render](https://github.com/vercel-labs/json-render) specs drawn with custom elements, without Nostr — [README](./packages/json-render-lit/README.md) |
| **@stufftr/pwa**     | 🚧 **In progress** | Installable apps: manifest from the tokens, service worker (offline, shares from other apps), install, update and offline elements, Vite plugin — [README](./packages/pwa/README.md) |
| **@stufftr/web**     | ✅ **Complete** | Lit web components (`StrPost`, feed)                             |
| **@stufftr/react**   | ✅ **Complete** | React hooks + wrapper components                                      |
| **@stufftr/cdn**     | ✅ **Complete** | Single-file CDN bundle (ESM + IIFE, no npm required)                  |
| **plugin-stars**        | ✅ **Complete** | Star rating (1-5 scale, customizable)                                 |
| **plugin-group**        | ✅ **Complete** | Groups: a field made of fields, once or as rows — [README](./packages/plugin-group/README.md) |
| **plugin-spec**         | ✅ **Complete** | Spec fields: a manifest's body as a tree and element forms, checked — [README](./packages/plugin-spec/README.md) |
| **plugin-geo**          | ✅ **Complete** | Geohash location picker with NIP-52 prefix tags                       |
| **plugin-profile**      | ✅ **Complete** | People picker: profile search or npub, `p` tags with roles             |
| **plugin-date**         | ✅ **Complete** | Date / date-time input; NIP-52 date and `D` day tags                  |
| **calendar**            | ✅ **Complete** | NIP-52 calendars: agenda/month, RSVP, calendars, iCalendar            |
| **article**             | ✅ **Complete** | NIP-23 long-form articles: manifest, filters, formatted view — [README](./packages/article/README.md) |
| **place-review**        | ✅ **Complete** | Place reviews of other apps (kind 30360), read only — [README](./packages/place-review/README.md) |
| **plugin-venue**        | ✅ **Complete** | OSM venue search + NIP-73 identity tags, wraps geo                    |
| **plugin-media**        | ✅ **Complete** | Multi-file upload: the user's Blossom servers, then nostr.build        |
| **plugin-markdown**     | ✅ **Complete** | Markdown editor and view; `renderMarkdown`: safe HTML of text from anyone |
| **plugin-hashtag**      | ✅ **Complete** | Hashtag array input with optional auto-extraction via `attachTo`      |
| **plugin-reference**    | ✅ **Complete** | URL/nostr reference list with optional auto-extraction via `attachTo` |
| **plugin-qr**           | ✅ **Complete** | QR codes of payment and share URIs, made locally — [README](./packages/plugin-qr/README.md) |
| **plugin-payment**      | ✅ **Complete** | Ways to pay: Lightning (NIP-57 zaps, WebLN, invoices as QR codes), on-chain Bitcoin, methods apps add — [README](./packages/plugin-payment/README.md) |
| **plugin-links**        | ✅ **Complete** | Links as players (YouTube, Spotify, SoundCloud, Vimeo, Bandcamp), sites' buttons, QR codes or links, by JSON rules; ⋯ menu per link — [README](./packages/plugin-links/README.md) |

## � Key Features

### 1. **Manifest-Driven Architecture**

Define content structure once, deploy everywhere (all keys: [MANIFEST.md](./MANIFEST.md)):

```typescript
import type { Envelope } from "@stufftr/manifest/envelope";
import { builtInPost } from "@stufftr/manifest/envelopeLoader";

const envelope: Envelope = {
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
            // Long-form articles
            props: { publishFormats: [{ id: "article", label: "Article", kinds: [30023], default: true }] },
            children: ["title", "content"],
          },
          title: {
            type: "StrTextarea",
            props: {
              label: "Title",
              type: "string",
              schema: { default: "Untitled Article" },
              mapTo: [{ kind: 30023, target: "tag", tagName: "title" }],
            },
            children: [],
          },
          content: {
            type: "StrMarkdown",
            props: { label: "Text", type: "string", required: true, mapTo: [{ kind: 30023, target: "content" }] },
            children: [],
          },
        },
      },
    },
  ],
};
// The post as headless code and the elements read it
const manifest = builtInPost(envelope);
```

### 2. **Multi-Event Coordination**

Automatically splits data across event kinds and links them via NIP-78:

```typescript
const result = coordinateEvents(manifest, formData, { pubkey });
// returns: { events: [Kind 30023, Kind 30078 (manifest)] }
```

### 3. **Selectable Publish Formats**

Manifests can offer multiple user-facing publish formats, each activating a different set of kinds.
This lets a composer keep one form while publishing, for example, either as a public Kind 1 note or as a structured NIP-78 event.

```typescript
// StrPost of the envelope's spec, with its one field
post: {
  type: "StrPost",
  props: {
    publishFormats: [
      { id: "kind1", label: "Public note", kinds: [1], default: true },
      { id: "nip78", label: "Structured review", kinds: [30078] },
    ],
  },
  children: ["review"],
},
review: {
  type: "StrTextarea",
  props: {
    label: "Review",
    type: "string",
    mapTo: [
      { kind: 1, target: "content" },
      { kind: 30078, target: "content", path: "review" },
    ],
  },
  children: [],
},
```

If a field has multiple targets, `mapBehavior` controls how it publishes:

- `first-active` (default): publish to the first mapping whose kind is active
- `all-active`: publish to every active mapping for that field

### 4. **7 Production Plugins**

Ready-to-use UI components via Web Components or React:

- **plugin-geo** - Location picker (`@stufftr/map` + geohash, NIP-52)
- **plugin-date** - Date or date and time with time zone (NIP-52 calendar event dates)
- **plugin-profile** - People picker: search profiles or paste an npub, roles (NIP-52 participants)
- **plugin-venue** - Business/POI search (Nominatim OSM, NIP-73)
- **plugin-media** - Photo/video upload (drag-drop, multi-file, Blossom, NIP-98)
- **plugin-markdown** - Rich text editor with live preview
- **plugin-hashtag** - Tag arrays with optional auto-extraction via `attachTo`
- **plugin-reference** - URL/nostr reference list with optional auto-extraction via `attachTo`
- **plugin-stars** - Customizable rating (1-5 scale)
- **plugin-qr** - QR codes of `lightning:`, `bitcoin:`, `nostr:` and web links, made locally
- **plugin-payment** - Ways to pay: Lightning zaps (NIP-57) and invoices, on-chain Bitcoin, extensible methods
- **plugin-links** - Links as players, sites' buttons, QR codes or links, by JSON rules

### 5. **Field-Level Controls**

Visibility, defaults, prefill, readonly, exclusion, and field attachment:

```typescript
"private-notes": {
  type: "StrTextarea",
  props: { label: "Notes", type: "string", schema: { default: "My notes..." }, mapTo: [/* … */] },
  children: [],
  // Shown while composing, not in the view (presentation only: published values are public)
  visible: { "$state": "/host/mode", "neq": "view" },
},

// attachTo: attach a plugin field to a target field's toolbar
// — auto-extracts data (hashtags, URLs) from the target field's content
// — renders the plugin's toggle button in the target field's toolbar
tags: {
  type: "StrHashtag",
  props: {
    type: "string[]",
    attachTo: "content", // auto-extract #hashtags from 'content', show # button in its toolbar
    mapTo: [{ kind: 1, target: "tag", tagName: "t" }],
  },
  children: [],
},
```

### 5. **Plugin Composition**

Plugins emit custom tags and reconstruct from tags:

```typescript
// plugin-venue wraps plugin-geo, adds OSM search
// Emits: ["g", geohash], ["i", "osm:node:123"], ["location", address]
// Reconstructs from all 3 tags back into VenueData object
```

### 6. **NIP Support**

Built on standardized Nostr Improvement Proposals:

| NIP        | Feature                   | Example                       |
| ---------- | ------------------------- | ----------------------------- |
| **NIP-01** | Base protocol             | All events build on this      |
| **NIP-07** | Browser extension signing | `window.nostr.signEvent()`    |
| **NIP-22** | Comments (kind 1111)      | Comments on events other than notes |
| **NIP-23** | Kind 30023 (articles)     | Long-form content             |
| **NIP-52** | Geohash prefix tags       | Relay-side location filtering |
| **NIP-73** | External identity tags    | Countries, profile URLs; OSM IDs in our own `osm:` namespace ([conventions](./NOSTR_CONVENTIONS.md)) |
| **NIP-78** | Manifest storage          | Kind 30078 structured data    |
| **NIP-98** | HTTP file server auth     | nostr.build upload            |
| **NIP-92** | Media metadata (`imeta`)  | Media plugin                  |
| **Blossom** | Media servers (BUD-01/02/03) | Media plugin upload       |

## 🏃 Quick Start

### CDN (No Build Tools Required)

The fastest way to get started — add one script tag:

```html
<!DOCTYPE html>
<html>
  <head>
    <script
      type="module"
      src="https://stufftr.org/kit/stufftr.js"
    ></script>
  </head>
  <body>
    <h1>Create a Post</h1>
    <str-post mode="compose"></str-post>
  </body>
</html>
```

Or use the IIFE build for older browsers:

```html
<script src="https://stufftr.org/kit/stufftr.iife.js"></script>
```

**📦 What's included:** All web components (`<str-post>`, `<str-post-feed>`, …) + all 6 plugins are automatically registered.
[Full CDN docs →](./packages/cdn/README.md)

---

### Web Components (With npm)

```html
<!DOCTYPE html>
<html>
  <head>
    <script type="module">
      import "@stufftr/web";
    </script>
  </head>
  <body>
    <str-post mode="compose"></str-post>
  </body>
</html>
```

### React

```tsx
import { StrPost, useNostrAuth } from "@stufftr/react";

export default function App() {
  const { pubkey, login } = useNostrAuth();

  return !pubkey ? (
    <button onClick={login}>Login with Nostr</button>
  ) : (
    <StrPost mode="compose" />
  );
}
```

Detailed setup: [QUICKSTART.md](./QUICKSTART.md)

```typescript
import { coordinateEvents } from "@stufftr/manifest/coordinator";
import { validateManifest, getFieldsByKind } from "@stufftr/manifest/manifest";
import type { NostrPostManifest, PostField } from "@stufftr/manifest/types";
```

### [@stufftr/signer](./packages/signer) ✅

**Status:** Complete

NIP-07 browser extension integration and relay communication.

```typescript
import { NostrSigner } from "@stufftr/signer";

const signer = new NostrSigner();
await signer.signEvent(event);
```

### [@stufftr/plugins](./packages/plugins) ✅

**Status:** Complete

The plugin interface: fields, views, actions and components, registered by id (see [PLUGINS.md](./PLUGINS.md)).
The field plugins themselves (stars, media, Markdown, geo, hashtags, venues, …) are packages of their own (`@stufftr/plugin-*`); their `/stub` entries register them so they load when a manifest uses them.

```typescript
import "@stufftr/plugin-stars/stub";
import { getField, loadField } from "@stufftr/plugins/fields";

await loadField("stars");
const stars = getField("stars");
```

### [@stufftr/web](./packages/web) ✅

**Status:** Complete

Universal Web Components that work in any framework or vanilla HTML.

```html
<str-post mode="compose"></str-post>
<str-post mode="view" address="30023:<pubkey>:<d-tag>"></str-post>
<str-post-feed></str-post-feed>
```

Built-in plugin loading:

- `@stufftr/web` lazy-loads built-in plugin UI modules when a manifest uses them.
- This keeps SSR safe while still making built-in manifest plugins work automatically.
- Built-in plugin ids supported automatically: `media`, `hashtag`, `stars`, `geo`, `date`, `profile`, `embed`, `venue`, `markdown`, `list`.
- You only need manual plugin imports for custom or external plugin packages.

`<str-post>` is `StrPost`: it composes, edits and shows posts (`mode`: `compose`, `edit`, `view`; see [its docs](./packages/web/README.md#str-post)).
Composing with no `postType`, no `event` and nothing placed inside, it writes a kind 1 note; an event that names no post type is shown with its kind's (the standard kind 1 post type for notes).
This means text, media (`r` tags), and hashtags (`t` tags) render out of the box for standard kind 1 posts.

A note's text shows the way other Nostr clients do (`<str-note-text>`): links, images and videos (by file extension or the event's `imeta` tags), `#hashtags` and `nostr:` references in place; `nostr:npub…` / `nostr:nprofile…` mentions show the person's name once their profile loads.
`nostr-link-base` (default `https://njump.me/`) sets where `nostr:` references link to.

Reply context: `replyTo` (`{ replyToEventId, replyToPubkey, rootEventId, rootPubkey, rootAddress }`; an addressable root makes the reply a NIP-22 comment, kind 1111, naming it by address), shown above the post unless `hideParts` has `reply`; `editable: true` in it lets the author edit it.
`hideParts` leaves out parts, e.g. `header` (the post type's name and description) and `menu` (the "⋯" menu: what's on this device, Embed / Share).

Its button publishes with `publishPost` of `@stufftr/posts` (plugins' publish hooks included); an app that wants the unsigned event or to publish itself sets `publisher`.
While publishing it shows the running step (uploads, linked pages such as a venue's wiki page, signing, and "waiting for your signer to approve" while a signature is pending) and the fields that failed validation.
Publish hooks that take longer than 90 s fail the publish.
After the post is out, plugins' after-publish steps run (e.g. saving its venue to lists); one that fails shows as "Published, but: …" and doesn't undo the post.
A publish format with `kinds: []` publishes no post, only the plugins' steps ("Done!").
Events: `str-post-published` (`{ events, afterPublishErrors }`), `str-post-queued`, `str-post-status`, `str-state-change`.

In view mode technical metadata is hidden by default; `show-kind` and/or `show-tags` show it.
Author name and avatar render when profile metadata is available.

`<str-post-feed>` interaction API:

- `comments-enabled` (default `true`)
- `reactions-enabled` (default `true`)
- `commentManifest` (defaults to standard kind 1 manifest; the reply box is a `StrPost` drawing the post type with that id, so it must be registered or published under it)
- `reactionOptions` (defaults to `['+', '❤️', '🔥', '😂']`)

`<str-post-feed>` supports direct Nostr filtering (`authors`, `kinds`, `ids`, `since`, `until`, `limit`, `search`) plus universal tag filters via `tagFilters` / `filter-tags` (for example `#g` geohash and `#i` OSM identity tags), and [`filters`](MANIFEST.md#filters) for "any of these", with values from Nostr lists.
It also supports advanced multi-filter `REQ` queries through the `filters` property, a `layout` hook (how posts are laid out) and `trustedEditors`.
Maps are [`@stufftr/map`](./packages/map/README.md): `<str-map>` and React's `StrMap` with places from Nostr, OpenStreetMap and your own lists, search, and the user's own servers.

NIP-52 calendars are [`@stufftr/calendar`](./packages/calendar/README.md): `<str-calendar-agenda>` (a date window or a month, by day), RSVP, calendars and iCalendar.

Detailed examples: [packages/cdn/README.md](./packages/cdn/README.md)

### [@stufftr/react](./packages/react) ✅

**Status:** Complete

React hooks and components for Next.js/React apps.

```tsx
import {
  StrPost,
  NostrPostFeed,
  useNostrAuth,
} from "@stufftr/react";

function App() {
  const { pubkey, login } = useNostrAuth();
  return <StrPost mode="compose" />;
}
```

`@stufftr/react` wrappers expose the same interaction capabilities as web components:

- `NostrPostFeed`: `commentsEnabled`, `reactionsEnabled`, `commentManifest`, `reactionOptions`
- `StrPost`: the element's properties as props (`mode`, `postType`, `event`, `replyTo`, `showKind`, `showTags`, …), its events as `onPublished`, `onQueued`, `onStatus`, `onStateChange`

`useNostrPublish()` publishes like `<str-post>` (`publishPost` of `@stufftr/posts`) and defaults to `STANDARD_KIND1_POST_MANIFEST` when `manifest` is omitted.

`NostrPostFeed` supports the same advanced filtering options as the web component:

```tsx
import { NostrPostFeed } from "@stufftr/react";

export function VenueFeed({ placeId }: { placeId: string }) {
  return (
    <NostrPostFeed
      kinds={[1]}
      limit={20}
      filterTags={`#i:osm:node:${placeId},#g:u09tvw`}
    />
  );
}
```

You can also use object/advanced forms:

```tsx
<NostrPostFeed
  tagFilters={{ "#i": [`osm:node:${placeId}`], "#g": ["u09tvw"] }}
  since={Math.floor(Date.now() / 1000) - 60 * 60 * 24 * 7}
  search="review"
/>

<NostrPostFeed
  filters={[
    { kinds: [1], "#g": ["u09tvw"], limit: 20 },
    { kinds: [30023], "#t": ["review"], limit: 20 },
  ]}
/>
```

### [@stufftr/cdn](./packages/cdn) ✅

**Status:** Complete

Single-file CDN bundle with all components and plugins — no npm required.

**Deployed at:** https://stufftr.org/kit/

```html
<!-- ESM (recommended) -->
<script
  type="module"
  src="https://stufftr.org/kit/stufftr.js"
></script>

<!-- IIFE (classic) -->
<script src="https://stufftr.org/kit/stufftr.iife.js"></script>

<!-- Use components -->
<str-post mode="compose"></str-post>
```

**Bundle size:** ~1.2 MB raw / under 400 KB gzipped

## 🎨 Key Features

### 1. Manifest-Driven

Define your content structure once, use it everywhere.

### 2. Multi-Event Splitting

Automatically split complex data across multiple Nostr event kinds:

- Kind 1 for social/shareable content
- Kind 30078 for rich structured data
- Kind 30023 for long-form articles

### 3. Type-Safe

Full TypeScript support with strict mode enabled.

### 4. Functional & Pure

No classes, no mutations, just pure functions and immutable data.

### 5. Framework-Agnostic

Core logic works in any JavaScript environment.
UI layers available for Web Components and React.

## 🛠️ Development

### Prerequisites

- Node.js >= 22.12
- pnpm >= 9

### Setup

```bash
# Clone the repository
git clone https://github.com/stufftr-org/kit.git
cd kit

# Install dependencies
pnpm install

# Build all packages
pnpm build

# Run type checking
pnpm typecheck

# Lint and format
pnpm lint:fix
pnpm format
```

### Project Structure

```
kit/
├── packages/
│   └── core/              ✅ Headless logic
│       ├── src/
│       │   ├── types.ts        # Core type definitions
│       │   ├── manifest.ts     # Manifest validation
│       │   └── coordinator.ts  # Event coordination
│       └── package.json
├── DEVELOPMENT_GUIDE.md   # Comprehensive dev guide
├── EXAMPLES.md            # Usage examples
└── package.json           # Monorepo root
```

## 📚 Documentation

- **[Quick Start Guide](./QUICKSTART.md)** - Get started from installation to working examples
- **[Usage Guide](./USAGE_GUIDE.md)** - Complete API reference for all packages
- **[Manifest Reference](./MANIFEST.md)** - The envelope, the post, fields and component props
- **[Examples](./EXAMPLES.md)** - Real-world usage examples and code samples
- **[Development Guide](./DEVELOPMENT_GUIDE.md)** - Comprehensive guide for contributors
- **[Architecture](./ARCHITECTURE.md)** - System design and technical architecture
- **[Plugins](./PLUGINS.md)** - Creating and using custom plugins
- **[Nostr Conventions](./NOSTR_CONVENTIONS.md)** - Our tags and formats beyond the NIPs

## 🎯 Roadmap

Planned and finished work is tracked in [GitHub Issues](https://github.com/stufftr-org/kit/issues).

## 🚀 Getting Started

```bash
# Install dependencies
pnpm install

# Build all 15 packages (11 libraries + 3 examples + manifest creator)
pnpm -r build

# Watch mode for development
pnpm -r dev

# Type checking
pnpm typecheck

# Linting + formatting with Biome
pnpm lint
pnpm format
```

## 📚 Documentation

| Guide                                              | Purpose                                                              |
| -------------------------------------------------- | -------------------------------------------------------------------- |
| **[QUICKSTART.md](./QUICKSTART.md)**               | Setup for Web Components, React, Next.js                             |
| **[USAGE_GUIDE.md](./USAGE_GUIDE.md)**             | Complete API reference for all packages                              |
| **[MANIFEST.md](./MANIFEST.md)**                   | Manifest reference: the envelope, fields, component props, wiki entity manifests |
| **[ARCHITECTURE.md](./ARCHITECTURE.md)**           | Design decisions, NIP support, patterns                              |
| **[DEVELOPMENT_GUIDE.md](./DEVELOPMENT_GUIDE.md)** | Contributing, technical standards                                    |
| **[EXAMPLES.md](./EXAMPLES.md)**                   | Real-world code examples                                             |
| **[PLUGINS.md](./PLUGINS.md)**                     | Creating custom UI plugins                                           |
| **[INTEGRATION.md](./INTEGRATION.md)**             | Using in other projects, Vercel deployment, venue review app example |
| **[PROJECT_SUMMARY.md](./PROJECT_SUMMARY.md)**     | Technical implementation summary                                     |
| **[NOSTR_CONVENTIONS.md](./NOSTR_CONVENTIONS.md)** | Our tags and formats beyond the NIPs, and what other clients see     |

## 🤝 Contributing

Contributions are welcome. Please comment on the issue before you start, as several people work at the same time: see [CONTRIBUTING.md](./CONTRIBUTING.md).

Our coding standards:

1. **Max 500 lines per file** - Refactor if exceeded
2. **No barrel files** - Use explicit subpath exports in package.json
3. **Functional style** - Pure functions, immutable data
4. **TypeScript strict mode** - Full type safety
5. **Biome for linting** - Unified formatting and linting

See [DEVELOPMENT_GUIDE.md](./DEVELOPMENT_GUIDE.md) for complete standards.

## 📄 License

MIT

## 🔗 Resources

- [Nostr Protocol](https://nostr.com/)
- [NIP-01: Basic Protocol](https://github.com/nostr-protocol/nips/blob/master/01.md)
- [NIP-07: Nostr Sign-in Flow](https://github.com/nostr-protocol/nips/blob/master/07.md)
- [NIP-23: Long-form Content](https://github.com/nostr-protocol/nips/blob/master/23.md)
- [NIP-23: Long-form Content](https://github.com/nostr-protocol/nips/blob/master/23.md)
- [NIP-52: Calendar Events](https://github.com/nostr-protocol/nips/blob/master/52.md)
- [NIP-73: External Content ID](https://github.com/nostr-protocol/nips/blob/master/73.md)
- [NIP-78: App-specific Data](https://github.com/nostr-protocol/nips/blob/master/78.md)
- [NIP-98: HTTP Auth](https://github.com/nostr-protocol/nips/blob/master/98.md)

---

**Built with ❤️ for the Nostr ecosystem**
