# ADR-0024: Changing components that published manifests use

- **Status:** Accepted (Jan, 2026-12-22, on #691)
- **Date:** 2026-12-19
- **Issues:** #698 (Q24; the envelope's `components`, 2026-12-20; Q32), #691 (Jan's changes of 2026-12-22), #715
- **Builds on:** [ADR-0023](0023-manifest-format-json-render.md) (the catalog from our contracts), ADR-0010 (components by registry id)

## Context

Published manifests are signed events, kept for years, while the components they name change with the kit.
json-render has no answer for this: its specs and catalogs carry no version, specs are generated for the current catalog, and its strict validation rejects an old spec as soon as a prop is renamed or narrowed.
Checking every spec against the catalog when it is drawn (#693) would turn each such change into pages that stop showing, and it costs Zod on every page with posts (Q17, Q24 on #698).

## Decision

1. **Compatible changes are free:** a new optional prop, a new part, a wider type.
2. **A breaking change raises the component's version; the component keeps its name** (no `StrStars2`).
   Contracts carry a version (`version` in a component's or field's registration), a string like the format's and the kit's: absent means `"0.1"`, the first breaking change of a component is `"0.2"`, and so on (`"0.10"` after `"0.9"`: compared as numbers, which is why it is a string and not a number, where `0.10` would be `0.1`).
   Only breaking changes count.
   A component registers a pure function that turns props of one version into a later one's (`registerPropsMigration('StrStars', { from: '0.1', to: '0.2', migrate })`, `@stufftr/plugins/propsMigrations`: keyed by element type and the version migrated from), applied in memory when a manifest loads, never republished.
   Where props can't be migrated, the kit keeps the old version's implementation registered beside the new one and picks by the recorded version (text only: nothing is built for it until the first such change).
   **Until 1.0 a migration is optional:** a breaking change must raise the version, so old manifests are recognised and the editor warns (6 below), but it may ship without a migration or the old implementation.
   From 1.0 on, one of the two is required.
3. **The manifest records the versions it was written for** (addition of 2026-12-20 on #698): guessing a version from the props is fragile, and json-render's spec has no place for it, so it goes in the envelope, `"components": { "StrStars": "0.2" }` (type → contract version).
   A type absent, or the whole key, is `"0.1"`; only types above it are written, so today's manifests, the 24 converted ones and the events recorded from them stay byte-identical.
   The key is checked by the envelope's schema: element type names (registered or not) to versions (two whole numbers as a string, `"0.2"`).
   The manifest creator writes it when publishing, for the types the body uses (`recordComponentVersions`): the spec was checked against the current contracts, so it records their versions; a type the app has no contract for keeps what was recorded.
   Loading (`loadForRender`) compares it with the registered contracts' versions, once their stubs have loaded: an older one runs the migrations from the recorded version up to the current one before drawing and checking (`migrateEnvelope`; the manifest loader takes them through its `migrate` option, so the post and its checks read the migrated props); a step missing or failing leaves the element's props as written, with a `component-migration` warning.
   A version newer than the app's component (an older app) is drawn tolerantly as written (4 below), with a `component-newer` warning.
   `extends` merges `components` per type, the child winning.
4. **Drawing is tolerant** (Q24 on #698, built in #705): drawing doesn't check a spec against the catalog; unknown props are ignored, missing ones take their defaults, and an element whose props its component can't take is left out with an issue while the rest is drawn.
   The safety checks still run when drawing, without Zod: the envelope loader's size, element and depth limits and its `pattern` checks, the read-only `/host`, the propagation breaker, actions only on submit or a press after consent, and unknown types shown as "can't be shown here".
5. **Checking happens where a manifest is written:** the manifest creator (post types and pages alike) and `checkManifest` check a spec fully against the catalog.
   Opening an old manifest in the creator shows what is outdated and offers the migration, so its author can publish a new version; deprecated props are marked in their contract and warn there.
6. **Republishing stamps the current versions, after a warning** (Q32 on #698): republishing is the author's deliberate act, and they are responsible for testing it, so publishing records the current versions (3 above).
   When a manifest is opened in the manifest creator and it records an older version than the app's for a type it uses (absent counts as `"0.1"`), the editor warns, per type: "`StrStars` has changed since this manifest was written (version 0.1 → 0.2): check and test it before publishing." (`outdatedComponents` of `@stufftr/render`).
   The same warning comes again before publishing while it is still true: the type is still recorded older, and the props of its elements are the same as when the manifest was opened (`unchangedOutdated`); the author then confirms, so the new stamp is a conscious choice.
   Beside the warning, where a migration chain is registered from the recorded version to the current one (`canMigrateComponent`), a button applies it to the text (`migrateComponent`: that type's props rewritten and its version recorded); it is never applied automatically.
   The strict check (`checkManifest`) already shows props that no longer fit the current contract.
7. **Compatibility tests:** the 24 manifests converted in #698 and the events recorded from them (`tools/manifest-creator/tests/unit/manifestEvents.test.ts`) stay as tests.
   A later change to a component must still draw and publish them the same, or ship a migration that does; until 1.0 a breaking change may ship without a migration, as long as it raises the component's version (2 above).

## Consequences

- Tolerant drawing, the compatibility tests, versioned contracts, the envelope's `components`, the migration lookup and the editors' warning, confirmation and "Migrate" button exist (#705); the registry stays empty until the first breaking change (a test runs a dummy component through a 0.1 → 0.2 → 0.3 chain).
- `components` is in the envelope's schema: an older reader refuses envelopes that have it, which only happens once a component is above `"0.1"`.
- In a child envelope, `components` applies per type to the merged spec: a parent's elements of a type the child records at another version are read at the child's version.
- Components must defend themselves against wrong prop types, as they already must for values resolved from state.
- A page that only draws loads no Zod of ours: the catalog's entries are plain JSON Schema, compiled with Zod only when a spec is checked (`catalogCheck`, `validate`).
  json-render's own Zod still loads with its runtime until it creates its schemas lazily (#715).
- Renaming a component's prop or narrowing its type is a breaking change even when every manifest in the repo is updated, since published ones aren't; until 1.0 it may ship without a migration, as long as it raises the component's version.
