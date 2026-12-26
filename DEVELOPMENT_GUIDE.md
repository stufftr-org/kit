# stufftr Development Guide

## Project Overview

**stufftr** is a Plugin + Manifest Architecture for creating and viewing complex Nostr content.
It uses layered architecture where different packages handle specific concerns.

**Tagline:** Manifest-Driven UI Engine for Structured Nostr Content  
**Status:** All core packages complete ✅

## Architecture Layers

```
                    Your App
            (React, Vue, Next.js, etc.)
                      │
     ┌────────────────▼─────────────────┐
     │ @stufftr/react                │
     │ (Hooks + Components)             │
     │ + Plugin Packages                │
     └────────────────┬─────────────────┘
                      │
     ┌────────────────▼─────────────────┐
     │ @stufftr/web                  │
     │ (Lit Web Components)             │
     │ <str-post> (StrPost)      │
     │ <str-post-feed>                │
     └────────────────┬─────────────────┘
                      │
     ┌────────────────▼──────────────────┐
     │ @stufftr/signer               │
     │ (NIP-07 signing + relay)         │
     │ @stufftr/plugins (registry)   │
     └────────────────┬──────────────────┘
                      │
     ┌────────────────▼──────────────────┐
     │ @stufftr/manifest             │
     │ Manifest validation              │
     │ Event coordination               │
     │ NIP-78 storage, lookup           │
     ├──────────────────────────────────┤
     │ @stufftr/core                 │
     │ (Zero Dependencies)              │
     │ Nostr events, NIP helpers        │
     └──────────────────────────────────┘
```

## Package Breakdown (All Complete ✅)

### Core Packages (5)

#### 1. **@stufftr/manifest** ✅ (Headless) and **@stufftr/core**

**Location:** `packages/manifest/`, `packages/core/`  
**Status:** Complete - Production ready

**Purpose:** Pure TypeScript event coordination (`manifest`), on a base without dependencies (`core`: Nostr events and NIP helpers under `/nostr/*`, plain helpers under `/helpers/*`; ADR-0011)

**Key Files (`packages/manifest/src`):**

- `envelope.ts` - The manifest format: the envelope around json-render specs (`Envelope`, its JSON Schema)
- `envelopeLoader.ts` - Loading an envelope (`loadEnvelope`, `resolveEnvelope`, `builtInPost`): merging, issues, and the post headless code reads
- `envelopeNostr.ts` - Envelopes as kind 30078 events (`envelopeToEvent`, `eventToEnvelope`)
- `types.ts` - Type system of the loaded post (NostrPostManifest, PostField, NostrTarget, etc.)
- `manifest.ts` - Manifest validation
- `coordinator.ts` - Event coordination and field defaults
- `lookup.ts` - Finding a manifest on relays and a post's manifest
- `nip78.ts` - NIP-78 manifest serialization

**Features:**

