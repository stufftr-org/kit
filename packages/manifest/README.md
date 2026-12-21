# @stufftr/manifest

Everything about stufftr's manifests: the format, `extends` merging, mapping fields to events, validation, storing manifests on Nostr (NIP-78) and finding a post's manifest.
Framework-free: no Lit, React or DOM, so any app (or a server) builds its own UI on it.
It builds on [`@stufftr/core`](../core/README.md) and uses `@stufftr/signer` to fetch from relays.
The format itself is described in [MANIFEST.md](../../MANIFEST.md).

Every module is its own subpath (there is no root entry):

| Module | What |
|---|---|
| `types` | `NostrPostManifest`, `PostField`, `FieldInput`, `NostrTarget`, `EventBundle`, … (and the view types of `viewTypes`: `ManifestView`, `Aggregation`) |
| `manifest` | `validateManifest`, parsing, field labels |
| `manifestMappings` | Which fields go to which kinds and targets |
| `coordinator` | `coordinateEvents`: a manifest and form data → unsigned events |
| `enrichment` | `prepareFormData`: the field plugins' enrichments before coordinating |
| `envelope` | A manifest as published since #691: `Envelope` (`$schema`, `id`, `version`, `metadata`, `extends`, `fields`, `rules`, `persist`, `components`: the contract version each component type was written for, absent 1, ADR-0024; `body`), `COMPONENT_TYPE_PATTERN`, `BodyEntry` (`{ format, spec }`), `ENVELOPE_JSON_SCHEMA`, `PARTIAL_ENVELOPE_JSON_SCHEMA` (a child's), `isEnvelope`; `pickBody(body, formats)` (the app's most preferred format, its renderer's preferred version first), `bodyFormat`; the limits `MAX_SPEC_TEXT`, `MAX_SPEC_ELEMENTS`, `MAX_SPEC_DEPTH` |
| `envelopeMerge` | `extends` for envelopes: `mergeEnvelope(parent, child)`, `mergeEnvelopes(parents, child)`: objects per key, `null` removes, `body` by `format`, `fields` and `rules` by `id`, `"..."` keeps the parent's ids in `children` and slots, conditions (`check`, `visible`) replace whole; a removed element still named is a `removed-in-use` issue. Its inverse on the same rules: `ownChanges(parent, edited, extendsRef)` (a child as only its changes over its parents) and `inheritWarnings(parent, child)` (`drops-inherited`, `dots-ignored`). `ruleVars` |
| `envelopeFields` | The one field list: `spreadFields(envelope)` (the `fields` entries into their elements' props; `contract-twice`, `contract-inline`, `field-unused`), `fieldList(spec, postId?)` (a post's field elements as `PostField`s, a group's rows in `input.fields`), `postField`, `pluginId` (`StrStars` → `stars`), `isFieldElement`, `postRules`, `checkRuleNames`, `POST_TYPE`; walking a spec: `placedIds(element)` (its children, then its slots'), `subtree(spec, id, enter?)` (an element and everything under it, depth first, each once) |
| `envelopeLoader` | `loadEnvelope(raw, { formats, parents, plugin, action, migrate })` (`migrate`: rewrites the spread bodies before they're checked, the renderer's component migrations), `loadEnvelopeJson`, `resolveEnvelope(raw, resolve)` (parents found and merged, cycles stopped), `builtInPost(envelope, parents?)` (the post of an envelope written in code; throws when it doesn't load): the merged envelope, the picked `body`, and for a post type (root `StrPost`) its `post` and `fields` as headless code reads them, checked as every post is (schemas, patterns, plugins, rules, kinds, actions), and `output`; issues point into the envelope (`/body/0/spec/elements/rating/props/schema`). `parentRefs` |
| `envelopePersist` | An envelope's `persist` (#713): `PERSIST_TARGETS` (`local`, `space:private`, `space:community`), `FALLBACK_PERSIST_TARGETS` (`space:community`: kept in the group space the page runs in, where it may fall back when there is none, with a `persist-fallback` warning), `REFUSED_PERSIST_TARGETS` (`nostr`: a page's state never goes to the settings all apps share, `persist-nostr`), `persistProblem`, `persistIssues`, `validPersist`, `isStatePointer`; see MANIFEST.md's "Keeping state" |
| `envelopeNostr` | Envelopes on Nostr: `envelopeToEvent(envelope, pubkey)` (kind 30078, `d` `stufftr:<id>`, the type label `manifest` for a post type, `dashboard` for a page), `eventToEnvelope(event)`, `isPostType(envelope)` |
| `listFilters` | A list's relay filters (#696): `listTagFilters({ postType, manifests, links, tags })` (`#l` labels, `#a`/`#e` links, tags), `matchesList(event, source)` (the same on the client), `listManifests`, `postTypeId(address)`; links (`/host/event/links`): `linkTag(link)` (`a` for an address, `e` for an id, `i` otherwise), `listLinkFilters(source)` (one filter per kind of link, so posts linking any of them are found); `listElementFilters(source)`: both as a list element takes them (`tagFilters`, `linkFilters`; none when the source names nothing); `strings(value)`: a value's non-empty strings (one, or a list's) |
| `standardPost` | The standard kind 1 post as an envelope (`STANDARD_KIND1_POST_ENVELOPE`) and its post (`STANDARD_KIND1_POST_MANIFEST`) |
| `kindPostTypes` | The post type of an event whose author named none, by its kind (#698): `kindPostType(kind)` (the registered one, kind 1 the standard post, else `genericPostEnvelope(kind)`: its text and `t` topics), `registerKindPostType(envelope, kinds?)` (default the kinds it publishes, `envelopeKinds`), `genericPostId` |
| `listScope` | The reader's changes to a list's scope (#700): `SCOPE_FILTERS` (`authors`, `area` `#g`, `topic` `#t`, `calendar`; never the structural ones), `activeFilters(scope)`, `withOverride(scope, override)`, `removeFilter`, `addFilter`, `isChanged`, `lockedFilters(manifestLock, hostLock)` (the host app's wins) |
| `loader` | `loadManifest`: a post (as `loadEnvelope` builds it from a manifest's body) checked and expanded, with its issues (the structure checks of `validateManifest` included); `loadEnvelope` runs it. `composable`, `composeIssues`, `loadIssues`; `pluginIssues` (in `loaderFields`); `registerManifestPart` for a package's keys (a late one clears the caches, `onManifestPartsChange`); `MANIFEST_SCHEMA` (in `manifestSchema`) |
| `valueSchema` | A field's value schema from its short form (`valueSchema`, `shortFormSchema`), `schemaNumber`, `numberLimits` and `fitNumber` (a number field's `minimum`, `maximum` and `step`, and a number clamped to them), `fieldDefault`, `validateFieldValue`; list types (`string[]`): `isListType`, `baseType`, `isListField`, `allowsSeveral`, `canAddItem`, `listValue` |
| `schemaValidation` | `validateValue(value, schema)` (JSON Schema, `@cfworker/json-schema`; a schema with a `$ref` cycle or an unsafe `pattern` fails every value instead of throwing or freezing), `schemaIsUsable`, `registerSchemaDocument` |
| `schemaMessages` | Schema issues in words, apart for translations: `schemaIssueText(issue, messages?)`, `DEFAULT_SCHEMA_MESSAGES` (English, by keyword, `{limit}` the keyword's value), `SchemaMessages` |
| `schemaRefs` | `refsAreSafe(schema, lookup)`: no `$ref` cycle that doesn't go into the value |
| `schemaPatterns` | `unsafePatterns(schema)`, `patternProblem(pattern)`, `patternsAreSafe`: `pattern`s that are too long, don't compile with `u`, or repeat a group that repeats inside (`(a+)+`); the loader reports them (`schema-pattern`) and `validateValue` never runs them |
| `nostrStandards` | What the NIPs define for the kinds manifests publish (#698): `KIND_STANDARDS` (each kind's NIP, content format and tags), `GENERIC_TAGS`, `NIP73_ID_TYPES`, `isStandardTag`, `isStandardIdType`; `registerNostrExtension` marks an intended extension (tags, identifier types, content formats) so it doesn't warn; `registerFieldTextFormat` / `fieldTextFormat` say what a field plugin writes |
| `hiddenRequired` | `hiddenRequiredFields(fields, hideFields lists, values)`: the required fields a page, preset or `StrPost` hides with neither a value nor a schema `default` (Q22 on #698); the one rule for render's loader warning, posts' preset form and `StrPost`'s refusal to publish |
| `standardsCheck` | The warnings: `standardsIssues(fields, paths?)` for a manifest's mappings (the loader's `standard-content`, `standard-tag`, `standard-tag-value`, `standard-id`) and `eventStandardsIssues(event)` for an event about to be published |
| `refValues` | Referenced entities as pickers store them: `refAddress`, `refAddresses` (pages by address), `namedRef` (an entity without a page: its name and web links), `isWebLink` (an `http(s)` link without spaces, commas or parentheses) |
| `manifestRefs` | References to other manifests (`extends`, `wikiEntity`, `entityManifest`, `composeLinked`'s `params.manifest`): `manifestRefs`, `isBareRef`, `bareRefIssues`, `composeLinkedRefIssues` (the loader's `bare-ref` warning) |
| `ruleWarnings` | `ruleObjectIssues`: rules comparing an object or list field as a whole (`rule-object` warning) |
| `objectPath` | Dotted content paths without `__proto__`, `constructor`, `prototype`: `valueAtPath`, `setValueAtPath`, `isSafePath`; `UNSAFE_PATH_PATTERN`, `SAFE_PATH_PATTERN` (the same as a pattern, for validators without `not`) |
| `fieldProps` | The props every field element takes in a json-render spec (#693): `FIELD_PROPS`, the contract ones `CONTRACT_PROPS` (`type`, `schema`, `required`, `mapTo`, `mapBehavior`, `attachTo`; never bound to state), `NOSTR_TARGET_SCHEMA`, `CHECK_SCHEMA`; `BINDABLE` (`x-bindable`), `isBindable` |
| `formatDefs` | `FORMAT_DEFS` (`https://stufftr.org/format/2/defs`: geo, ref, date, profile, …), `formatDef(name)` |
| `rules` | The JSON Logic subset: `evaluateRule`, `checkRule`, `truthy`, `RULE_OPERATORS` |
| `manifestRules` | A manifest's `rules` over form data: `manifestRules`, `ruleErrors` (`validateFormData` runs them) |
| `aggregate` | Aggregations as data: `aggregate(aggregations, rows, { range, constants })`, `schemaRange`, `manifestRanges` |
| `actionTypes` | Declared actions' types; places: `PLACES` (the kit's own), `KnownPlace`, `CustomPlace` (`<prefix>:<name>`), `ActionPlace`, `CUSTOM_PLACE_PATTERN`, `isActionPlace` |
| `alt` | The `alt` tag (NIP-31): `altTemplate`, `eventAlt`, `withAlt` (the coordinator adds it) |
| `altDefault` | The generated `alt` when a manifest sets no template: `generatedAlt` (in the post's field order) |
| `altValue` | A field's value as readable text (`altValue`): what the generated `alt` and `text`-mode templates write |
| `template` | Templates (#698): `Template` (`{ pattern, mode }`, `mode` `text` or `raw`), `TEMPLATE_SCHEMA`, `isTemplate`; a pattern's `{fieldId}` placeholders, dotted for a stored key (`{style.code}`, `storedKey`): `interpolateTemplate`, `templateText`, `templateFieldIds` |
| `templateFill` | `fillTemplate(template, values, fields)`: a template filled by its mode |
| `enumOptions` | Enum options: values, labels, matching |
| `formJson` | A manifest's form data as JSON Schema, and back |
| `postRoles` | References with a role in posts |
| `groupFields`, `groupTable`, `groupCell`, `groupTags` | [Groups](../../MANIFEST.md#groups): a group's fields and rows (`isRepeating`: a list of rows), its table in plain text (written and read), one cell, its tags |
| `visibility` | [Conditional fields](../../MANIFEST.md#showing-and-hiding): `visibleManifest(manifest, data)` answers the rules, `publishedFormData` leaves out what they hide |
| `eventUpdates` | `update:<field>:<value>` comments applied to an event |
| `nip78` | Manifests as NIP-78 events: d-tags, `a` tags, labels; the type label `["L", "stufftr.type"], ["l", "manifest", "stufftr.type"]` (`typeLabelTags`, `MANIFEST_TYPE_FILTER` to list manifests on relays); manifests are published with `envelopeToEvent` (`envelopeNostr`) |
| `postTypeRef` | How a post names its post type (#701): `postTypeRefTags(ref)` (the `a` tag, and for `<dashboard address>#<element id>` the label `["l", "<element id>", "stufftr.part"]`, `PART_LABEL_NAMESPACE`), `splitPostTypeRef`, `withPartOf` and `partLabelOf` to read it back |
| `lookup` | `fetchManifestByATag`, `fetchManifestsByATags`, `fetchManifestForEvent`, the manifest cache. A post type is read from its envelope (the newest event that is one), its `extends` resolved (`resolveEnvelope`), and given as its headless post (`StoredManifest.manifest`, with the loader's `issues`); an envelope without a `StrPost` gives none. Relays are asked for `stufftr:<id>` only; an old `nostr-post:<id>` link is read as that. A bare parent id is looked up by the extending envelope's author first |
| `registered` | Manifests an app registers by id and references to them: `registerManifest(envelope or post)`, `getManifest(ref)` (an id, an address resolved before, or an inline envelope or post, as its post), `resolveManifestRef(ref, relays?)` (also fetches by `30078:` address and looks up missing parents); a registered envelope's `extends` parents come from the registered ones first, then relays |
| `envelopeRegistry` | The registered envelopes by id (`registerEnvelope`, `registeredEnvelope`, `onEnvelopesChange`), also read by `lookup`, so a published manifest's bare-id parent is the app's own first; the standard kind 1 post (`kind1-standard-post`) is registered from the start |

```ts
import { coordinateEvents } from '@stufftr/manifest/coordinator';
import { fetchManifestForEvent } from '@stufftr/manifest/lookup';
```
