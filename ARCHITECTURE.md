# Architecture & Design Decisions

## Why These Choices?

### 1. Core: Zero Dependencies

**@stufftr/core** (Nostr events, standard NIP helpers, plain helpers) has ZERO dependencies by
design, and **@stufftr/manifest** (manifest parsing, validation, event coordination) builds on it
without a UI (ADR-0011):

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

Instead of bundling a UI framework, every component builds on `@stufftr/ui`: Material 3 style
design tokens (`--str-*` CSS custom properties, generated from token data) and shared primitives
(`str-button`, `str-input`, `str-card`, …). Tokens and primitives sit in CSS cascade layers, so a
page's own CSS always wins:

```css
/* Brand every component with a few tokens */
:root {
  --str-color-primary: #8b5cf6;
  --str-radius: 12px;
}

/* Reach inside a component through its parts */
str-post-view::part(card) {
  box-shadow: none;
}
```

Benefits:

- Small bundle, no UI library dependency (the CDN bundle stays one file)
- One look for every package and plugin, light and dark (the `dark` class swaps token values)
- Three levels of customization: tokens, `::part()`, `registerStyles` (add to or replace a
  component's styles), and an unstyled mode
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

Venue selection and location picking are similar - both need maps. But they have different search UIs (venue = Nominatim OSM search, geo = geohash input).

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

### Three-State Visibility

```typescript
interface FieldVisibility {
  edit: "visible" | "hidden" | "readonly"; // In composer
  view: "visible" | "hidden"; // In viewer
}
```

**Use Cases:**

1. **Author-only notes** (hidden from viewers)

   ```typescript
   visibility: { edit: "visible", view: "hidden" }
   ```

2. **Read-only metadata** (set by system, not user)

   ```typescript
   visibility: { edit: "readonly", view: "visible" }
   ```

3. **Hidden internal fields** (not in manifests or UI)
   ```typescript
   visibility: { edit: "hidden", view: "hidden" }
   ```

### Component-Level Control

Composer also supports props:

- `excludeFields: string[]` - Hide specific fields from form
- `readonlyFields: string[]` - Make fields read-only
- `prefill: Record<string, unknown>` - Pre-populate values

## Manifest Inheritance

Manifests can inherit from one or more parents via the `extends` field, enabling shared base definitions without duplicating fields.

### Single parent

```typescript
const restaurantReview = {
  id: "restaurant-review",
  version: "1.0.0",
  // Full NIP-78 a-tag: "30078:<pubkey>:stufftr:<manifest-id>"
  // or bare ID for author-agnostic lookup: 'base-review'
  extends: "30078:alice_pubkey:stufftr:base-review",
  fields: [
    // Override just the label; other metadata keys are inherited from parent
    {
      id: "body",
      uiPlugin: "textarea",
      mapTo: [{ kind: 1, target: "content" }],
      metadata: { label: "Restaurant Review" },
    },
    // Append a new field not in the parent
    {
      id: "cuisine",
      uiPlugin: "hashtag",
      mapTo: [{ kind: 1, target: "tag", tagName: "t" }],
    },
  ],
};
```

### Multiple parents

When two orthogonal concerns belong to the same form, use an array. Parents are merged **left-to-right** (rightmost sibling wins on conflict), then the child is applied on top:

```typescript
const coffeeInCafe = {
  id: "coffee-in-cafe",
  version: "1.0.0",
  extends: [
    "30078:alice_pubkey:stufftr:coffee-review", // left — lower priority
    "30078:alice_pubkey:stufftr:cafe-visit", // right — wins on conflict
  ],
  fields: [
    // Override the shared 'notes' field label from both parents
    {
      id: "notes",
      uiPlugin: "textarea",
      mapTo: [{ kind: 1, target: "content" }],
      metadata: {
        label: "Review",
        placeholder: "How was the coffee and the cafe?",
      },
    },
  ],
};
```

This avoids the awkward chain `coffee-review extends cafe-visit` (which would imply one is a sub-type of the other) without duplicating fields.

### Merge rules (applied by `resolveManifest`)

| Property         | Rule                                                                                                                                                    |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`, `version`  | Child's value always wins                                                                                                                               |
| `fields`         | Parent fields are the base; child overrides by `id`; field `metadata` and `input` are **shallow-merged** (child patches individual keys); child-only fields appended |
| `publishFormats` | Same override-then-append as fields                                                                                                                     |
| `metadata`       | Shallow-merged; child wins on conflicts                                                                                                                 |
| `linkManifest`   | Child takes priority; falls back to parent                                                                                                              |
| Other objects    | Keys whose values are objects in both, e.g. `wikiConfig`, merge per key; a list of entries with ids (`rules`, `view.sections`, `wikiConfig.links`, `lists`) keeps the parent's, a child entry with the same `id` replacing its parent's, then appends the child's new ones (by `id` only, never by label), so a child can translate labels; any other value is the child's |
| `extends`        | Consumed and **not** forwarded to the resolved manifest                                                                                                 |

For array `extends`, sibling parents are merged in the same left-to-right fashion before the child is applied.

### Fetching and resolving at runtime

`fetchManifestByATag` (from `@stufftr/signer`) always returns a fully resolved manifest — it walks the entire `extends` chain automatically, fetching parents in parallel where possible:

```typescript
import { fetchManifestByATag } from "@stufftr/signer";

const stored = await fetchManifestByATag(
  "30078:<pubkey>:stufftr:coffee-in-cafe",
  ["wss://relay.example"],
);
// stored.manifest is the fully-merged definition, ready to use
```

There is no separate "fetch raw" vs "fetch resolved" API — the resolved result is always what callers get.

### Cycle and depth protection

`fetchManifestByATag` tracks visited canonical a-tags (for example, `30078:<pubkey>:<dTag>`) in a `Set` and enforces a hard depth limit of **10** levels. If a cycle or an overly deep chain is detected, inheritance stops at the offending node and a `console.warn` is emitted. The partial manifest is returned rather than throwing, so the UI still renders.

## Supported NIPs

| NIP        | Purpose                      | How                                                |
| ---------- | ---------------------------- | -------------------------------------------------- |
| **NIP-01** | Base protocol                | All events build on this                           |
| **NIP-07** | Browser extension signing    | useNostrAuth() connects to window.nostr            |
| **NIP-22** | Comments (kind 1111)         | Comments on anything but notes (`@stufftr/core/nostr/comments`) |
| **NIP-23** | Kind 30023 (articles)        | Manifest publishFormats: [{ kinds: [30023] }]      |
| **NIP-52** | Geohash prefix tags          | plugin-geo emits ["g", "u09"], ["g", "u09t"], etc. |
| **NIP-73** | External identity (`i` tags) | `iso3166:` countries, profile URLs; plus our own `osm:`, `gplace:`, `gcid:`, `wikidata:` ([NOSTR_CONVENTIONS.md](./NOSTR_CONVENTIONS.md#external-ids-i-tags)) |
| **NIP-78** | Kind 30078 (app data)        | manifestRef links composer to manifest event       |
| **NIP-98** | HTTP auth (kind 27235)       | plugin-media signs upload to nostr.build           |
| **Blossom** | Media by hash (kind 24242, 10063) | plugin-media uploads to the user's servers first |