- ✅ Multi-event coordination (split across kinds)
- ✅ Manifest validation
- ✅ Form data validation with type checking
- ✅ Default values (manifest-level defaults: the value schema's `default`)
- ✅ Showing and hiding fields (an element's `visible`, json-render conditions)
- ✅ extraTagsFn hook for plugin tag emission
- ✅ Geohash prefix tag expansion (NIP-52)
- ✅ Hashtag auto-extraction from Kind 1 content
- ✅ NIP-78 event serialization/deserialization

#### 2. **@stufftr/signer** ✅

**Location:** `packages/signer/`  
**Status:** Complete

**Purpose:** NIP-07 browser extension signing and relay communication

**Features:**

- ✅ NIP-07 extension detection and fallback retry (up to 10x)
- ✅ Event signing
- ✅ Event publishing to relays
- ✅ Event fetching from relays with filters: one shared connection per relay (applesauce-relay, ADR-0015; publishing uses it too), a session cache answering first (the relays still asked), the first answer then the rest (`waitForAll` with a settle time; `complete` for reads a write builds on)

#### 3. **@stufftr/plugins** ✅ (Registry + Types)

**Location:** `packages/plugins/`  
**Status:** Complete

**Purpose:** Plugin interface and discovery registry

**Features:**

- ✅ Plugin interface with hooks (extraTags, resolveFromTags)
- ✅ Plugin registry singleton
- ✅ Plugin discovery by ID
- ✅ Auto-registration on import

#### 4. **@stufftr/web** ✅ (Web Components)

**Location:** `packages/web/`  
**Status:** Complete - Production ready

**Purpose:** Lit-based Web Components that work in any HTML/JS context

**Components:**

- `<str-post>` (`StrPost`) - Composes, edits and shows posts (`mode`: `compose`, `edit`, `view`)
- `<str-post-feed>` - Event stream with refresh() method

**Features:**

- ✅ Automatic plugin loading on tag names
- ✅ Manifest-driven form generation
- ✅ Showing and hiding fields (`visible`)
- ✅ Readonly field rendering with view plugin
- ✅ Dark mode support
- ✅ Shadow DOM styling
- ✅ resolveFromTags hook support

#### 5. **@stufftr/react** ✅ (React Bindings)

**Location:** `packages/react/`  
**Status:** Complete

**Purpose:** React hooks and wrapper components

**Hooks:**

- `useNostrAuth()` - Login/logout with NIP-07
- `useNostrPublish()` - Publish a post of a manifest as `<str-post>` does (`publishPost`)
- `useNostrEvents()` - Fetch events with filtering

**Components:**

- `<StrPost>` - Composes, edits and shows posts (the element's properties as props)
- `<NostrPostFeed>` - Display event stream

**Features:**

- ✅ Props pass-through (the elements' properties as props)
- ✅ Events with proper event listener handling
- ✅ Feed refresh via useImperativeHandle()

### Plugins (6)

Each plugin package includes: core logic + web component input + web component view

#### 1. **plugin-stars** ✅

**Creates:** Rating selection (1-N stars)

**Core:** Converts number to "3/5" format  
**Input:** <str-stars-input> interactive stars  
**View:** <str-stars-view> static star display  
**Tags:** Single ["rating", "3/5"] per field

#### 2. **plugin-geo** ✅

**Creates:** Geohash location selection with map

**Core:** Geohash encode/decode (pure JS)  
**Input:** <str-geo-input> `@stufftr/map`'s map + geohash input  
**View:** <str-geo-view> location display + links  
**Tags:** ["g", "u09tvw"] + NIP-52 prefixes (["g", "u09tv"], etc.)

**Special:** Auto-generates geohash prefix tags for relay filtering

#### 3. **plugin-venue** ✅

**Creates:** Business/POI selection with OSM search

**Core:** Nominatim search + NIP-73 identity tag support  
**Input:** <str-venue-input> wraps geo, adds search overlay  
**View:** <str-venue-view> wraps geo view, adds venue UI  
**Tags:** ["g", geohash] + ["i", "osm:node:123"] (our `osm:` namespace) + ["location", address]

**Special Pattern:** Composition - venue wraps geo, doesn't duplicate map logic

#### 4. **plugin-media** ✅

**Creates:** Photo/video upload with array support

**Core:** Array field support, isImageUrl/isVideoUrl helpers  
**Input:** <str-media-input> drag-drop, multi-file, URL paste, NIP-98 signed upload; on phones "Take photo" / "Record video" open the camera  
**View:** <str-media-view> responsive gallery (one photo large; photos open in <str-lightbox> with previous/next, full screen; videos + controls)  
**Tags:** Multiple ["r", "https://..."] per field

**Special:** Blossom upload to the user's servers (kind 24242 auth, kind 10063 list), then NIP-98 auth for nostr.build; `imeta` tags (NIP-92)

#### 5. **plugin-markdown** ✅

**Creates:** Markdown editor with live preview

**Core:** Markdown validation (plain string passthrough)  
**Input:** <str-markdown-input>: toolbar, visual editor with a switch to Markdown  
**View:** <str-markdown-view> HTML rendering  
**Tags:** Single content field (usually Kind 30023 target: 'content')

#### 6. **plugin-hashtag** ✅

**Creates:** Tag arrays from simple text input

**Core:** Array support, normalizeTag, extractHashtags from content  
**Input:** <str-hashtag-input> chip editor, Enter/comma adds  
**View:** <str-hashtag-view> purple pill display  
**Tags:** Multiple ["t", "tag"] per field

**Special:** Auto-extracted from Kind 1 content in coordinator

### Examples & Tools (4)

#### 1. **examples/basic** ✅

Vanilla HTML with Web Components, no framework

#### 2. **examples/react-demo** ✅

React + Vite example with all plugins

#### 3. **examples/nextjs-demo** ✅

Next.js 13+ App Router with Server/Client components

#### 4. **tools/manifest-creator** ✅

Visual manifest editor app (Next.js) with 9 example manifests

Example pages share their layout and the bar at the top (back, source, theme): `examples/shared/examplePage.css` and `examplePage.js`, on `@stufftr/ui`'s classes and tokens.
`packages/cdn/examples-index.html` lists them; the docs' list is read from it.

## Technical Standards (CRITICAL)

### 1. File Size Limit: 500 Lines Max

- If a file exceeds 500 lines, refactor into smaller modules
- Use explicit subpath exports in package.json

### 2. No Barrel Files (index.ts)

```typescript
// ❌ DON'T: Barrel file that re-exports everything
export * from './types';
export * from './manifest';

// ✅ DO: Explicit subpath exports in package.json
{
  "exports": {
    "./types": "./dist/types.js",
    "./manifest": "./dist/manifest.js"
  }
}
```

### 3. Functional Programming Style

```typescript
// ✅ DO: Pure functions, immutable data
export const validateManifest = (
  manifest: NostrPostManifest,
): Result<void, ValidationError[]> => {
  // ...
};

// ❌ DON'T: Classes and mutable state
class ManifestValidator {
  private errors: ValidationError[] = [];
  validate(manifest: NostrPostManifest) {
    /* ... */
  }
}
```

### 4. Type Safety (Strict Mode)

```json
// tsconfig.json
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true
  }
}
```

### 5. Biome for Linting/Formatting

```bash
# Format all files
pnpm format

# Check for issues
pnpm lint

# Auto-fix
pnpm lint:fix
```

## Development Workflow

### 1. Creating a New Package

```bash
# Create package directory
mkdir -p packages/plugins

# Create package.json
cd packages/plugins
pnpm init

# Install dependencies
pnpm add -D typescript

# Add to root pnpm-workspace.yaml (already configured)
```

### 2. Package.json Template

```json
{
  "name": "@stufftr/plugins",
  "version": "0.1.0",
  "description": "Framework-agnostic UI plugin system for stufftr",
  "type": "module",
  "exports": {
    "./stars": {
      "types": "./dist/plugin-stars.d.ts",
      "import": "./dist/plugin-stars.js"
    },
    "./media": {
      "types": "./dist/plugin-media.d.ts",
      "import": "./dist/plugin-media.js"
    }
  },
  "scripts": {
    "build": "tsc && node ../../scripts/addImportEndings.mjs",
    "dev": "tsc --watch",
    "typecheck": "tsc --noEmit",
    "clean": "rm -rf dist"
  },
  "keywords": ["nostr", "plugins", "ui"],
  "author": "",
  "license": "MIT",
  "devDependencies": {
    "typescript": "^6.0.3"
  }
}
```

### 3. Running Commands

```bash
# Install dependencies
pnpm install

# Build all packages
pnpm build

# Watch mode for development
pnpm dev

# Lint and format
pnpm lint:fix
pnpm format

# Type checking
pnpm typecheck
```

### 4. Continuous Integration and Dependency Updates

- **CI** (`.github/workflows/ci.yml`): every pull request and every push to `main` runs `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm build`, `pnpm typecheck`, `pnpm test` and `pnpm test:e2e`.
  Run the same before pushing.
- **GitHub Pages** (`.github/workflows/cdn.yml`): every push to `main` deploys `pnpm build:pages` (`scripts/build-pages-preview.mjs`: the CDN bundle, the docs at `/docs/`, every example and the manifest creator) to stufftr.org/kit/, with `PAGES_BASE_PATH=/kit` for the Next.js apps.
  PR previews (`pr-preview.yml`) deploy the same build at an nsite's root, built into fewer, larger files (`NSITE_PACKED`), so a new example added to the script shows up in both; the docs are a site of their own beside it (`pr-<number>-docs`, linked through `DOCS_URL`), as the site's event would be too large for relays with them (#853).
- **nsite** (`.github/workflows/nsite.yml`): every push to `main` also publishes that build, packed as in the previews, as a named nsite (`kit`, under the `NSITE_SEC` key), gigs as its own (`gigs`), not packed, and the docs as their own (`docs`): their live examples load the bundle from `kit`, whose index links them, as `kit`'s event can't also list their files (relays take up to 100 KB). `scripts/nsiteUrl.mjs` gives a site's URL before it's deployed.
  It and the previews deploy through the reusable `nsite-deploy.yml`, which other repositories can call (packages/cdn/README.md, "Deploying an nsite from another repository").
- **Dependabot** (`.github/dependabot.yml`): weekly PRs for npm updates of the root and every workspace (minor and patch updates grouped into one PR, a PR per major update), monthly for the workflows' actions; labelled `dependencies`.
  CI checks each.
  Security alerts and security-fix PRs are switched on in the repository settings (Code security).

### 5. Releasing to npm

All packages are released together with one version: they need each other at exact versions, so an app never gets two copies of one.
A breaking change in one plugin therefore raises the version of all; the changelogs say which packages changed.

PRs bring their changesets (AGENTS.md, "Versions"). A release:

1. On a branch, `pnpm version:packages`: takes the changesets, sets the version everywhere and writes each package's `CHANGELOG.md`.
   Run `pnpm ui:release` too if the stylesheets changed.
2. Open a PR and merge it once CI passes.
3. Actions → **Publish to npm** → Run workflow, on `main`.
   It checks the packed packages and publishes those whose version isn't on npm yet, so a run that failed halfway can run again.

**The workflow is switched off** (`if: false`) until these are done, once (#770):

- The first version of each package is published by hand (`npm login`, then `pnpm --filter "./packages/*" publish`): a package must exist before it can have a trusted publisher.
- Each package on npmjs.com gets the trusted publisher: this repository, workflow `publish.yml`, environment `npm`. No npm token is stored.
- The repository gets the environment `npm`, with the people who may approve a release.

## Manifest Examples

Manifests are envelopes around a json-render spec ([MANIFEST.md](./MANIFEST.md#the-envelope)); these show the spec's elements, with `field` a helper for a field element:

```typescript
const field = (type: string, props: Record<string, unknown>) => ({ type, props, children: [] });

// Each envelope: { $schema: "stufftr:manifest@0.1.0", id, version, metadata,
//   body: [{ format: "json-render@0.24", spec: { root: "post", elements } }] }
```

### Example 1: Restaurant Review

```typescript
const elements = {
  post: {
    type: "StrPost",
    props: { publishFormats: [{ id: "default", label: "Default", kinds: [1, 30078], default: true }] },
    children: ["reviewText", "rating", "venueName", "location"],
  },
  reviewText: field("StrMarkdown", {
    label: "Review",
    type: "string",
    mapTo: [{ kind: 1, target: "content" }],
    required: true,
  }),
  rating: field("StrStars", {
    label: "Rating",
    type: "number",
    schema: { minimum: 1, maximum: 5 },
    mapTo: [{ kind: 1, target: "tag", tagName: "rating" }],
    required: true,
  }),
  venueName: field("StrText", {
    label: "Venue",
    type: "string",
    mapTo: [{ kind: 30078, target: "content", path: "venue.name" }],
    required: true,
  }),
  location: field("StrGeo", {
    label: "Location",
    type: "geo",
    mapTo: [{ kind: 30078, target: "content", path: "venue.location" }],
  }),
};
```

### Example 2: Article with Media

```typescript
const elements = {
  post: {
    type: "StrPost",
    props: { publishFormats: [{ id: "default", label: "Default", kinds: [30023, 1], default: true }] },
    children: ["title", "content", "coverImage", "socialText"],
  },
  title: field("StrText", {
    label: "Title",
    type: "string",
    mapTo: [{ kind: 30023, target: "tag", tagName: "title" }],
    required: true,
  }),
  content: field("StrMarkdown", {
    label: "Text",
    type: "string",
    mapTo: [{ kind: 30023, target: "content" }],
    required: true,
  }),
  coverImage: field("StrMedia", {
    label: "Cover image",
    type: "string[]",
    schema: { maxItems: 1 },
    mapTo: [{ kind: 30023, target: "tag", tagName: "image" }],
  }),
  socialText: field("StrText", {
    label: "Note",
    type: "string",
    mapTo: [{ kind: 1, target: "content" }],
  }),
};
```

## Testing Strategy

### Unit Tests (Per Package)

- Test all validation functions
- Test manifest parsing
- Test event coordination logic
- Use Vitest or Bun test

### Integration Tests

- Test manifest → events → reconstruction flow
- Test plugin loading and rendering
- Test cross-package interactions

### E2E Tests

- Test Web Components in real browser
- Test React components in sample app

## Implementation Status

### Phase 1: Core Engine ✅ COMPLETE

- [x] Type definitions (Envelope, NostrPostManifest, PostField, NostrTarget)
- [x] Manifest validation with comprehensive error messages
- [x] EventCoordinator with multi-event splitting
- [x] Default values at field level (the value schema's `default`)
- [x] Showing and hiding fields (`visible`), readonly fields (`readonlyFields`)
- [x] Plugin hook support (extraTags, resolveFromTags)
- [x] Geohash prefix tag expansion (NIP-52)
- [x] Hashtag auto-extraction from content
- [x] Documentation and examples

### Phase 2: Plugin System ✅ COMPLETE

- [x] Plugin interface with hooks
- [x] Plugin registry singleton
- [x] 6 production plugins (stars, geo, venue, media, markdown, hashtag)
- [x] Plugin composition (venue wraps geo)
- [x] Plugin validation and loading

### Phase 3: Web Components ✅ COMPLETE

- [x] Lit component infrastructure
- [x] Composer component with field defaults, excludeFields, readonlyFields, prefill
- [x] View component with NIP-78 auto-fetch
- [x] Feed component with refresh()
- [x] Plugin auto-loading
- [x] Shadow DOM styling and dark mode
- [x] resolveFromTags hook support

### Phase 4: React Bindings ✅ COMPLETE

- [x] useNostrAuth() hook
- [x] useNostrPublish() hook with manifest coordination
- [x] useNostrEvents() hook for fetching
- [x] StrPost React wrapper
- [x] NostrPostFeed React wrapper

### Phase 5: Examples & Tools ✅ COMPLETE

- [x] Basic HTML example (Vanilla Web Components)
- [x] React + Vite example
- [x] Next.js 13+ App Router example
- [x] Manifest Creator visual editor (9 example manifests)

### Phase 3: Web Components ✅ (COMPLETED)

- [x] Set up Lit-based Web Components infrastructure
- [x] Create composer component
- [x] Create view component
- [x] Create feed component
- [x] Integrate plugins with auto-loading
- [x] Styling system with dark mode support

### Phase 4: React Bindings ✅ (COMPLETED)

- [x] Create hooks (useNostrAuth, useNostrEvents, useNostrPublish)
- [x] Create React wrapper components
- [x] Example Next.js app
- [x] Example React (Vite) app

Open work is tracked in [GitHub Issues](https://github.com/stufftr-org/kit/issues).

## Key Design Decisions

Each decision, with its reason, is an ADR in [`adr/`](adr/README.md) (ADR-0001 to ADR-0006 below; later ones there).

1. **No Barrel Files:** Use explicit subpath exports for better tree-shaking
2. **Functional Core:** All logic is pure functions, no classes
3. **Framework Agnostic:** Core and plugins have zero framework dependencies
4. **Type-First:** TypeScript strict mode, exhaustive type checking
5. **Monorepo:** pnpm workspaces for package management
6. **Small Files:** Max 500 lines per file

## Resources

- [NIP-01: Basic Protocol](https://github.com/nostr-protocol/nips/blob/master/01.md)
- [NIP-78: App-specific Data](https://github.com/nostr-protocol/nips/blob/master/78.md)
- [Biome Documentation](https://biomejs.dev/)
- [pnpm Workspaces](https://pnpm.io/workspaces)

## Next Steps

See the open [GitHub Issues](https://github.com/stufftr-org/kit/issues).

---

**Last Updated:** 2025-02-27  
**All Core Packages Status:** ✅ Implementation Complete  
**Current Priority:** Testing infrastructure and user feedback  
**Next Package:** None - Focus on stability and testing
