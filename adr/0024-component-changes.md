# ADR-0024: Changing components that published manifests use

- **Status:** Proposed
- **Date:** 2026-12-19
- **Issues:** #698 (Q24), #691, #715
- **Builds on:** [ADR-0023](0023-manifest-format-json-render.md) (the catalog from our contracts), ADR-0010 (components by registry id)

## Context

Published manifests are signed events, kept for years, while the components they name change with the kit.
json-render has no answer for this: its specs and catalogs carry no version, specs are generated for the current catalog, and its strict validation rejects an old spec as soon as a prop is renamed or narrowed.
Checking every spec against the catalog when it is drawn (#693) would turn each such change into pages that stop showing, and it costs Zod on every page with posts (Q17, Q24 on #698).

## Decision

This is a proposal, not decided: Jan decides whether it is accepted.

1. **Compatible changes are free:** a new optional prop, a new part, a wider type.
2. **A breaking change needs a migration or a new name.**
   Contracts carry a version, and a component registers a function that turns old props into new ones (for example `registerPropsMigration('stars', { from: 1, to: 2, migrate })`), applied in memory when a manifest loads, never republished.
   Where no migration is possible, the component gets a new type (`StrStars2`), and the old one is kept for old manifests.
3. **Drawing is tolerant** (Q24 on #698, built in #705): drawing doesn't check a spec against the catalog; unknown props are ignored, missing ones take their defaults, and an element whose props its component can't take is left out with an issue while the rest is drawn.
   The safety checks still run when drawing, without Zod: the envelope loader's size, element and depth limits and its `pattern` checks, the read-only `/host`, the propagation breaker, actions only on submit or a press after consent, and unknown types shown as "can't be shown here".
4. **Checking happens where a manifest is written:** the manifest creator, the dashboard composer and `checkManifest` check a spec fully against the catalog.
   Opening an old manifest in the creator shows what is outdated and offers the migration, so its author can publish a new version; deprecated props are marked in their contract and warn there.
5. **Compatibility tests:** the 24 manifests converted in #698 and the events recorded from them (`tools/manifest-creator/tests/unit/manifestEvents.test.ts`) stay as tests.
   A later change to a component must still draw and publish them the same, or ship a migration that does.

## Consequences

- Tolerant drawing and the compatibility tests exist already (#705); the migration registry (`registerPropsMigration`, versioned contracts) is built with the first breaking change, not before.
- Components must defend themselves against wrong prop types, as they already must for values resolved from state.
- A page that only draws loads no Zod of ours: the catalog's entries are plain JSON Schema, compiled with Zod only when a spec is checked (`catalogCheck`, `validate`).
  json-render's own Zod still loads with its runtime until it creates its schemas lazily (#715).
- Renaming a component's prop or narrowing its type without a migration is a breaking change even when every manifest in the repo is updated, since published ones aren't.
