# @stufftr/render

Renders stufftr's manifests and dashboards with stufftr's components.
A manifest's body is a [json-render](https://github.com/vercel-labs/json-render) spec (#691): a flat map of elements by id, each with a component `type`, `props`, `children`, named `slots`, `visible`, `repeat` and `on`, plus the spec's `state`.
State, prop expressions, visibility, repeat, actions and validation are json-render's own (`@json-render/core`, pinned to 0.24.0), run by [`@stufftr/json-render-lit`](../json-render-lit/README.md), the renderer without anything of stufftr's (#732); this package adds what json-render doesn't have: the catalog from registered contracts, stufftr's state scopes and `/host`, loading and checking a manifest, publishing a post.

```bash
npm install @stufftr/render
```

json-render is a dependency of this package and `json-render-lit` only, Zod of this one: `core`, `manifest`, plugins and domains don't get them.

## State

- **Scopes.** Every `StrPost` and every `StrDashboard` (a component with `scope`) has its own state, so two posts on one page (a feed's items, two forms side by side) don't share values.
  When the spec's root is a `StrPost`, the spec's state is the post's.
- **Fields are bound by id.** Inside a post, a field (a component with `field`) is bound to `/post/<id>`, where `<id>` is its element id, with no `value` binding.
  A post starts with each of its fields at `null` (while composing, at its schema's `default` when it has one), so "is set" is `{ "$state": "/post/x", "neq": null }` (a bare `$state` would hide a `0`).
  A field's own children are its own: a group draws its rows and its Add and Remove itself.
  Outside a post (a dashboard's filter), a field is bound like any component, with `$bindState`.
- **The host's context is read-only at `/host`:**
  - `mode` (`compose`, `edit`, `view`);
  - `user` (`pubkey`) and `signedIn`;
  - `screen` (`width`, `height`);
  - `event` (the viewed post's `address` and `id`);
  - `space` (the group space the page runs in, `id` and `name`: where `persist`'s `community` values go);
  - `lockFilters`: the host app's lock of lists' removable filters (#700), `true` or names; a component with a `lockFilters` input gets it as `hostLockFilters`, which wins over the manifest's.

  Only the app sets it.
  A spec's `setState`, `pushState`, `removeState` and `$bindState` can't write there, and a spec's own `state.host` is ignored.
- **Kept between visits (`persist`, #713).** The state at each pointer of the manifest's `persist` ([manifest reference](https://stufftr.org/kit/docs/reference/manifest)) is read back when the page starts and written half a second (`PERSIST_DELAY_MS`) after it last changed, and when the page goes: `keepState(runtime, { persist, page, keeping, label?, delayMs?, onUnsaved? })` returns that stop.
  `keeping` is the app's `{ read(target, key), write(target, key, value, label), agree?, watch? }` (`PersistKeeping`; `@stufftr/web` keeps it with `@stufftr/local`'s keepers, through the user's choices); `agree(values, all)`, when given, comes before writing changed values, with every value of the page (`KeptEntry`: target, key, label), so the user is asked once per page; a value the user changed before the kept one came isn't replaced, and what was read back isn't written again.
  Each value is written as it stands when its write runs (after the user's answer), one write at a time per value, so the newest is written last; when the page goes, `write` gets `{ quiet: true }` and nothing is asked (a value the user hasn't placed yet stays on this device).
  A write that resolves to `{ success: false, error }` or rejects wasn't kept: `onUnsaved(entry, error)` is told once, until a write of that value works again (`onUnsaved(entry)`), since the value is gone when the page closes (#705).
  Community values follow their place (ADR-0025): when `/host/space` changes, each value whose place changed is read again from the new group (a group that keeps none shows the page's own value), nothing is written for it, and a change still waiting goes to the group it was made in; values kept elsewhere stay. `watch(target, key, onChange)`, when given, tells of another member's change: it is read and shown, unless the reader's own change is still waiting, asked about (`agree`) or being written (then it is read once that settles), and isn't written back; the stop ends every watch.
  Each value is kept under `<page>#<pointer>` (`persistKey`): the page is the manifest's address (`30078:<pubkey>:<d>`) when it has one, else its id.
  `mergePersist(manifest, app)`: the app's entries over the manifest's (the app overrides, as with `hideParts`), `null` taking one out; the app may name its own targets, but not `nostr`, and no pointer into `/host` or a post's fields.
  A page's state never goes to `nostr` (the settings all the user's apps share, Q30 on #713): `keepState` skips such an entry too.
  `keptPageKey(src, id)`: the key a page's values and the reader's choices are kept under: its address (`src`), an id the app registered or set inline as it is, a bare id found on relays with its author (`<pubkey>:<id>`, since anyone may publish one with that id; review on #705), else none.
  `community` is kept in the group space the host names (`/host/space`): `pageKeepTarget(target, host)` makes it `community:<id>` (`COMMUNITY_PERSIST_TARGET`), read when the page starts and at each write.
  A target nothing keeps in is `keeping`'s to resolve (`@stufftr/ui`'s `availableKeepTarget`: `community` without a space, or one not open here, falls back to the private space or this device).

## Main entry: `@stufftr/render`

No UI framework; usable by any renderer.

- `renderSchema`: the spec and catalog shapes (`defineSchema`).
  It is json-render's React schema with one change: **`children` may be left out** on an element without children (json-render's own `UIElement` type and `validateSpec` already treat it as optional; its React schema requires `[]`).
  A spec that writes `"children": []` everywhere still validates.
- `RENDER_FORMAT` (`json-render`) and `RENDER_VERSIONS` (`['0.24']`): the body format and the versions this renderer reads, most preferred first. json-render changes things in minor versions, so a body is read only in a listed version.
- `BUILT_IN_ACTIONS`: `setState`, `pushState`, `removeState`, `validateForm`, which every spec may use without a catalog entry.
- `createRuntime(spec, { state, host, handlers, functions, checks, confirm, guard, now })`: the renderer's state and actions, for one scope: json-render-lit's, with `/host` read-only, the app's actions only from `GESTURES`, and a spec's regular expressions checked first (`safePattern`).
  - `state` is merged over the spec's own `state`.
  - `host` is the host's context, at `/host` (`HostState`, `HOST_PATH`).
  - `handlers` are the catalog's actions by name (`publish` and registered actions).
  - `functions` are for `$computed` props.
  - `checks` are check functions beside json-render's, such as `rule`.
  - `confirm` asks the user before an action with `confirm` runs (`Confirmation`: `title`, `message`, labels, `variant`, and `detail`, text shown as it is below the message).
  - `guard(action, own)` is asked before a handler's action runs, after the spec's `confirm`: `own` is true when the app's own control started it (`execute`'s `own`, true for a call without `trigger`), so the app can ask the user itself when a control the spec drew did. It resolves to whether the action runs (review on #705).
  - `now` is the clock for the loop guard.

  It returns `{ store, state(), set(path, value), isReadOnly(path), setHost(host), context(scope?), execute(binding, scope?, trigger?, own?), registerField(path, config), validate(path), validateAll(), results(), subscribe(listener) }`.
  - `set` is how the spec and components write.
    It returns `false` when it refuses a write: a path under `/host` (`isHostPath`, with or without the leading slash, as json-render reads paths), or the change after more than `MAX_PROPAGATION` (100) changes in a row without a 50 ms pause.
    That breaks loops of components answering each other's values, as #684's dashboards did.
  - `setHost` is the app's.
  - `execute` resolves the binding's params (in a repeat's scope too), runs the built-in actions itself, and the rest through their handler, with json-render's `onSuccess`/`onError` chains, at most 64 steps per press.
    **Actions other than the built-in ones run only from a gesture**: `trigger` is the element's event, and only `submit` and `press` (`GESTURES`) may run `publish` or a registered action.
    From another event (`change`, …) it rejects with an error named `ACTION_REFUSED`.
    A call without `trigger` is the app's own.
- `resolveElement(spec, id, ctx, scope?, { field })`: one element now.
  It gives `undefined` when the element is hidden or missing; otherwise its resolved `props`, its two-way `bindings` (prop → state path), and the elements placed in its `children` and named `slots`.
  With `field`, its `value` is bound to `/post/<id>` (`fieldPath(id)`).
  A `repeat` is expanded into one scope per item, and a `visible` condition over `$item` filters the items.
- `postFieldIds(spec, id, lookup)`: the fields of the post `id` (not inside another post or a field); `postState(ids, spec?, compose?)`: a post scope's starting state, every field at its `startValue(spec, id, compose)` (its schema's `default` while composing, else `null`).
- `MAX_SPEC_TEXT` (200 000 characters), `MAX_SPEC_ELEMENTS` (300) and `MAX_SPEC_DEPTH` (30): the limits for specs from anyone, carried over from #684's dashboards.
  The renderer doesn't draw an element deeper than `MAX_SPEC_DEPTH`, or one placed inside itself.
- `RenderComponent`, `ComponentLookup`: what the renderer needs of an element type:
  - the tag that draws it per mode (`compose`, `edit`, `view`; none: nothing is drawn in that mode) and its `load`;
  - the props it takes, and those set as `attributes` rather than properties;
  - `field` (it holds a post value) and `scope` (`post` or `dashboard`);
  - its slots, and the DOM event of each of its events and outputs.

  Helpers:
  - `elementProperties(component, props, ctx)` gives the element's properties: only the props the component names reach the element, and a spec's `relays` only as public `wss://` relays (`publicRelayUrls` of core, #705: a page from relays isn't trusted, so drawing it never connects to this device or its network; an app sets other relays on the element itself), With `ctx.written`, the props as the spec wrote them: `relays` computed from state, or another prop (outputs aside) that reads the reader's own state, give the element the reader's relays (`getDefaultRelays`) instead (review on #705). `ctx.scope` is the repeat the element is in, `ctx.kept` the pointers the page keeps.
  - `privateState`: `PRIVATE_STATE` (`/post`, `/host/user`, `/host/space`), `privatePaths(state, kept?)` (with `/host/event` when the host marks it `private`, a post in a private space, and the pointers given as `kept`: `<str-render>` gives those shared with a group), `readPaths(value, base?)` (the state paths an expression reads, without running it: `$state`, `$bindState`, `$template`'s parts, `$item` and `$bindItem` under the repeat's base, inside `$cond` and `$computed`'s args; `''` for a source it can't tell) and `readsPrivate(value, privates, scope?)`. They also follow the page and the device (`ctx.manifestRelays`, #705): none when the page turned them off (`on: false`, and `manifestRelays: false` reaches the posts and pages inside it); when the device asks about them (`ctx.manifestRelays.onDevice`, which the browser's renderer passes: `namedRelaysOnDevice` of `@stufftr/local/browser`; render's main entry doesn't read the device itself), the reader's own (`getDefaultRelays`) plus those answered Connect or listed by the site, the unanswered ones given to `ctx.manifestRelays.asked`, except those of an element that wouldn't use them, as it reads the reader's own state.
  - `outputValue(component, output, event)` reads an output's value from its event (by default `detail[<output>]`).
  - `typeName(id)` turns a registry id into a type: `Str` and the id without `str-` in PascalCase (`str-date-picker` → `StrDatePicker`, the field `stars` → `StrStars`).

## The catalog

The components and actions a spec may use, built from the contracts packages register as JSON Schema (`registerComponent`, `registerField`, `registerAction` of `@stufftr/plugins`); no Zod schema is written per component.
Each prop of an entry has a JSON Schema `title` for editors' labels, unless its contract gives one: `propTitle(key)` writes the key as English ("Hide empty"; a few keys, like `src` → "Address", have their own).
The catalog's entries have no Zod: drawing reads them as they are (Q24 on #698).
Only checking a spec compiles them with Zod's `z.fromJSONSchema` into json-render's catalog, so a page that only draws loads no Zod of ours (json-render's own still loads with it, #715).
Zod runs `jitless`, so the catalog builds and validates under a CSP without `unsafe-eval`.

- `buildCatalog({ components, fields, actions })` gives `{ entries, stubs, actions }`:
  - `entries`: a `CatalogEntry` per type: its registry `id`, `kind` (`field` or `view`), strict `props`, `slots`, `events` and `scope`.
    A field's props are those every field takes (`FIELD_PROPS` of `@stufftr/manifest/fieldProps`: `type`, `schema`, `required`, `mapTo`, `mapBehavior`, `attachTo`, `checks`, `label`, `placeholder`, `description`, `value`) and its plugin's own input; its event is `change`.
    A component's props are its `input`.
  - `stubs`: registered types whose contract comes when they load; `loadSpecTypes(spec, built)` loads those a spec uses, before it is checked.
  - `actions`: `publish` and the registered actions that aren't a field's, with their params' contract.
- `jsonRenderCatalog(built)` (`@stufftr/render/catalogCheck`, loads Zod): json-render's catalog of `built` (`defineCatalog` over `renderSchema`), compiled once per built catalog, with `validate(spec)` and `prompt()` (the components described for AI).
- `registeredCatalog()`: the catalog of what's registered now (`registeredContracts()`), built again after a registration.
- `manifestJsonSchema(built)` (`@stufftr/render/manifestSchema`): the whole manifest format as one JSON Schema (draft 2020-12): the envelope, and the elements of its body with each component's props, slots and events, expressions, conditions and actions. A manifest with `extends` may name only what it changes. The CDN build writes it for all of the kit as [`manifest.schema.json`](../cdn/README.md#the-manifest-format-as-one-json-schema).
- `newElementProps(type)`: the props a new element starts with in an editor: a field plugin's element its value type and an empty `mapTo`, others none.
- `specIssues(spec, built)` (`@stufftr/render/validate`, loads Zod): every problem of a spec, as `SpecIssue { severity, code, path, message, detail? }`.
  - `catalog`: json-render's catalog check (an unknown type, an undeclared prop, a wrong value, an unknown action).
  - `structure`: json-render's `validateSpec` (a missing child, `visible` in the wrong place, …; the code in `detail`).
  - `bound`: a prop bound to state that isn't marked `x-bindable` (contract props never are).
  - `event`: an event the component doesn't have (json-render accepts any on a component without events).
  - `params`: an action's params that don't fit its contract (json-render doesn't check them); params with an expression are checked when they run.

  The severity is `event` for a field's contract prop (the post's events would change) and `presentation` otherwise.
- Beside the catalog, `specIssues` checks `visible` (json-render's strict shape; JSON Pointers that parse; inside a post only `/post/…` and `/host/…`: `visible`, `visible-path`) and each check's `type` (json-render's functions, `rule`, and the app's own: `check-type`), with `conditionIssues` and `CHECK_TYPES` of `specChecks`.
- `registryLookup`: the renderer's components from the catalog: a field's element is its plugin's `inputTagName` (`viewTagName` in view mode) with `.value`, `.field` (a `PostField` built from its props, `postFieldOf`) and `.error`; a component's is its `tagName`.
  `/web` sets it as `<str-render>`'s default.

## Loading a manifest

`loadForRender(raw, { resolve?, catalog?, plugin?, action? })` loads a manifest to draw, in the order #690 settled:

1. the envelope is read and its `extends` merged, with `resolve` finding the parents (`resolveEnvelope` of `@stufftr/manifest/envelopeLoader`);
2. the `fields` entries are spread into their elements, and the body in this renderer's format is picked (`RENDER_FORMATS`: `json-render` in `RENDER_VERSIONS`);
3. the stubs of the types its spec uses are loaded, so their contracts are in the catalog;
4. props written for an older version of a component are migrated to the current one (ADR-0024): the envelope's `components` says which version each type was written for (absent: `"0.1"`), the catalog's entries their current `version`, and `migrateEnvelope` runs the registered migrations (`registerPropsMigration` of `@stufftr/plugins/propsMigrations`) step by step; when something moved, the envelope is loaded again with them (the loader's `migrate` option), so the post and its checks read the migrated props.
   A step missing or failing leaves the element as written (`component-migration` warning); a version newer than the app's draws as written (`component-newer` warning).

It gives the loader's result (`post`, `fields`, `output`, `issues`) and the `spec` to render, with the setup warnings (`hidden-required`: a `StrPost` hiding a required field with no value).

`@stufftr/render/componentVersions`: `migrateEnvelope(envelope, versionOf)` (the above, pure), `catalogVersions(catalog)` (a type's current version from a catalog), and `recordComponentVersions(envelope, versionOf)`, which a writer calls before publishing: `components` set to the current versions above `"0.1"` of the types its json-render bodies use (a type without a contract keeps its recorded version; the key left out when there's nothing to record, and the same envelope when nothing changes).

`@stufftr/render/publishManifest`: the one path for publishing a manifest, a post type or a page, as its kind-30078 event (#560); `manifestPublisher` publishes the manifest form's post with it, and the spec field an inline post type.
`manifestToPublish(manifest, versionOf?)` records the registered components' versions (as above).
`manifestEvent(manifest, pubkey, versionOf?)` gives its unsigned event (`envelopeToEvent`: `d`, labels, `alt`), as written.
`publishManifest(manifest, { relays?, versionOf? })` signs and publishes it with the page's signer, giving a `Result` of `{ event, address, relays }`; it fails with the relays' errors when none took it.
`manifestPublishTarget(id, pubkey, relays?)` says what publishing a manifest with this id does for that user (Q40.6 on #560), by `@stufftr/local`'s quorum rule (`queryRelays`, every relay up to its time limit): `{ status: 'replaces', event }` with their newest event under its d tag, `{ status: 'new' }` when enough relays answered without one, `{ status: 'unknown' }` when too few answered to tell (`PublishTarget`). `samePublished(event, manifest, versionOf?)` tells an event that already holds exactly this manifest as Publish would write it (#701). `manifestExtension(manifest, author)` is someone else's manifest as the reader's own extension of it: its id, `extends` their address (#701).

`@stufftr/render/pageMenu`: a page's entries in an app's menu (#718), read from its manifest without drawing it: `pageMenu(manifest, { withEntries?, resolve? })` gives `{ name?, entries, sections }`, each section `{ id, label, icon?, entries, children }`; `entries` are the components in it with entries of their own (`withEntries`, registry ids).
Sections shown on a condition or once per item are left out: the open page tells its real ones (`str-sections`).
`specMenu(spec, withEntries)` is the same for a spec.

`@stufftr/render/manifestSearch`: `manifestMenuSearch({ label?, relays?, limit? })` finds published pages and post types by name for `registerMenuSearch`; it reads the newest `limit` (200) from the relays and matches them here, as most relays can't search text.

`@stufftr/render/manifestListing`: how a list shows published manifests (Q40.5 on #560): `MANIFEST_LISTING` is a post type for their kind-30078 events drawing each compactly, its name, description and version from the manifest's JSON; `registerManifestListing()` registers it under `MANIFEST_LISTING_ID`, so a feed shows them with `manifestRef` set to it and `tagFilters: MANIFEST_LIST_FILTER` (the `manifest` and `dashboard` type labels).
`manifestPublisher(form, { relays?, versionOf? })` is a `StrPost` `publisher` for the manifest form: it publishes the post's values as the manifest (`manifestOf`), refusing at the field a key whose JSON doesn't parse; its `unsigned(request)` gives the manifest's event unsigned (`manifestEvent`), for the post's "Event to publish" (Q40 on #560).
What they and `outdatedComponents` read of a manifest (unknown JSON, read defensively): `renderedElements(manifest)` (`[body index, id, element]` of its json-render bodies), `usedTypes(manifest)` (their types, sorted), `recordedVersions(manifest)` (its `components`), `migrateProps(type, props, from, to)` and `migrateType(manifest, type, from, to)` (every element of a type migrated, `components` recording `to`, before `body`).
`CatalogEntry.version` is the component's or field's `version` (default `"0.1"`).

`@stufftr/render/outdatedComponents` (also in the main entry), what an editor says about a manifest written for older components before republishing stamps the current versions (ADR-0024, Q32 on #698); pure functions over the manifest as written (unknown JSON):

- `outdatedComponents(manifest, versionOf)`: the types its json-render bodies use whose recorded version (absent: `"0.1"`) is older than the app's, `{ type, recorded, current }[]` by type (warned about when a manifest is opened).
- `unchangedOutdated(opened, current, versionOf)`: of those still recorded older in `current`, the ones outdated in `opened` whose elements' props are the same in both (`sameValue`: objects in any key order): warned about again, and confirmed, before publishing.
- `canMigrateComponent(outdated)`: whether registered migrations lead from `recorded` to `current`, step by step (the "Migrate" button is shown only then).
- `migrateComponent(manifest, outdated)`: the manifest with every element of that type migrated and `components` recording the current version (before `body`); a failed `Result` when a step is missing or fails. Applied on the author's request, never automatically.

Drawing doesn't check the spec against the catalog (Q24 on #698): specs are checked fully where they are written and published.
`checkManifest(raw, options)` (`@stufftr/render/checkManifest`; the manifest creator, the spec field, an app or bot before publishing one) loads it the same way, then checks the spec (`specIssues`, with `checks`: the app's own check functions) and adds its issues with pointers into the envelope; Zod loads with the check.
Without `resolve`, the parents its `extends` names are found as for drawing: the app's registered ones (`kind1-standard-post` among them), else published ones from relays.

What drawing relies on still runs without Zod:
- the envelope loader's limits (`MAX_SPEC_TEXT`, `MAX_SPEC_ELEMENTS`, `MAX_SPEC_DEPTH`; the renderer also stops at `MAX_SPEC_DEPTH` and at an element placed inside itself) and its `pattern` checks (too long, or open to catastrophic backtracking: `unsafePatterns` of `@stufftr/manifest/schemaPatterns`, wherever a pattern is read);
- the runtime's read-only `/host`, its propagation breaker (`MAX_PROPAGATION`), and actions only on submit or a press, after consent;
- a field's `pattern` check (json-render's, a regular expression from the spec run on what the user types) runs only when `patternProblem` allows it, else it never passes (`str-pattern`, `@stufftr/render/safePattern`);
- an unknown type is shown as "can't be shown here", and an element whose props its component can't take is left out with an issue while the others are drawn (`messages.elementFailed` of `<str-render>`); components also take values resolved from state unchecked, so they defend themselves against wrong types.

## Posts (`StrPost`)

A `StrPost` (registry id `str-post`, its contract in `@stufftr/render/renderComponents`, registered when the catalog is first read; `@stufftr/web/components` adds its element) is a post's scope: its field children hold the post's values at `/post/<id>`.
Headless code (publishing, AI filling, drafts) reads the post as the loader gives it, `loaded.post` (a `NostrPostManifest`): the one field list and the rules, each post-wide (#694).
The post's `rules` name the envelope's rules, or are rules written whole.

- Reading and publishing its values (`postValues`, `valuesFromEvents`, `publishPost`, `standardsWarnings`) is `@stufftr/posts`'s (see [its README](../posts/README.md#publishing)), so publishing needs neither json-render nor Zod.
- `ruleCheck(post)`: the `rule` check (`{ "type": "rule", "args": { "name": "<rule id>" } }`); it holds when the post's rule holds for its values, also while the field is empty (the field only shows the rule).
- `loadManifestAt(address, relays?)`: a manifest (a post type, a page) by its address (`30078:<pubkey>:stufftr:<id>` or `naddr1…`), an `naddr`'s relay hints read too, found by `@stufftr/manifest/lookup`'s address rule (`fetchManifestAt`; `registerManifestAt` makes one known without relays, an app's own, a demo's) and loaded with `loadForRender` once per address and relays, its parents too (a bare id in `extends` the author's first); a failure (not found, relays down) isn't kept, the next call tries again (#705).
- `loadEventPostType(event, relays?)`: the post type an event is drawn with, by the event rule (`fetchManifestForEvent`): `{ loaded, ref, missing? }`; when the one it names isn't found (or doesn't fit it), its kind's (`kindPostType`), with `missing` naming it, so the post is drawn, never only an error (#691). `loadPostPage` uses it (its `missingType`) unless given a `postType`. A shown post's values (`postView`) leave out the tag values its text already shows (`withoutShownTags` of `@stufftr/posts`), so a card draws a photo written in the text once.
  `<address>#<element id>` is a post type placed inline in that dashboard (#701): `postTypePart(dashboard, id)` (`@stufftr/render/postTypePart`) takes the `StrPost` element's subtree, with the fields it takes, as a post type; `inlineParts(dashboard)` gives all of them by element id (`<str-render>`'s `postTypes`).

## Pages and numbers

A page of components (#696) is a manifest whose body's root isn't a `StrPost` ([Manifest reference](https://stufftr.org/kit/docs/reference/manifest#dashboards)).
`@stufftr/render/renderComponents` registers, besides `str-post`, `str-dashboard` (`StrDashboard`: another page by its address, `src`) and `str-aggregate` (`StrAggregate`).

`StrAggregate`'s numbers, without a UI:

- `fetchAggregate(aggregations, source, post?)`: queries relays for all posts of its source (`postType`, `manifests`, `links`, `authors`, `kinds`, `tags`), at most `maxEvents` (`maxEventsOf`, default `DEFAULT_MAX_EVENTS`, 500), and computes the numbers: `{ result, count, capped }`.
  Reads go through `fetchEvents`, so an app's local cache (`readThrough` of `@stufftr/local`) serves what it has and keeps what is loaded.
  Without `authors` it counts anyone's posts; the community's authors or the reader's web of trust as the default comes with #571.
- `aggregateFilter(source, authors)`, `aggregateRows(events, source, post)` (values read with the post type's `mapTo`, the newest version of each post; a value its field doesn't accept, out of its range or not one of its options, doesn't count), `aggregateOutcome(aggregations, rows, post, capped)` are its parts.

"Add" beside a list on an entity page is the action `composeLinked` (`params: { manifest, links: [{ from, to?, checked? }] }`, #698): a post of another type linking the viewed post (`/host/event`, `from: "page"`) and the pages a field of it links ([Manifest reference](https://stufftr.org/kit/docs/reference/manifest#lists-on-an-entity-page)).
Without a UI: `composeLinkedRequest(params, host, values)` (the `ComposeLinkedRequest`: `manifest`, `link`, the viewed post's address, else its id, and `pages`, each `LinkedPage` with its `link`, `from`, `to` and `checked`, from the viewed post's `values`; a reason as a string when it can't run), `composeLinkedPrefill(post, pages, ticked?)` (each ticked page in its field, a list for a field taking several) and `composeLinkedTags(pages, ticked)` (the composer's `extraTags`: an `a` tag for each ticked page without a field).

## Editing a manifest (#697)

Pure functions over a body's spec, for composers; each returns `{ success, data }` with the new spec, or `{ success: false, error: { code, id } }` (`bad-id`, `duplicate-id`, `unknown-element`, `unknown-parent`, `cycle`, `root`):

- `addElement(spec, id, type, place, props?)`, where `place` is `{ parent, slot?, index? }` (no `slot`: `children`); `freeId(spec, type)` gives `stars`, `stars-2`, …; ids match `ELEMENT_ID_PATTERN`, since they are field ids too.
- `removeElement(spec, id)`: with what's under it, unless something else places that too; never the root.
- `moveElement(spec, id, place)`: to another place, or another index of the same one; never into itself.
- `setProp(spec, id, name, value)` and `setElementKey(spec, id, 'visible' | 'repeat' | 'on', value)`; `undefined` removes it.
- `placeOf`, `placedIn`, `subtree`: where an element is, what it places (`placedIds` and `subtree` of `@stufftr/manifest/envelopeFields`, the one walk of a spec's elements).

With `extends` (`specInherit`; `ownChanges` and `inheritWarnings` are `@stufftr/manifest/envelopeMerge`'s, next to the merge they invert, and exported here too):

- `ownChanges(parents, edited, extendsRef)` writes a child as only its changes over its merged parents, so that `mergeEnvelope` gives back what was edited: `null` for what it removes, `"..."` for the parent's ids in `children` and slots, `body` entries by `format`, `fields` and `rules` by `id`.
- `elementOrigins(parentSpec, spec)`: each element inherited, changed or added.
- `inheritWarnings(parents, child)`: an id list without `"..."` that leaves out some of the parent's ids (`drops-inherited`), and `"..."` in an array where it means nothing (`dots-ignored`).
- `loadParents(raw, resolve)`: the merged parents of a manifest's `extends`.

Contracts and issues (`specContracts`):

- A composer writes a field's contract inline; `addBody(envelope, entry)` adds a second body and moves every contract to `fields` under its element's id (`contractsToFields`), as #690 settled.
- `issuesByElement(envelope, issues, body)`: the loader's issues by the element they are about (a `fields` entry's at its element), and the rest.

An element's props as a post type (`propsForm`), so a composer edits them with the field plugins posts use rather than a form engine of its own:

- `propsForm(properties, props, labels?)` makes each prop of a catalog contract a field of a generated `StrPost` (root `PROPS_FORM_ROOT`), labelled with `labels[prop]` (an editor's messages), else the contract's `title`, else the key, with the key as its `hint` (code text after the label): a string a `StrText`, a number a `StrNumber`, an enum a `StrSelect` with `{ value, label }` options (from `enum`, or `oneOf` of `{ const, title }` to name each value; a list of them for an array of an enum), a list of text a `StrTextarea` (one item per line, e.g. `relays`), a boolean a `StrCheckbox` (one with `default: true` is written `false` when unticked, `onByDefault`, since leaving it out turns it back on), an object with properties a `StrGroup`, an array of such objects a repeating `StrGroup` (a field's `mapTo`, a select's `options`).
  With `{ jsonFields: true }` (a fourth argument) a prop with no field of its own is a text field holding JSON, like a group's column, instead of being left to the composer's JSON control (`json`).
- `@stufftr/render/manifestForm`: the manifest that describes manifests (#560): `manifestForm(envelope?, labels?, relays?)` is `propsForm` of the envelope's keys (`ENVELOPE_JSON_SCHEMA` without `$schema` and `body`, titled; JSON fields on), plus the body as a `StrSpec` field (`@stufftr/plugin-spec`, id `MANIFEST_BODY`; `relays` are where it publishes a post type placed inline), with the envelope's values to start from; `manifestOf(form, values)` gives the envelope back (or the keys whose JSON doesn't parse).
  `manifestFormEnvelope(form)` is the form as a post type `StrPost` draws (its `.manifest`: the spec as the body, id `manifest-form`); `manifestFormJson(form)` its `JsonCodec` (`toJson`, `fromJson`) for `StrPost`'s `jsonCodec`, so its JSON is the manifest itself; `fieldValues(form, props)` of `propsForm` is a form's state for given props.
  It returns the `spec`, the `post` to draw it with (the loader's field list), the starting `values` (`/post/<id>`), the `nodes` (generated element ids `p1`, `p2`, … back to prop names) and `json`, the props left to a JSON control: a value bound to state, a schema without a plain type, a value its field can't hold.
  Inside a group, a column without a field is a `StrText` holding JSON.
- `formProps(form, post)` reads the props back from the post's state, each by name (`undefined`: removed), or the columns whose JSON doesn't parse.

`controlKind(schema, value)`, `controlText`, `parseControl` (`propControls`): the JSON control of a prop the form leaves out (and of every prop of a type without a contract), and what was typed read back.

## Elements

The Lit elements that draw a spec (`<str-render>`, `<str-post>`, `<str-field-frame>`, `<str-dashboard>`, `<str-compose-linked>`, `<str-aggregate>`) are `@stufftr/web`'s: see [its README](../web/README.md#rendering-a-spec-stufftrwebrender) (#698, Q15); the spec editor `<str-spec-editor>` is `@stufftr/plugin-spec`'s.
`web` builds on this package's main entry; this package depends on no UI framework.
