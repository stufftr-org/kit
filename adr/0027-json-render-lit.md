# ADR-0027: The generic json-render renderer is its own package

- **Status:** Accepted (Jan, 2026-12-25)
- **Date:** 2026-12-25
- **Issues:** #732, #692
- **Changes:** in [ADR-0023](0023-manifest-format-json-render.md), "json-render and Zod go into no other package" than `@stufftr/render`

## Context

json-render has renderers for React, Vue, Svelte and Solid, and none for Lit or web components.
Ours could be offered to them, but it was spread over `@stufftr/render` and `@stufftr/web`, together with posts, publishing, relays and kept values.

## Decision

1. **`@stufftr/json-render-lit`** has what isn't ours: a spec's state and actions and what an element is now (main entry, no UI framework), and the drawing with custom elements (`/web`), with a small `<json-render>` element.
   It depends on `lit` and `@json-render/core` only.
2. **One path:** `<str-render>`, and with it `<str-post>` and `<str-dashboard>`, draw through it.
   What is ours comes in through options: states of posts and dashboards, fields bound by id, the read-only `/host`, actions only from a press or a submit, properties, checks, relays.
3. **json-render** is a dependency of `json-render-lit` and `render`; Zod of ours stays in `render`.
   Both are pinned to the same exact version.

## Consequences

- Others can use the renderer without Nostr, whatever json-render answers.
- If json-render takes it, the package moves there and we depend on theirs.
- Its options are public API: one we need and nobody else does still has to be explained there.
- Its name, `<json-render>` and its place in this repo are decided (#732); after the first npm release, renaming breaks apps.
