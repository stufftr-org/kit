# @stufftr/render

Renders stufftr's manifests and dashboards with stufftr's components.
A manifest's body is a [json-render](https://github.com/vercel-labs/json-render) spec (#691): a flat map of elements by id, each with a component `type`, `props`, `children`, named `slots`, `visible`, `repeat` and `on`, plus the spec's `state`.
State, prop expressions, visibility, repeat, actions and validation are json-render's own (`@json-render/core`, pinned to 0.24.0); this package adds what json-render has no Lit renderer for.

json-render and Zod are dependencies of this package only: `core`, `manifest`, plugins and domains don't get them.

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
  - `lockFilters`: the host app's lock of lists' removable filters (#700), `true` or names; a component with a `lockFilters` input gets it as `hostLockFilters`, which wins over the manifest's.

  Only the app sets it.
  A spec's `setState`, `pushState`, `removeState` and `$bindState` can't write there, and a spec's own `state.host` is ignored.

## Main entry: `@stufftr/render`

No UI framework; usable by any renderer.

- `renderSchema`: the spec and catalog shapes (`defineSchema`).
  It is json-render's React schema with one change: **`children` may be left out** on an element without children (json-render's own `UIElement` type and `validateSpec` already treat it as optional; its React schema requires `[]`).
  A spec that writes `"children": []` everywhere still validates.
- `RENDER_FORMAT` (`json-render`) and `RENDER_VERSIONS` (`['0.24']`): the body format and the versions this renderer reads, most preferred first. json-render changes things in minor versions, so a body is read only in a listed version.
- `BUILT_IN_ACTIONS`: `setState`, `pushState`, `removeState`, `validateForm`, which every spec may use without a catalog entry.
- `createRuntime(spec, { state, host, handlers, functions, checks, confirm, now })`: the renderer's state and actions, for one scope.
  - `state` is merged over the spec's own `state`.
  - `host` is the host's context, at `/host` (`HostState`, `HOST_PATH`).
  - `handlers` are the catalog's actions by name (`publish` and registered actions).
  - `functions` are for `$computed` props.
  - `checks` are check functions beside json-render's, such as `rule`.
  - `confirm` asks the user before an action with `confirm` runs.
  - `now` is the clock for the loop guard.

  It returns `{ store, state(), set(path, value), setHost(host), context(scope?), execute(binding, scope?, trigger?), registerField(path, config), validate(path), validateAll(), results(), subscribe(listener) }`.
  - `set` is how the spec and components write.
    It returns `false` when it refuses a write: a path under `/host` (`isHostPath`), or the change after more than `MAX_PROPAGATION` (100) changes in a row without a 50 ms pause.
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
  - `elementProperties(component, props, ctx)` gives the element's properties: only the props the component names reach the element.
  - `outputValue(component, output, event)` reads an output's value from its event (by default `detail[<output>]`).
  - `typeName(id)` turns a registry id into a type: `Str` and the id without `str-` in PascalCase (`str-date-picker` → `StrDatePicker`, the field `stars` → `StrStars`).

## The catalog

The components and actions a spec may use, built from the contracts packages register as JSON Schema (`registerComponent`, `registerField`, `registerAction` of `@stufftr/plugins`) with Zod's `z.fromJSONSchema`; no Zod schema is written per component.
Zod runs `jitless`, so the catalog builds and validates under a CSP without `unsafe-eval`.

- `buildCatalog({ components, fields, actions })` gives `{ catalog, entries, stubs, actions }`:
  - `catalog`: json-render's (`defineCatalog` over `renderSchema`), with `validate(spec)` and `prompt()` (the components described for AI).
  - `entries`: a `CatalogEntry` per type: its registry `id`, `kind` (`field` or `view`), strict `props`, `slots`, `events` and `scope`.
    A field's props are those every field takes (`FIELD_PROPS` of `@stufftr/manifest/fieldProps`: `type`, `schema`, `required`, `mapTo`, `mapBehavior`, `attachTo`, `checks`, `label`, `placeholder`, `description`, `value`) and its plugin's own input; its event is `change`.
    A component's props are its `input`.
  - `stubs`: registered types whose contract comes when they load; `loadSpecTypes(spec, built)` loads those a spec uses, before it is checked.
  - `actions`: `publish` and the registered actions that aren't a field's, with their params' contract.
