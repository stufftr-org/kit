# @stufftr/manifest

Everything about stufftr's manifests: the format, `extends` merging, mapping fields to events, validation, storing manifests on Nostr (NIP-78) and finding a post's manifest.
Framework-free: no Lit, React or DOM, so any app (or a server) builds its own UI on it.
It builds on [`@stufftr/core`](../core/README.md) and uses `@stufftr/signer` to fetch from relays.
The format itself is described in [Manifest reference](https://stufftr.org/kit/docs/reference/manifest).

```bash
npm install @stufftr/manifest
```

A post's events from its values:

<!-- #region coordinate -->
```ts
import { coordinateEvents } from "@stufftr/manifest/coordinator";
import { loadEnvelope } from "@stufftr/manifest/envelopeLoader";

const { post, issues } = loadEnvelope(envelope); // a manifest (an envelope)
if (!post) throw new Error(issues.map((i) => `${i.code} ${i.path}`).join("; "));

const result = coordinateEvents(post, { text: "Great place!", rating: 4 }, { pubkey });
if (result.success) {
  console.log(result.data.events); // unsigned; sign them with any library
}
```

`coordinateEvents` checks the values and maps them (`mapTo`) into the events of the chosen format.
It doesn't sign, run plugins' publish hooks or ask relays.
<!-- #endregion coordinate -->

Every module is its own subpath (there is no root entry):

| Module | What |
|---|---|
| `types` | `NostrPostManifest`, `PostField`, `FieldInput`, `NostrTarget`, `EventBundle`, … (and the view types of `viewTypes`: `ManifestView`, `Aggregation`) |
| `manifest` | `validateManifest`, parsing, field labels (`fieldLabel`, `fieldDescription`); a post's fields: `getRequiredFields(post)`, `findFieldById(post, id)`, `getFieldsByKind(post, kind)` (those mapped to that kind), `getUsedKinds(post)` |
| `manifestMappings` | Which fields go to which kinds and targets: `getFieldsByKind(post, kind, activeKinds?)` (each field once per target of that kind, as the coordinator writes them) |
| `coordinator` | `coordinateEvents`: a manifest and form data → unsigned events |
| `enrichment` | `prepareFormData`: the field plugins' enrichments before coordinating |
| `envelope` | A manifest as published since #691: `Envelope` (`$schema`, `id`, `version`, `metadata`, `extends`, `fields`, `rules`, `persist`, `components`: the contract version each component type was written for, absent `"0.1"`, ADR-0024; `body`), `COMPONENT_TYPE_PATTERN`, `ComponentVersion`, `FIRST_COMPONENT_VERSION`, `COMPONENT_VERSION_PATTERN`, `isComponentVersion`, `compareComponentVersions` (numbers, so `0.10` is after `0.9`), `BodyEntry` (`{ format, spec }`), `ENVELOPE_JSON_SCHEMA`, `PARTIAL_ENVELOPE_JSON_SCHEMA` (a child's), `isEnvelope`; `pickBody(body, formats)` (the app's most preferred format, its renderer's preferred version first), `bodyFormat`; the limits `MAX_SPEC_TEXT`, `MAX_SPEC_ELEMENTS`, `MAX_SPEC_DEPTH`, `MAX_JSON_NESTING` |
| `envelopeMerge` | `extends` for envelopes: `mergeEnvelope(parent, child)`, `mergeEnvelopes(parents, child)`: objects per key, `null` removes, `body` by `format`, `fields` and `rules` by `id`, `"..."` keeps the parent's ids in `children` and slots, conditions (`check`, `visible`) replace whole; a removed element still named is a `removed-in-use` issue. Its inverse on the same rules: `ownChanges(parent, edited, extendsRef)` (a child as only its changes over its parents) and `inheritWarnings(parent, child)` (`drops-inherited`, `dots-ignored`). `ruleVars` |
| `envelopeFields` | The one field list: `spreadFields(envelope)` (the `fields` entries into their elements' props; `contract-twice`, `contract-inline`, `field-unused`), `fieldList(spec, postId?)` (a post's field elements as `PostField`s, a group's rows in `input.fields`), `postField`, `pluginId` (`StrStars` → `stars`), `isFieldElement`, `postRules`, `checkRuleNames`, `POST_TYPE`; walking a spec: `placedIds(element)` (its children, then its slots'), `subtree(spec, id, enter?)` (an element and everything under it, depth first, each once) |
| `envelopeLoader` | `loadEnvelope(raw, { formats, parents, plugin, action, migrate })` (`migrate`: rewrites the spread bodies before they're checked, the renderer's component migrations), `loadEnvelopeJson`, `resolveEnvelope(raw, resolve)` (parents found and merged, cycles stopped; `resolve(ref, author)` gets the author of the manifest naming the parent, so a bare id deep in a chain is looked up at its own author), `builtInPost(envelope, parents?)` (the post of an envelope written in code; throws when it doesn't load): the merged envelope, the picked `body`, and for a post type (root `StrPost`) its `post` and `fields` as headless code reads them, checked as every post is (schemas, patterns, plugins, rules, kinds, actions), and `output`; issues point into the envelope (`/body/0/spec/elements/rating/props/schema`). `parentRefs` |
| `envelopePersist` | An envelope's `persist` (#713): `PERSIST_TARGETS` (`device`, `private`, `community`), `FALLBACK_PERSIST_TARGETS` (`community`: kept in the group space the manifest runs in, where it may fall back when there is none, with a `persist-fallback` warning), `REFUSED_PERSIST_TARGETS` (`nostr`: a page's state never goes to the settings all apps share, `persist-nostr`), `persistProblem`, `persistIssues`, `validPersist`, `isStatePointer`; see [the manifest reference](https://stufftr.org/kit/docs/reference/manifest)'s "Keeping state" |
| `envelopeNostr` | Envelopes on Nostr: `envelopeToEvent(envelope, pubkey)` (kind 30078, `d` `stufftr:<id>`, the type label `manifest` for a post type, `dashboard` for any other), `eventToEnvelope(event)`, `isPostType(envelope)` |
| `listFilters` | A list's [filters](../../MANIFEST.md#filters) (#696, #1028): `resolveFilters(filters, { relays, onChange, readers })` reads the lists they name (`readers`: a component's own keys that name events by address), `relayFilters(filters, within, defaults)` gives what relays are asked, `matchesFilters(event, filters, within)` checks an event, as relays can't check everything; `listElementSource(props)` a list component's props as its element's `filters` and `within`; `addressFilters(addresses)`, `listManifests`, `postTypeId(address)`, `linkTag(link)` (`a` for an address, `e` for an id, `i` otherwise) |
| `standardPost` | The standard kind 1 post as an envelope (`STANDARD_KIND1_POST_ENVELOPE`) and its post (`STANDARD_KIND1_POST_MANIFEST`) |
| `kindPostTypes` | The post type of an event whose author named none, by its kind (#698): `kindPostType(kind)` (the registered one, kind 1 the standard post, else `genericPostEnvelope(kind)`: its text and `t` topics), `registerKindPostType(envelope, kinds?)` (default the kinds it publishes, `envelopeKinds`), `genericPostId` |
| `listScope` | The reader's changes to a list's scope (`{ filters, place }`; #700): `scopeLines(scope)` (each filter's conditions, never the structural ones), `addCondition`, `removeCondition`, `removePlace`, `canNarrow`, `withOverride(scope, override)`, `isChanged`, `lockedFilters(manifestLock, hostLock)` (the host app's wins) |
| `loader` | `loadManifest`: a post (as `loadEnvelope` builds it from a manifest's body) checked and expanded, with its issues (the structure checks of `validateManifest` included); `loadEnvelope` runs it. `composable`, `composeIssues`, `loadIssues`; `pluginIssues` (in `loaderFields`); `registerManifestPart` for a package's keys (a late one clears the caches, `onManifestPartsChange`); `MANIFEST_SCHEMA` (in `manifestSchema`) |
| `valueSchema` | A field's value schema from its short form (`valueSchema`, `shortFormSchema`), `schemaNumber`, `numberLimits` and `fitNumber` (a number field's `minimum`, `maximum` and `step`, and a number clamped to them), `fieldDefault`, `validateFieldValue`; list types (`string[]`): `isListType`, `baseType`, `isListField`, `allowsSeveral`, `canAddItem`, `listValue` |
| `schemaValidation` | `validateValue(value, schema)` (JSON Schema, `@cfworker/json-schema`; a schema with a `$ref` cycle or an unsafe `pattern` fails every value instead of throwing or freezing), `schemaIsUsable`, `registerSchemaDocument` |
| `schemaMessages` | Schema issues in words, apart for translations: `schemaIssueText(issue, messages?)`, `DEFAULT_SCHEMA_MESSAGES` (English, by keyword, `{limit}` the keyword's value), `SchemaMessages` |
| `schemaRefs` | `refsAreSafe(schema, lookup)`: no `$ref` or `$dynamicRef` cycle that doesn't go into the value and none naming nothing; a plain anchor (`$anchor`, `$dynamicAnchor`) is followed to every schema carrying it, a pointer into another document read against that document; `pointerSegment` takes a `%` that isn't percent-encoding as written (#705) |
| `schemaPatterns` | `unsafePatterns(schema)`, `patternProblem(pattern)`, `patternsAreSafe`: `pattern`s that are too long, don't compile with `u`, repeat a group that repeats inside (`(a+)+`) or whose alternatives could match the same input (`(a|a)+`, `(a?b|b)+`: an optional first atom doesn't decide; `(ab|cd)+` may run), or that holds something varying (`(a?a?a)+`: `?` varies too), or have three overlapping variable repeats in a row (`.*.*.*`, `MAX_VARIABLE_RUN`; `\d+\s*\w+` may run); the loader reports them (`schema-pattern`) and `validateValue` never runs them |
| `nostrStandards` | What the NIPs define for the kinds manifests publish (#698): `KIND_STANDARDS` (each kind's NIP, content format and tags), `GENERIC_TAGS`, `NIP73_ID_TYPES`, `isStandardTag`, `isStandardIdType`; `registerNostrExtension` marks an intended extension (tags, identifier types, content formats) so it doesn't warn; `registerFieldTextFormat` / `fieldTextFormat` say what a field plugin writes |
| `hiddenRequired` | `hiddenRequiredFields(fields, hideFields lists, values)`: the required fields a manifest, preset or `StrPost` hides with neither a value nor a schema `default` (Q22 on #698); the one rule for render's loader warning, posts' preset form and `StrPost`'s refusal to publish |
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
| `groupFields`, `groupTable`, `groupCell`, `groupTags` | [Groups](https://stufftr.org/kit/docs/reference/manifest#groups): a group's fields and rows (`isRepeating`: a list of rows), its table in plain text (written and read), one cell, its tags |
| `visibility` | [Conditional fields](https://stufftr.org/kit/docs/reference/manifest#showing-and-hiding): `visibleManifest(manifest, data)` answers the rules, `publishedFormData` leaves out what they hide |
| `fieldRelays` | The relays fields name in their settings (`relays`, or a setting ending in `Relays`), changed to those that may be used: `inputWithRelays(input, allowed)`, `fieldWithRelays(field, change)`, `withFieldRelays(post, change)`, `isRelayList` |
| `naddrHints` | `naddrHints(ref)`: the public `wss://` relays an `naddr1…` (also `naddr1…#<element id>`) names, none for a damaged one; `withoutHints(ref)`: the reference as its plain address, without them; `withHints(ref, relays?)`: the relays to read it from, those hints added that the device reads from (`allowedRelayHints` of signer) |
| `eventUpdates` | `update:<field>:<value>` comments applied to an event, the fields that are text (`applyLine`: how to apply the others; `withUpdates` of `@stufftr/posts` does all); `parseScalar`: a number or checkbox read from its text |
| `itemText` | One place, page or person as text: its name with its links in brackets, `textOfItem({ name, ids })` and `itemOfText(text)` |
| `fieldChange` | Changing one field of an event: `fieldChange(event, before, after)` from the tags and lines the field wrote and writes (`fieldParts` of `coordinator`), `applyFieldChange(event, change)` |
| `nip78` | Manifests as NIP-78 events: d-tags, `a` tags, labels; the type label `["L", "stufftr.type"], ["l", "manifest", "stufftr.type"]` (`typeLabelTags`, `MANIFEST_TYPE_FILTER` to list manifests on relays); manifests are published with `envelopeToEvent` (`envelopeNostr`) |
| `postTypeRef` | How a post names its post type (#701): `postTypeRefTags(ref)` (the `a` tag, and for `<dashboard address>#<element id>` the label `["l", "<element id>", "stufftr.part"]`, `PART_LABEL_NAMESPACE`), `splitPostTypeRef`, `withPartOf` and `partLabelOf` to read it back, `publishedManifest(ref)` (its plain address, also of an `naddr1…`; none for an app's own id) |
| `postTypePart` | A post type placed inline in another manifest (#701): `postTypePart(dashboard, id)` takes the `StrPost` element's subtree, with the fields it takes, as a post type of its own (`not-found`, `not-a-post`); `inlinePostTypes` and `inlineParts` give all of a page's; `partAsManifest` and `withPartPublished` publish one as its own manifest and point the page to it |
| `lookup` | The one manifest finder (#691): the app's manifests (`registerManifestAt(address, manifest)` at an address or a ref of its own, `onRegisteredAtChange`; registering forgets only that address's cached manifest, unless a manifest extends it; `registerEnvelope` by id), else published ones. The address rule, for an address someone wrote (`postType`, `src`, `extends`): `fetchManifestAt(address, relays?)`, the envelope as written, that author's newest at that d tag (`naddr1…`, on its relay hints too: `withHints` of `naddrHints`, and an old `nostr-post:<id>` read as `stufftr:<id>`, `canonicalAddress`; a bare id the app's, else any author's); `parentResolver(childAuthor, relays?)` resolves `extends` with a bare id at the author of the manifest naming it first. `fetchManifestByATag(aTag, relays?, fallbackToD?)` follows the address rule too, and gives for `<address>#<element id>` the post type placed inline there (#802): when the author has none, it takes another author's manifest at that d tag only for a bare id, or when asked (`fallbackToD: true`; bare parent ids fall back unless it is `false`); such a manifest isn't cached under the address asked for, by `fetchManifestByATag` or `resolveManifestRef`. A newer version a slower relay brings later replaces the cached one for the next request. The event rule: `fetchManifestForEvent(event, { relays?, registered? })`, the manifest its `a` tag names, else by its manifest label's id the app's, then another author's, those two only when they fit its tags (`source`; `ref`, where it was found; `envelope`, as written). `fetchManifestByATag`, `fetchManifestsByATags`, the manifest cache (successes only). A post type is read from its envelope (the newest event that is one), its `extends` resolved (`resolveEnvelope`), and given as its headless post (`StoredManifest.manifest`, with the loader's `issues`); an envelope without a `StrPost` gives none. Relays are asked for `stufftr:<id>` only; an old `nostr-post:<id>` link is read as that. A bare parent id is looked up by the extending envelope's author first. `isRegisteredRef(ref)`: whether the app made a manifest known under it; `bareRefAuthor(ref)`: the author a bare id's manifest was found by on relays (review on #705) |
| `registered` | Manifests an app registers by id and references to them: `registerManifest(envelope or post)`, `getManifest(ref)` (an id, an address resolved before, or an inline envelope or post, as its post), `resolveManifestRef(ref, relays?)` (also fetches by `30078:` address or `naddr1…`, with the `naddr`'s relay hints (`naddrHints`) as relays a page names: public `wss://` only, those `allowedRelayHints` of signer keeps; cached by the canonical address, so an `naddr` and its address share one result; and looks up missing parents), `drawnAs(ref)` (how `StrPost` draws it: `{ postType }` for an id or address, `{ manifest }` for an inline envelope, undefined for a flat manifest, which has no body to draw); a registered envelope's `extends` parents come from the registered ones first, then relays |
| `envelopeRegistry` | The registered envelopes by id (`registerEnvelope`, `registeredEnvelope`, `onEnvelopesChange`), also read by `lookup`, so a published manifest's bare-id parent is the app's own first; the standard kind 1 post (`kind1-standard-post`) is registered from the start |

```ts
import { coordinateEvents } from '@stufftr/manifest/coordinator';
import { fetchManifestForEvent } from '@stufftr/manifest/lookup';
```
