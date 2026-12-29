# Architecture & Design Decisions

<!-- #region body -->

## Why These Choices?

### 1. Core: Zero Dependencies

**@stufftr/core** (Nostr events, standard NIP helpers, plain helpers) has ZERO dependencies by design, and **@stufftr/manifest** (manifest parsing, validation, event coordination) builds on it without a UI (ADR-0011):

- **Pure TypeScript logic** - manifest parsing, validation, event coordination
- **Creates unsigned events** - doesn't sign or publish
- **Environment agnostic** - works in browsers, Node.js, Deno, React Native, CloudFlare Workers
- **Your choice of Nostr library** - use NDK, nostr-tools, or any signing method

```typescript
// Core just creates unsigned events
const result = coordinateEvents(manifest, formData, { pubkey: "..." });

// YOU choose how to sign
const signed = await window.nostr.signEvent(result.data.events[0]);
// OR
const signed = await ndk.signEvent(result.data.events[0]);
// OR
const signed = await nostrTools.finalizeEvent(
  result.data.events[0],
  privateKey,
);
```

### 2. Web Components: Lit vs Stencil

**Why Lit?**

| Lit                        | Stencil                 |
| -------------------------- | ----------------------- |
| ~5KB runtime               | ~30KB + build toolchain |
| Works directly in browsers | Requires compilation    |
| Simple decorators          | More complex setup      |
| Standard Web Components    | Stencil-specific APIs   |
| Vite/Rollup friendly       | Custom compiler         |

**Styling Approach**

Instead of bundling a UI framework, every component builds on `@stufftr/ui`: Material 3 style design tokens (`--str-*` CSS custom properties, generated from token data) and shared primitives (`str-button`, `str-input`, `str-card`, …).
Tokens and primitives sit in CSS cascade layers, so a page's own CSS always wins:

```css
/* Brand every component with a few tokens */
:root {
  --str-color-primary: #8b5cf6;
  --str-radius: 12px;
}

/* Reach inside a component through its parts */
str-post::part(card) {
  box-shadow: none;
}
```

Benefits:

