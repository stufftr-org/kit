# ADR-0019: The keys of manifest format 2

- **Status:** Accepted
- **Date:** 2026-12-13
- **Builds on:** ADR-0007 (no compatibility layer), ADR-0008 (JSON Schema), ADR-0018 (namespace)
- **Issues:** #651, #557, #219, #476, #652

## Context
Format 2 is what gets published on Nostr and read by apps we don't control. After that, renaming or
moving a key means another format. The open questions of #651 were answered on the issue
(comments 7673202000 and 7673796179). This ADR records those answers.

## Decision
- **Version:** a top-level `"format": 2`. A published manifest without it isn't read. The value
  schemas' shared definitions have the id `https://stufftr.org/format/2/defs`.
- **Fields:** `input.value.schema` holds the value's contract (JSON Schema). Every other `input` key
  is a static option of the field's plugin, checked against the plugin's `input` contract. `type`
  stays as a short form of the schema; a given schema with `type`/`$ref`/`enum`/`const`/`anyOf`/
  `oneOf`/`allOf` replaces it, any other refines it. Limits live in the schema only (a stars
  field's `maximum`, a media field's `maxItems`), and plugins read them from there.
  `metadata` holds human text only: `label`, `description`, `placeholder`, `share`.
- **Field keys:** enum options go in `input.options`, and the schema's `enum` comes from their values.
  The values are the stable ids translations refer to. The default value is the schema's `default`.
  `visibility` and `mapBehavior` stay field keys. `mapTo` is always a list.
- **View:** `view: { layout, order, sections }`. Each section has a required `id`.
- **Aggregations:** go in `view.sections[].aggregate`, either `{ op, field | fields, normalize?,
  groupBy?, as }` or `{ formula, as }`. `as` is unique across the whole manifest; a top-level list
  may come later. They replace `stats`.
- **Rules:** a top-level `rules: [{ id, check, metadata: { message } }]` plus `constants`. Fields have
  their own `rules` too, which the loader collects into the one list, marked with `field`. A check is
  JSON Logic, limited to our own evaluator's subset (`var`, comparisons, arithmetic, `min`, `max`,
  `and`, `or`, `if`, `!`, `!!`). Formulas are aggregation entries.
- **Merging (`extends`):** lists of entries with ids (`fields`, `rules`, sections, derived links,
  `lists`) merge by `id` only, never by label.
- **Packages' keys:** a package owns its top-level keys and registers their schema
  (`registerManifestPart`): `wikiConfig` belongs to `@stufftr/wiki`, `lists` and `listType` to
  `@stufftr/list`.
- **`alt` (NIP-31):** an optional template on a publish format or at the top level, in the
  `titleTemplate` syntax.
- **Removed:** the deprecated `autoExtractFrom`, `urlAutoExtractFrom` and `enrichFrom` keys, and
  `googleApiKey` (ADR-0014).

## Consequences
- Loading gives issues with a severity (`fatal`, `event`, `presentation`, `warning`). A view is
  lenient; a composer won't publish with an issue that changes the events.
- The repo's manifests were converted within #651, since readers read format 2 only. Published ones
  are republished under `stufftr:<id>` (#652, ADR-0018). The lookup takes the newest event that
  loads, so a format 1 event left for old sites doesn't hide the format 2 one.
- The generated default `alt` is still open (#476).
- The manifest reference (`docs/reference/manifest.md`) documents the keys and the changes from format 1.