- `registeredCatalog()`: the catalog of what's registered now (`registeredContracts()`), built again after a registration.
- `newElementProps(type)`: the props a new element starts with in an editor: a field plugin's element its value type and an empty `mapTo`, others none.
- `specIssues(spec, built)`: every problem of a spec, as `SpecIssue { severity, code, path, message, detail? }`.
  - `catalog`: json-render's catalog check (an unknown type, an undeclared prop, a wrong value, an unknown action).
  - `structure`: json-render's `validateSpec` (a missing child, `visible` in the wrong place, …; the code in `detail`).
  - `bound`: a prop bound to state that isn't marked `x-bindable` (contract props never are).
  - `event`: an event the component doesn't have (json-render accepts any on a component without events).
  - `params`: an action's params that don't fit its contract (json-render doesn't check them); params with an expression are checked when they run.

  The severity is `event` for a field's contract prop (the post's events would change) and `presentation` otherwise.
- Beside the catalog, `specIssues` checks `visible` (json-render's strict shape; JSON Pointers that parse; inside a post only `/post/…` and `/host/…`: `visible`, `visible-path`) and each check's `type` (json-render's functions, `rule`, and the app's own: `check-type`), with `conditionIssues` and `CHECK_TYPES` of `specChecks`.
- `specIssues` also warns (`component-fit`, severity `warning`) at a component whose registry entry has `fits: { kinds }` placed in a `StrPost` whose formats and fields publish none of those kinds (`fitIssues` of `fitChecks`); the composer shows it, and the element is still drawn.
- `registryLookup`: the renderer's components from the catalog: a field's element is its plugin's `inputTagName` (`viewTagName` in view mode) with `.value`, `.field` (a `PostField` built from its props, `postFieldOf`) and `.error`; a component's is its `tagName`.
  `/web` sets it as `<str-render>`'s default.

## Loading a manifest

`loadForRender(raw, { resolve?, catalog?, checks?, plugin?, action? })` loads a manifest for rendering in the order #690 settled:

1. the envelope is read and its `extends` merged, with `resolve` finding the parents (`resolveEnvelope` of `@stufftr/manifest/envelopeLoader`);
2. the `fields` entries are spread into their elements, and the body in this renderer's format is picked (`RENDER_FORMATS`: `json-render` in `RENDER_VERSIONS`);
3. the stubs of the types its spec uses are loaded, so their contracts are in the catalog;
4. the spec is checked (`specIssues`), its issues added to the loader's with pointers into the envelope.

It gives the loader's result (`post`, `fields`, `output`, `issues`) and the `spec` to render.

## Posts (`StrPost`)

A `StrPost` (registry id `str-post`, registered by `@stufftr/render/components`) is a post's scope: its field children hold the post's values at `/post/<id>`.
Headless code (publishing, AI filling, drafts) reads the post as the loader gives it, `loaded.post` (a `NostrPostManifest`): the one field list and the rules, each post-wide (#694).
The post's `rules` name the envelope's rules, or are rules written whole.

- `postValues(state)`: a post scope's values, unset fields (`null`) left out.
- `valuesFromEvents(post, events)`: the values read back from the events published with them, for view and edit mode (`null` where an event has none).
- `ruleCheck(post)`: the `rule` check (`{ "type": "rule", "args": { "name": "<rule id>" } }`); it holds when the post's rule holds for its values, also while the field is empty (the field only shows the rule).
- `publishPost(request)`: publishes a post's values: signs in, checks the values and builds the events (`validateAndCoordinate` of `@stufftr/posts`), refuses events the post's `output` doesn't allow (`outputRefusal`), then publishes them with the post's actions.
  It returns the events, or `{ refused: { errors, message? } }` with errors by field id.
  `PublishRequest` takes the post, its values, `output`, and what the app knows: `format`, `dTag` (an edited post), `manifestRef`, `relays`, `choices`, `advanced`, `messages`, `onStep`, `isSigning`.
- `loadManifestAt(address, relays?)`: a manifest (a post type, a page) by its address (`30078:<pubkey>:stufftr:<id>` or `naddr1…`), the newest version on relays, loaded with `loadForRender` once per address, its parents too; `registerManifestAt(address, manifest)` makes one known without relays (an app's own, a demo's); `fetchManifestAt` and `addressParts` are its parts.

## Pages and numbers

A page of components (#696) is a manifest whose body's root isn't a `StrPost` ([MANIFEST.md](../../MANIFEST.md#dashboards)).
`@stufftr/render/components` registers, besides `str-post`, `str-dashboard` (`StrDashboard`: another page by its address, `src`) and `str-aggregate` (`StrAggregate`).

`StrAggregate`'s numbers, without a UI:

- `fetchAggregate(aggregations, source, post?)`: queries relays for all posts of its source (`postType`, `manifests`, `links`, `authors`, `kinds`, `tags`), at most `maxEvents` (`maxEventsOf`, default `DEFAULT_MAX_EVENTS`, 500), and computes the numbers: `{ result, count, capped }`.
  Reads go through `fetchEvents`, so an app's local cache (`readThrough` of `@stufftr/local`) serves what it has and keeps what is loaded.
  Without `authors` it counts anyone's posts; the community's authors or the reader's web of trust as the default comes with #571.
- `aggregateFilter(source, authors)`, `aggregateRows(events, source, post)` (values read with the post type's `mapTo`, the newest version of each post), `aggregateOutcome(aggregations, rows, post, capped)` are its parts.

"Add" beside a list on an entity page is the action `composeLinked` (`params: { manifest, links: [{ from, to?, checked? }] }`, #698): a post of another type linking the viewed post (`/host/event`, `from: "page"`) and the pages a field of it links ([MANIFEST.md](../../MANIFEST.md#lists-on-an-entity-page)).
Without a UI: `composeLinkedRequest(params, host, values)` (the `ComposeLinkedRequest`: `manifest`, `link`, the viewed post's address, else its id, and `pages`, each `LinkedPage` with its `link`, `from`, `to` and `checked`, from the viewed post's `values`; a reason as a string when it can't run), `composeLinkedPrefill(post, pages, ticked?)` (each ticked page in its field, a list for a field taking several) and `composeLinkedTags(pages, ticked)` (the composer's `extraTags`: an `a` tag for each ticked page without a field).

## Editing a manifest (#697)

Pure functions over a body's spec, for composers; each returns `{ success, data }` with the new spec, or `{ success: false, error: { code, id } }` (`bad-id`, `duplicate-id`, `unknown-element`, `unknown-parent`, `cycle`, `root`):

- `addElement(spec, id, type, place, props?)`, where `place` is `{ parent, slot?, index? }` (no `slot`: `children`); `freeId(spec, type)` gives `stars`, `stars-2`, …; ids match `ELEMENT_ID_PATTERN`, since they are field ids too.
- `removeElement(spec, id)`: with what's under it, unless something else places that too; never the root.
- `moveElement(spec, id, place)`: to another place, or another index of the same one; never into itself.
- `setProp(spec, id, name, value)` and `setElementKey(spec, id, 'visible' | 'repeat' | 'on', value)`; `undefined` removes it.
- `placeOf`, `placedIn`, `subtree`: where an element is, what it places.

With `extends` (`specInherit`):

- `ownChanges(parents, edited, extendsRef)` writes a child as only its changes over its merged parents, so that `mergeEnvelope` gives back what was edited: `null` for what it removes, `"..."` for the parent's ids in `children` and slots, `body` entries by `format`, `fields` and `rules` by `id`.
- `elementOrigins(parentSpec, spec)`: each element inherited, changed or added.
- `inheritWarnings(parents, child)`: an id list without `"..."` that leaves out some of the parent's ids (`drops-inherited`), and `"..."` in an array where it means nothing (`dots-ignored`).
- `loadParents(raw, resolve)`: the merged parents of a manifest's `extends`.

Contracts and issues (`specContracts`):

- A composer writes a field's contract inline; `addBody(envelope, entry)` adds a second body and moves every contract to `fields` under its element's id (`contractsToFields`), as #690 settled.
- `issuesByElement(envelope, issues, body)`: the loader's issues by the element they are about (a `fields` entry's at its element), and the rest.

An element's props as a post type (`propsForm`), so a composer edits them with the field plugins posts use rather than a form engine of its own:

- `propsForm(properties, props)` makes each prop of a catalog contract a field of a generated `StrPost` (root `PROPS_FORM_ROOT`): a string a `StrText`, a number a `StrNumber`, an enum a `StrSelect` with `{ value, label }` options (a list of them for an array of an enum), a boolean a `StrCheckbox`, an object with properties a `StrGroup`, an array of such objects a repeating `StrGroup` (a field's `mapTo`, a select's `options`).
  It returns the `spec`, the `post` to draw it with (the loader's field list), the starting `values` (`/post/<id>`), the `nodes` (generated element ids `p1`, `p2`, … back to prop names) and `json`, the props left to a JSON control: a value bound to state, a schema without a plain type, a value its field can't hold.
  Inside a group, a column without a field is a `StrText` holding JSON.
- `formProps(form, post)` reads the props back from the post's state, each by name (`undefined`: removed), or the columns whose JSON doesn't parse.

`controlKind(schema, value)`, `controlText`, `parseControl` (`propControls`): the JSON control of a prop the form leaves out (and of every prop of a type without a contract), and what was typed read back.

## `/web`: `<str-render>`

```js
import '@stufftr/render/web';

const el = document.createElement('str-render');
el.spec = manifestBody; // a json-render spec
el.host = { mode: 'compose', signedIn: true };
el.handlers = { publish: async ({ values }) => { /* … */ } };
document.body.append(el);
```

- Each element becomes the custom element of its type's component, with its resolved props set as properties, or as attributes where the component lists them.
  Its `children` go inside it, and its named `slots` too, with the `slot` attribute.
- A bound prop (a field's value in a post, or `$bindState`, `$bindItem`) is written back when the component's event for that prop comes (a field's `str-value-changed`), and the field is checked again.
- `on` runs actions: the component declares which DOM event each of its events comes with (a button's `press` is `click`).
  `publish` and registered actions run only from `press` and `submit`.
  An action with `confirm` asks first, in a `<str-dialog>`.
- A field with `checks` and a bound `value` is registered for `validateForm`; its errors are passed to its element.
- Props are checked against their component's contract when the spec is loaded (`specIssues`), not when they're drawn: a value a bound prop reads from state at runtime reaches the component as it is.
  A field's value is checked against its `schema` when the post is published; other components must cope with a value of the wrong type (a list filter bound to state).
  In a post, a `rule` check gets the post's values, and the rule's `message` where the check has none.
- **Posts publish.** A `StrPost`'s `submit` runs `publish` unless its `on.submit` says otherwise.
  The default `publish` checks the post's fields, then gives its values to `publisher` (default `publishPost`) with `publishing`; for the root post it passes `post` and `output` too.
  What publishing refused is shown at the fields; the post element hears how it went (`str-post-status`, `{ state: 'publishing' | 'published' | 'refused', message? }`), and `str-post-published` (the events) bubbles from it after.
  An app's own `handlers.publish` replaces the default.
- **`composeLinked`** dispatches `str-compose-linked` (`COMPOSE_LINKED_EVENT`, bubbling and composed) with the `ComposeLinkedRequest`; without `/host/event` the action fails.
  `<str-compose-linked>` around the element opens the composer; an app's own `handlers.composeLinked` replaces the default.
- Every field is drawn in a `<str-field-frame>`: its label, description and error around the field plugin's input (compose, edit) or view, or a native input for a built-in field (`StrText`, `StrNumber`, `StrSelect`, `StrCheckbox`; a list of an enum as checkboxes).
  In view mode an empty field's frame isn't drawn while its post's `hideEmpty` is on, nor a field a post around it names in `hideFields` (attribute `omitted`); `isEmptyValue`, `hidesEmptyField` and `hidesField` (main entry) are those rules.
  It takes `.field`, `.value`, `.error` and `.mode`, and fires the field's `str-value-changed`; parts `label`, `hint`, `input`, `error`.
- The root post's fields get their entry of the loader's field list as `.field` (a group's with its rows).
- A component that is `viewOnly` (a feed, an agenda, `StrAggregate`) is drawn as nothing in compose mode.
- A component registered as a stub is loaded before its first element is drawn.
- Shown as errors in the element:
  - an element type without a component;
  - an element inside itself or nested too deep;
  - an action that failed or was refused;
  - a loop of state changes that was stopped.

Properties: `spec`, `host`, `state` (merged over the spec's at the start; later changes are written to state), `components` (default: `registryLookup`, the registered components), `handlers`, `functions`, `checks`, `messages` (`DEFAULT_RENDER_MESSAGES`), `post` and `output` (from `loadForRender`), `publishing` (`PublishSettings`: `PublishRequest` without the post, its values and `output`), `publisher` (default `publishPost`).
`runtime` is the root scope's `createRuntime` result; `scopeRuntime(key)` is a post's or dashboard's.
Event: `str-state-change` with `{ changes, state, scope }` after a scope's state changed (`scope`: the tree key of a post or dashboard, `''` for the root).
Parts: `container`, `error`, `button`, `primary`.

### `<str-post-form>`

The element of `StrPost`.
`<str-render>` places the post's children inside it; it adds:

- in compose and edit mode, the Publish button (Save changes in edit mode), which fires `str-post-submit`, and how publishing went;
- in view mode with an `address` (or the post's versions as `.events`) and nothing inside, the post at that address, an entity page (#698): its post type's body (`postType`, else the one the event names: its manifest's `a` tag, else its manifest label) drawn with the post's values in its scope (`/post/…`) and the page as `/host/event` (`hostEventOf`), so its fields show their views and its lists the posts linking the page, inside a `<str-compose-linked>` for their "Add".
  With `thread`, the event's card follows (`<str-post-address>` of `@stufftr/web/address-view`, without the fields shown above): its author, menu, comments and reactions; `editable` adds its Edit button.
  The same post type can show in several places of a page, each with its own state;
- with `postType`, that post type's body, loaded with `loadManifestAt` and drawn in its own `<str-render>`.

Properties: `mode`, `postType`, `address`, `events`, `thread`, `editable`, `hideEmpty` (default `true`: in view mode the field frames inside leave out empty fields; `false` shows them, as does the manifest's `hideEmpty: false`), `hideFields` (field ids whose views aren't drawn in view mode, e.g. what the page around it shows already; they are still published and in its values), `relays`, the post's contract (`rules`, `output`, …, read by the loader and publishing), `messages` (`DEFAULT_POST_MESSAGES`).
`loadPostAt(address, relays)`, `postView(events, post)` (its values and `/host/event`), `newestVersion(events)`, `postTypeRefOf(event)` (the post type it names) and `postTypeFor(event)` (that, else its kind's: `kindPostType` of `@stufftr/manifest/kindPostTypes`, so an event without a post type, a kind 1 note too, is drawn from a spec) are that part without the element (main entry).
`loadPostPage({ address, events?, shown?, values?, postType?, relays? })` loads it all as the element does: the versions (a domain's kind reader's, `@stufftr/plugins/kindReaders`, e.g. every author's version of a wiki page), the shown one (the reader's pick, else the newest), its post type and its values; `null` when either can't be loaded.
Parts: `container`, `button`, `primary`, `message`, `error`.

### `<str-dashboard>`

A page of components, given inline (`.manifest`, or JSON in the `manifest` attribute) or by its address (`src`: `30078:…` or `naddr1…`), drawn by a `<str-render>` of its own.
The host's context is kept current: `/host/user`, `/host/signedIn` (the signer's known key) and `/host/screen` (the window's size); `host` adds to it (`mode` is `view` unless it says otherwise).
`pageHost(given)` and `watchPageHost(changed)` are that part, for an app's own renderer.

Properties: `src`, `manifest`, `relays`, `host`, `messages` (`DEFAULT_DASHBOARD_MESSAGES`).
`.state` is the page's state now; `str-state-change` comes from it when it changed.
Parts: `container`, `message`, `error`.

### `<str-dashboard-composer>`

`@stufftr/render/web/dashboard-composer`: a page written as raw JSON, checked while typing with `loadForRender` (issues at their JSON pointers), with a live `<str-dashboard>` preview.
Text around the JSON (an AI's answer) is ignored.
It opens on "Elements", the page in `<str-spec-editor>`; "JSON" is the text itself, and the two follow each other.
The preview draws it as a new post's form, a post being edited, or shown ("New post", "Editing", "Viewing": the host's `mode`).
With `extends`, its parents are loaded (`loadParents`): the editor marks what's inherited, and the JSON keeps only the changes.
Parents come from `resolve`, the app's own manifests by reference (an id or an address, e.g. its examples), then from relays.
A page `loadForRender` can't load (a `fatal` issue) can't be published; spec issues (`presentation`) are shown and don't block it.

Properties: `manifest` or `src` (where it starts), `resolve`, `relays`, `pubkey`, `auto-publish`, `messages` (`DEFAULT_DASHBOARD_COMPOSER_MESSAGES`).
Events: `str-post-published` (the event) with `auto-publish`, else `str-post-submit` (`{ event, manifest }`, the event from `envelopeToEvent`); `str-post-form-change` (`{ manifest, issues }`) after each check; `str-post-error` (`{ message }`).
`checked` is a promise of the current check.
Parts: `container`, `input`, `error`, `button`, `primary`, `content`.

### `<str-spec-editor>`

A manifest's body edited element by element (#697), from `@stufftr/render/web`: the elements as a tree (pick one; Move up, Move down, Remove), a form to add an element of a registered type (a field plugin's too while only its stub is loaded) to the picked one (in a slot of its, with an id: by default `freeId`; a field starts with `newElementProps`: its plugin's value type and an empty `mapTo` to fill), and the picked element's props as a form from its catalog contract: a `<str-render>` of `propsForm`'s post, drawn with the field plugins, kept while it's typed into; the props it leaves out, and `visible`, `repeat` and `on`, as JSON. A value that doesn't parse stays in its control with the parser's message and changes nothing.
Issues are shown at their element (a count in the tree, the list in its form), the others below the tree.

Properties: `manifest` (as written), `parent` (the merged parents of its `extends`: elements are marked inherited, changed or added, and what's written is `ownChanges`), `issues` (from `loadForRender`), `issueText`, `catalog` (default the registered one), `messages` (`DEFAULT_SPEC_EDITOR_MESSAGES`).
It fires `str-spec-change` (`{ manifest }`, the envelope as written) after each change.
The renderer's body is edited; other bodies are kept.
Parts: `container`, `button`, `input`, `error`.

### `<str-compose-linked>`

Opens the composer of a `composeLinked` request in a dialog: put it around the `<str-render>` (or `<str-post-form>`) of an entity page.
It looks the post type up by id or address (`resolveManifestRef`: registered, else relays) and opens `<str-post-composer>` with the pages that have a field in it (`composeLinkedPrefill`); the pages without one are checkboxes above it ("Also show on", part `also`, named by their titles: `loadPageNames` of `@stufftr/posts`), each ticked one an `a` tag.
Publishing closes it, and a post queued in the outbox (its files upload later) says so.
`open(request)` opens it for a request from elsewhere; `composeLinkedHandler(target, host, values)` is `<str-render>`'s handler (`values`: the viewed post's), for an app that builds its own.

Properties: `relays`, `messages` (`DEFAULT_COMPOSE_LINKED_MESSAGES`).
Parts: `message`, `error`, and the dialog's `dialog`, `header`, `button`.

### `<str-aggregate>`

The element of `StrAggregate`: each of `aggregate`'s numbers by its `as`, from `fetchAggregate`.
A count shows as "500+" when `maxEvents` was reached.
It loads again `AGGREGATE_DELAY` (400 ms) after its source stopped changing (a bound filter being typed).
`hideEmpty` hides it when there's nothing to count.
After each load it fires `str-aggregate-change` (`{ result }`), which a spec writes to state with `"result": { "$bindState": "/stats" }`.

Properties: `aggregate`, `postType`, `manifests`, `links`, `authors`, `kinds`, `tags`, `maxEvents`, `hideEmpty`, `relays`, `messages` (`DEFAULT_AGGREGATE_MESSAGES`); `result` (the numbers after a load).
Parts: `container`, `message`, `error`.