- Small bundle, no UI library dependency (the CDN bundle stays one file)
- One look for every package and plugin, light and dark (the `dark` class swaps token values)
- Three levels of customization: tokens, `::part()`, `registerStyles` (add to or replace a component's styles), and an unstyled mode
- Tokens are data too (`resolveTokens`), for canvas drawing or other UI libraries

### 3. Plugin System: Framework-Agnostic

Plugins return DOM elements, not JSX or framework-specific code:

```typescript
export const starsPlugin: FieldPlugin = {
  id: "stars",
  type: "number",

  // Returns vanilla HTMLElement
  renderInput: (ctx) => {
    const container = document.createElement("div");
    // ... create DOM elements
    return container;
  },

  renderView: (value, field) => {
    const stars = document.createElement("div");
    // ... create star display
    return stars;
  },
};
```

This works in:

- Lit Web Components ✅
- React (via refs) ✅
- Vue ✅
- Svelte ✅
- Vanilla JS ✅

## Plugin Composition Pattern

### The Problem

Venue selection and location picking are similar - both need maps.
But they have different search UIs (venue = Nominatim OSM search, geo = geohash input).

### The Solution

**plugin-venue wraps plugin-geo** instead of duplicating logic:

```typescript
// plugin-venue core.ts
export const venue = {
  inputTagName: "str-venue-input",  // Custom input
  viewTagName: "str-venue-view",    // Custom view

  // Emit: geohash + OSM identity tag + address
  extraTagsFn: (fieldId, value, manifest, { pubkey }) => [
    ["g", value.geohash],
    ["i", `osm:node:${value.osmId}`, ""],  // `i` tag (NIP-73 style; `osm:` is our namespace)
    ["location", value.address]
  ],

  // Reconstruct from tags
  resolveFromTagsFn: (fieldId, tags) => ({
    geohash: tags.find(t => t[0] === "g")?.[1],
    osmId: tags.find(t => t[0] === "i")?.[1]?.replace("osm:node:", ""),
    address: tags.find(t => t[0] === "location")?.[1],
  })
}

// plugin-venue input wraps geo-input
<str-venue-input>
  <input placeholder="Search venues..." @change=${...} />
  <str-geo-input hideSearch="${true}" />  // ← Hide geo search
  <venue-card ${value} />
</str-venue-input>
```

**Benefits:**

- Single source of truth for map UI
- Venue adds search overlay, nothing else
- Both plugins emit/read from tags independently

## Plugin Hooks

### extraTagsFn - Emit Custom Tags

**Use Case:** Plugin needs to emit multiple tags or derived values

```typescript
extraTagsFn?: (
  fieldId: string,
  value: unknown,
  manifest: NostrPostManifest,
  options: { pubkey: string }
) => Array<[string, ...string[]]>
```

**Example:** plugin-geo emits NIP-52 prefix tags

```typescript
extraTagsFn: (fieldId, value, manifest, opts) => [
  ["g", "u09tvw"], // Full precision
  ["g", "u09tv"], // 5 chars (for relay filtering)
  ["g", "u09t"], // 4 chars
  ["g", "u09"], // 3 chars
  ["g", "u0"], // 2 chars
];
```

Coordinator automatically merges all extra tags into the event.

### resolveFromTagsFn - Reconstruct from Tags

**Use Case:** Plugin needs to read back values from event tags

```typescript
resolveFromTagsFn?: (
  fieldId: string,
  tags: Array<[string, ...string[]]>,
  manifest: NostrPostManifest
) => unknown
```

**Example:** plugin-venue reads geo + identity tags

```typescript
resolveFromTagsFn: (fieldId, tags) => {
  const geohash = tags.find((t) => t[0] === "g")?.[1];
  const iTag = tags.find((t) => t[0] === "i")?.[1];

  return {
    geohash,
    osmId: iTag?.replace("osm:node:", ""),
    lat: decodeGeohash(geohash).latitude,
    lon: decodeGeohash(geohash).longitude,
  };
};
```

View component uses this to reconstruct objects from tags.

## Field Visibility Controls

### Showing and hiding in a manifest

A field's element takes json-render's `visible` condition, over the post's values at `/post/<id>` and the host's context at `/host` ([MANIFEST.md](./MANIFEST.md#showing-and-hiding)):

**Use Cases:**

1. **Shown only while composing** (hidden from viewers)

   ```json
   "visible": { "$state": "/host/mode", "neq": "view" }
   ```

2. **Shown only for some values of another field**

   ```json
   "visible": { "$state": "/post/paid", "eq": true }
   ```

3. **Never shown** (a field filled by code, e.g. "Add" on an entity page)
   ```json
   "visible": false
   ```

`visible` only shows and hides: a field needed only in some cases is a rule, not `required`.

### Component-Level Control

Composer also supports props:

- `excludeFields: string[]` - Hide specific fields from form
- `readonlyFields: string[]` - Make fields read-only
- `prefill: Record<string, unknown>` - Pre-populate values

## Manifest Inheritance

Manifests can inherit from one or more parents via the envelope's `extends`, enabling shared base definitions without duplicating fields.
A child writes only what it changes, by element id.

### Single parent

```typescript
const restaurantReview = {
  $schema: "stufftr:manifest@0.1.0",
  id: "restaurant-review",
  version: "1.0.0",
  // Full NIP-78 address: "30078:<pubkey>:stufftr:<manifest-id>"
  // or a bare id, looked up where an app registered it, then at the author: 'base-review'
  extends: "30078:alice_pubkey:stufftr:base-review",
  body: [
    {
      format: "json-render@0.24",
      spec: {
        elements: {
          // "..." keeps the parent's fields, then appends a new one
          post: { children: ["...", "cuisine"] },
          // Override just the label; the other props are inherited from the parent
          body: { props: { label: "Restaurant Review" } },
          cuisine: {
            type: "StrHashtag",
            props: { label: "Cuisine", type: "string[]", mapTo: [{ kind: 1, target: "tag", tagName: "t" }] },
            children: [],
          },
        },
      },
    },
  ],
};
```

### Multiple parents

When two orthogonal concerns belong to the same form, use an array.
Parents are merged **left-to-right** (rightmost sibling wins on conflict), then the child is applied on top:

```typescript
const coffeeInCafe = {
  $schema: "stufftr:manifest@0.1.0",
  id: "coffee-in-cafe",
  version: "1.0.0",
  extends: [
    "30078:alice_pubkey:stufftr:coffee-review", // left — lower priority
    "30078:alice_pubkey:stufftr:cafe-visit", // right — wins on conflict
  ],
  body: [
    {
      format: "json-render@0.24",
      spec: {
        elements: {
          // Override the shared 'notes' field's texts from both parents
          notes: { props: { label: "Review", placeholder: "How was the coffee and the cafe?" } },
        },
      },
    },
  ],
};
```

This avoids the awkward chain `coffee-review extends cafe-visit` (which would imply one is a sub-type of the other) without duplicating fields.

### Merge rules (applied by `loadEnvelope` and `resolveEnvelope`)

One way for the whole envelope ([MANIFEST.md](./MANIFEST.md#merging-extends)):

| Property         | Rule |
| ---------------- | ---- |
| Objects          | Merge per key, the child winning; `null` removes (an element, a prop) |
| `body`           | Entries merge by `format`; `fields` and `rules` by `id` |
| `check`, `visible` | A rule's `check` and an element's `visible` replace the parent's whole |
| `children`, slots | `"..."` stands for the parent's ids (`["...", "price"]` appends); without it the child's list replaces the parent's |
| Other arrays     | Replace the parent's |
| `extends`        | Consumed and **not** forwarded to the merged manifest |

For array `extends`, sibling parents are merged in the same left-to-right fashion before the child is applied.

### Fetching and resolving at runtime

`fetchManifestByATag` (from `@stufftr/manifest/lookup`) always returns a fully resolved post type: it resolves the envelope's whole `extends` chain (`resolveEnvelope`), fetching parents from relays:

```typescript
import { fetchManifestByATag } from "@stufftr/manifest/lookup";

const stored = await fetchManifestByATag(
  "30078:<pubkey>:stufftr:coffee-in-cafe",
  ["wss://relay.example"],
);
// stored.manifest is the merged post (a NostrPostManifest), ready to use
```

There is no separate "fetch raw" vs "fetch resolved" API — the resolved result is always what callers get.

### Cycle and depth protection

A cycle in `extends` is a `fatal` issue (`extends-cycle`): the manifest isn't loaded, and `fetchManifestByATag` returns nothing for it.
A parent that isn't found is an `event` issue (`parent-missing`).

## Supported NIPs

| NIP        | Purpose                      | How                                                |
| ---------- | ---------------------------- | -------------------------------------------------- |
| **NIP-01** | Base protocol                | All events build on this                           |
| **NIP-07** | Browser extension signing    | useNostrAuth() connects to window.nostr            |
| **NIP-22** | Comments (kind 1111)         | Comments on anything but notes (`@stufftr/core/nostr/comments`) |
| **NIP-23** | Kind 30023 (articles)        | `StrPost`'s `publishFormats`: `[{ kinds: [30023] }]` |
| **NIP-52** | Geohash prefix tags          | plugin-geo emits ["g", "u09"], ["g", "u09t"], etc. |
| **NIP-73** | External identity (`i` tags) | `iso3166:` countries, profile URLs; plus our own `osm:`, `gplace:`, `gcid:`, `wikidata:` ([NOSTR_CONVENTIONS.md](./NOSTR_CONVENTIONS.md#external-ids-i-tags)) |
| **NIP-78** | Kind 30078 (app data)        | manifestRef links composer to manifest event       |
| **NIP-98** | HTTP auth (kind 27235)       | plugin-media signs upload to nostr.build           |
| **Blossom** | Media by hash (kind 24242, 10063) | plugin-media uploads to the user's servers first |

<!-- #endregion body -->
