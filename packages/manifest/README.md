# @stufftr/manifest

Everything about stufftr's manifests: the format, `extends` merging, mapping fields to events,
validation, storing manifests on Nostr (NIP-78) and finding a post's manifest. Framework-free: no
Lit, React or DOM, so any app (or a server) builds its own UI on it. It builds on
[`@stufftr/core`](../core/README.md) and uses `@stufftr/signer` to fetch from relays. The format
itself is described in [MANIFEST.md](../../MANIFEST.md).

Every module is its own subpath (there is no root entry):

| Module | What |
|---|---|
| `types` | `NostrPostManifest`, `PostField`, `FieldInput`, `NostrTarget`, `EventBundle`, `MANIFEST_FORMAT`, … (and the view types of `viewTypes`: `ManifestView`, `PostSection`, `Aggregation`) |
| `manifest` | `validateManifest`, parsing, field labels; `resolveManifest` |
| `manifestInheritance` | `extends`: merging a manifest over its parents |
| `manifestMappings` | Which fields go to which kinds and targets |
| `coordinator` | `coordinateEvents`: a manifest and form data → unsigned events |
| `enrichment` | `prepareFormData`: the field plugins' enrichments before coordinating |
| `loader` | `loadManifest`, `loadManifestJson`: a published manifest (format 2) checked and expanded, with its issues (the structure checks of `validateManifest` included). A manifest with `extends` is checked as a part (`partialManifestSchema`) and expanded once merged: `resolveLoaded(child, parent)`. `composable`, `composeIssues`, `loadIssues`; `pluginIssues` (in `loaderFields`); `registerManifestPart` for a package's keys (a late one clears the caches, `onManifestPartsChange`); `MANIFEST_SCHEMA` (in `manifestSchema`) |
| `valueSchema` | A field's value schema from its short form (`valueSchema`, `shortFormSchema`), `schemaNumber`, `fieldDefault`, `validateFieldValue`; list types (`string[]`): `isListType`, `baseType`, `isListField`, `allowsSeveral`, `canAddItem`, `listValue` |
| `schemaValidation` | `validateValue(value, schema)` (JSON Schema, `@cfworker/json-schema`; a schema with a `$ref` cycle or an unsafe `pattern` fails every value instead of throwing or freezing), `schemaIsUsable`, `registerSchemaDocument` |
| `schemaMessages` | Schema issues in words, apart for translations: `schemaIssueText(issue, messages?)`, `DEFAULT_SCHEMA_MESSAGES` (English, by keyword, `{limit}` the keyword's value), `SchemaMessages` |
| `schemaRefs` | `refsAreSafe(schema, lookup)`: no `$ref` cycle that doesn't go into the value |
| `schemaPatterns` | `unsafePatterns(schema)`, `patternProblem(pattern)`, `patternsAreSafe`: `pattern`s that are too long, don't compile with `u`, or repeat a group that repeats inside (`(a+)+`); the loader reports them (`schema-pattern`) and `validateValue` never runs them |
| `manifestRefs` | References to other manifests (`extends`, `wikiEntity`, `entityManifest`, `add.manifest`): `manifestRefs`, `isBareRef`, `bareRefIssues` (the loader's `bare-ref` warning) |
| `ruleWarnings` | `ruleObjectIssues`: rules comparing an object or list field as a whole (`rule-object` warning) |
| `objectPath` | Dotted content paths without `__proto__`, `constructor`, `prototype`: `valueAtPath`, `setValueAtPath`, `isSafePath`; `UNSAFE_PATH_PATTERN`, `SAFE_PATH_PATTERN` (the same as a pattern, for validators without `not`) |
| `fieldProps` | The props every field element takes in a json-render spec (#693): `FIELD_PROPS`, the contract ones `CONTRACT_PROPS` (`type`, `schema`, `required`, `mapTo`, `mapBehavior`, `attachTo`; never bound to state), `NOSTR_TARGET_SCHEMA`, `CHECK_SCHEMA`; `BINDABLE` (`x-bindable`), `isBindable` |
| `formatDefs` | `FORMAT_DEFS` (`https://stufftr.org/format/2/defs`: geo, ref, date, profile, …), `formatDef(name)` |
| `rules` | The JSON Logic subset: `evaluateRule`, `checkRule`, `truthy`, `RULE_OPERATORS` |
| `manifestRules` | A manifest's `rules` over form data: `manifestRules`, `ruleErrors` (`validateFormData` runs them) |
| `aggregate` | Aggregations as data: `aggregate(aggregations, rows, { range, constants })`, `schemaRange`, `manifestRanges` |
| `actionTypes` | Declared actions' types; places: `PLACES` (the kit's own), `KnownPlace`, `CustomPlace` (`<prefix>:<name>`), `ActionPlace`, `CUSTOM_PLACE_PATTERN`, `isActionPlace` |
| `alt` | The `alt` tag (NIP-31): `altTemplate`, `eventAlt`, `withAlt` (the coordinator adds it) |
| `altDefault` | The generated `alt` when a manifest sets no template: `generatedAlt`, `altValue` |
| `template` | The `{fieldId}` template syntax: `interpolateTemplate`, `templateText`, `templateFieldIds` |
| `enumOptions` | Enum options: values, labels, matching |
| `formJson` | A manifest's form data as JSON Schema, and back |
| `postRoles` | References with a role in posts |
| `groupFields`, `groupTable`, `groupCell`, `groupTags` | [Groups](../../MANIFEST.md#groups): a group's fields and rows, its table in plain text (written and read), one cell, its tags |
| `visibility` | [Conditional fields](../../MANIFEST.md#conditional-fields): `visibleManifest(manifest, data)` answers the rules, `publishedFormData` leaves out what they hide |
| `eventUpdates` | `update:<field>:<value>` comments applied to an event |
| `nip78` | Manifests as NIP-78 events: d-tags, `a` tags, labels; the type label `["L", "stufftr.type"], ["l", "manifest", "stufftr.type"]` (`typeLabelTags`, `MANIFEST_TYPE_FILTER` to list manifests on relays); `manifestContent` (what's published: `format: 2`), `manifestAlt` (its `alt` tag) |
| `lookup` | `fetchManifestByATag`, `fetchManifestsByATags`, `fetchManifestForEvent`, the manifest cache. Relays are asked for `stufftr:<id>` only; an old `nostr-post:<id>` link is read as that. A bare parent id is looked up by the extending manifest's author first |

```ts
import { coordinateEvents } from '@stufftr/manifest/coordinator';
import { fetchManifestForEvent } from '@stufftr/manifest/lookup';
```
