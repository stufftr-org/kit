# @stufftr/web

The Lit components of stufftr: posts (composed, edited and shown by `StrPost`), feeds, threads, the field frames, and the elements that draw a manifest's json-render spec.
Their logic is in the framework-free packages below it (`@stufftr/posts`, `@stufftr/manifest`, `@stufftr/render`); see [USAGE_GUIDE.md](../../USAGE_GUIDE.md) and [PLUGINS.md](../../PLUGINS.md).

## Rendering a spec: `@stufftr/web/render`

`<str-render>` draws a json-render spec (`@stufftr/render`'s runtime, catalog and checks) with the registered components; `@stufftr/web/components` registers `StrPost`, `StrDashboard` and `StrAggregate` with their elements, and `@stufftr/ui`'s layout and controls (`StrSplit`, `StrTabs`, `StrMenu`, `StrSection`, `StrGrid`, `StrDrawer`, `StrButton`, `StrCombo`, `StrDatePicker`) and theme editor (`StrThemeEditor`), each loaded where a spec places one.

### `<str-render>`

```js
import '@stufftr/web/render';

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
  An action with `confirm` asks first, in a `<str-confirm-dialog>` (parts `dialog`, `header`, `button`, `primary`).
- A field with `checks` and a bound `value` is registered for `validateForm`; its errors are passed to its element.
- Props are checked against their component's contract where the spec is written and published (`checkManifest`, `specIssues`), not when it is loaded to draw (Q24 on #698): drawing is tolerant, an element whose props its component can't take is left out with an issue (`messages.elementFailed`) and the others are drawn, and a value a bound prop reads from state at runtime reaches the component as it is.
  A field's value is checked against its `schema` when the post is published; other components must cope with a value of the wrong type (a list filter bound to state).
  In a post, a `rule` check gets the post's values, and the rule's `message` where the check has none.
- **Posts publish.** A `StrPost`'s `submit` runs `publish` unless its `on.submit` says otherwise.
  The default `publish` checks the post's fields, then gives its values to `publisher` (default `publishPost` of `@stufftr/posts`) with `publishing`; for the root post it passes `post` and `output` too.
  What publishing refused is shown at the fields; the post element hears how it went (`str-post-status`, `{ state: 'publishing' | 'published' | 'refused', message? }`), and `str-post-published` (the events) bubbles from it after.
  An app's own `handlers.publish` replaces the default.
- **`composeLinked`** dispatches `str-compose-linked` (`COMPOSE_LINKED_EVENT`, bubbling and composed) with the `ComposeLinkedRequest`; without `/host/event` the action fails.
  `<str-compose-linked>` around the element opens the composer; an app's own `handlers.composeLinked` replaces the default.
- Every field is drawn in a `<str-field-frame>`: its label (with `metadata.hint` after it as code while composing, part `label-hint`), description, error and warnings (from its plugin's `check`, its input's `str-field-issues`, or `.warnings`; #560: errors refuse publishing, while warnings make Publish ask "Publish anyway", `messages.warningsHeading`, `publishAnyway`) around the field plugin's input (compose, edit) or view, or a native input for a built-in field (`StrText`, `StrNumber`, `StrSelect`, `StrCheckbox`; a list of an enum as checkboxes; a number kept within its schema's `minimum` and `maximum`, on its input's `step`).
  In view mode a field that fills the event's `content` has no label, and `StrTextarea` is shown by `<str-note-text>`.
  In view mode an empty field's frame isn't drawn while its post's `hideEmpty` is on, nor a field a post around it names in `hideFields` (attribute `omitted`); `hidesEmptyField` and `hidesField` (`@stufftr/render`, on `isEmptyValue` of `@stufftr/core/helpers/values`) are those rules.
  In its post (the `StrPost`, or a `<str-post-fields>` form) a plugin's input also gets the post type (`.manifest`: the loader's, else one of the fields drawn in the post), the values of the fields around it (`.formData`), the kinds of the chosen format (`.activeKinds`) and the author (`.pubkey`), so inputs that use other fields work (the list field's `saveField` finds its entity type's lists).
  The fields attached to a text field (`attachTo`) are its toolbar, above it: their plugins' buttons (media's "Add media"), with their completions while typing (`@` mentions) and their paste or drop handling.
  While composing an attached field draws no input of its own (attribute `omitted`), unless its plugin has its own buttons and it has a value (the photos added): it is its text field's toolbar button wherever it is placed, also inside a disclosure.
  It takes `.field`, `.value`, `.error` and `.mode`, and fires the field's `str-value-changed`; parts `label`, `hint`, `input`, `toolbar`, `error`.
- `<str-post-fields>` (a manifest's fields as a form, without publishing: presets, a post's options, a group's rows) draws each field in the same frame.
- The root post's fields get their entry of the loader's field list as `.field` (a group's with its rows).
- A component that is `viewOnly` (a feed, an agenda, `StrAggregate`) is drawn as nothing in compose mode.
- A component registered as a stub is loaded before its first element is drawn.
- Shown as errors in the element:
  - an element type without a component;
  - an element inside itself or nested too deep;
  - an action that failed or was refused;
  - a loop of state changes that was stopped.

- **Kept state** (`persist`, #713): with `persist` (a target by JSON Pointer, e.g. `mergePersist`'s) and `keepPage` (`{ key, name? }`: the manifest's address or id, and its name for the user), the root state at those pointers is read back and kept (`keepState` of `@stufftr/render`) through `@stufftr/ui`'s keepers and the user's choices (`readKeptValue`, `writeKeptValue`): the first time a value would leave this device the user is asked, in a `<str-keep-prompt>` added to the page when there is none, naming it `messages.keptValue(page, pointer)`.

Properties: `spec`, `host`, `state` (merged over the spec's at the start; later changes are written to state), `components` (default: `registryLookup`, the registered components), `handlers`, `functions`, `checks`, `messages` (`DEFAULT_RENDER_MESSAGES`), `post` and `output` (from `loadForRender`), `publishing` (`PublishSettings`: `PublishRequest` without the post, its values and `output`), `publisher` (default `publishPost`), `persist`, `keepPage`.
`runtime` is the root scope's `createRuntime` result; `scopeRuntime(key)` is a post's or dashboard's.
Event: `str-state-change` with `{ changes, state, scope }` after a scope's state changed (`scope`: the tree key of a post or dashboard, `''` for the root).
Parts: `container`, `error`, `button`, `primary`.

### `<str-post-form>`

The element of `StrPost`.
It loads the renderer (`<str-render>`, `<str-compose-linked>`, and with them `@stufftr/render`'s runtime and json-render) the first time a post is shown, so a page that only registers the components loads none of it.
`<str-render>` places the post's children inside it; it adds:

- in compose and edit mode, the Publish button (Save changes in edit mode) and how publishing goes;
- in view mode with an `event`, an `address` (or the post's versions as `.events`) and nothing inside, the post, an entity page (#698): its post type's body (`postType`, else the one the event names: its manifest's `a` tag, else its manifest label, else its kind's) drawn with the post's values in its scope (`/post/…`) and the page as `/host/event` (`hostEventOf`), so its fields show their views and its lists the posts linking the page, inside a `<str-compose-linked>` for their "Add".
  Around it is the post's card, `<str-post-card>`: its author and time, the private-space badge, the event's actions and the ⋯ menu in the header (parts `card`, `header`, `avatar`, `badge`, `content`); its source line; its linked posts; the update comments applied to it (`.interactionEvents`, from its author, the people it names as organizers and `trustedEditors`) and others' suggested changes, which the viewer can show applied (the card fires `str-post-suggestions`, `{ accepted }`); the raw data with `show-tags` or `show-kind`; an Edit button with `editable`.
  With `thread`, its comments and reactions too: it is drawn by `<str-post-address thread>` (`@stufftr/web/address-view`), a feed of the one event.
  Feeds, threads, comments and `<str-post-address>` draw each event this way.
  The same post type can show in several places of a page, each with its own state;
- with `postType` (attribute `post-type`), that post type's body, loaded with `loadManifestAt` and drawn in its own `<str-render>`; in compose or edit mode with an `event` and no `postType`, the post type the event names, else its kind's; composing with neither, and nothing placed inside, a kind 1 note (the standard kind 1 post type).
  It is drawn with `values`, else the edited `event`'s values (`valuesFromEvents`).

Publishing a post reads, from its `StrPost` and the posts around it (`postSettings` and `postPublisher`): `format` (the `publishFormats` entry), `replyTo` (the event replied to and its root, `buildReplyTarget` of `@stufftr/posts`), `dTag` (`d-tag`: the d-tag of the addressable event published; default, editing an addressable `event`, its `d` tag: a new version of it), and `space` (a private space's id, `''` for everyone; by default a private post's space when replying to it): the post is then published in that space.
A `postType` that is a published manifest's address (`30078:<pubkey>:<d>`) is linked from the events published (their `a` tag); an app's own ids aren't.
Instead of `postType`, `.manifest` gives the post type as written (an envelope, e.g. the manifest an editor is writing, #560): it is registered under a ref of the post's own (`str-post-manifest-<n>`) and drawn as its `postType`, again whenever it changes; with a published manifest's address as `postType` it is registered there, so the events link it.
One send button publishes (#721): "Publish" (or "Save changes"), with ▾ for its options when it has any (`<str-split-button>`): publish now, "Publish at…", "Save draft", and where it goes, everyone or each open private space (`addSpace`).
The chosen space shows on the button ("Publish to Prague punks"); the default is the post's `space`, else its page's group (`/host/space`, the reader's "Shared with" choice on a dashboard) when that space is open here, else everyone.
An edited post stays where it is.
The outbox (`setComposerDefaults` sets its defaults for every post): `schedule` offers "Publish at…" (`sendAt`, unix seconds; the time shows below the button once chosen), and a timed post waits in the outbox; `upload-later` offers "Upload later" at file fields, and the post waits until its files are uploaded; `drafts` offers "Save draft" (the values saved in the browser outbox), and `draft-id` names the draft the post was opened from, replaced when saved and removed once published.
The Publish button publishes with `publishPost` of `@stufftr/posts`, plugins' publish hooks included (actions that publish linked pages, after-publish steps); an app that wants the unsigned event or to publish itself sets `publisher` (a function receiving `{ post, values, ... }` and returning `{ events, afterPublishErrors }`).
While publishing it shows the running step (uploads, linked pages, signing), waits for running uploads, says when it waits for the signer, and "Published, but: …" for after-publish steps that failed (`DEFAULT_RENDER_MESSAGES`).
Events: `str-post-published` (`{ events, afterPublishErrors }`), `str-post-queued` (the outbox item, instead of `str-post-published`, for a post that waits in the outbox), `str-post-status` (`{ state, message?, sendAt? }`), and `str-state-change` from the post type's `<str-render>` with the values as typed.
Consent (#598): next to Publish, the summaries of the actions that sign events of their own and the tickboxes of the post type's settings that send data elsewhere; at a field, its settings that send data before Publish (before first use), and why it's off without one; publishing runs with the author's choices and the post type as agreed to.
Next to Publish is a ⋯ menu (`hideParts: ["menu"]` leaves it out): the queue and drafts on this device, Embed / Share, and packages' `composer-menu` items such as AI fill, which get the post as their `composer` (its post type, and `restart(values)`, which starts it again with those values); a draft opened from the queue opens in it.
Its Form / JSON switch (#560) shows the post's values as JSON instead of the form (part `json`; `messages.jsonHint`, `notJson`; the menu's `asForm`, `asJson`): editable and pasteable, each change that parses to an object fills the form, and the fields' errors are listed under it.
A `jsonCodec` (`JsonCodec` of `@stufftr/render/manifestForm`, on the post or a post around it) shows the values otherwise: `manifestFormJson(form)` shows the manifest form's values as the manifest itself.
Its "Event to publish" opens the events Publish would send now, unsigned (no id or signature yet; `unsignedEvents(post)` of the post's JSON module), or the fields' problems while it can't (the menu's `unsignedEvent`, `unsignedHint`); a post with a `publisher` that has `unsigned(request)` shows what that gives instead (e.g. `manifestPublisher`'s manifest event).
These are read from the `StrPost` and the posts around it, so they are set on the `StrPost` that draws a post type.
A post type with more than one format to pick (`publishFormats` not marked `userSelectable: false`) shows "Publish as" above Publish (`messages.publishAs`): the formats as `<str-segmented>` (buttons, or a select when there are more than 4 or their labels don't fit), with the picked format's `description` under it; the pick sets its `format`, the one set on the `StrPost` around it is picked first, else the default.
Name formats by what they do ("Public post", "Only the review", "Both") and put the kinds in their descriptions.
The reply context (`replyTo`) shows above the post type whenever it is set: the `reply` part, which `hideParts` can leave out (a feed's reply box does, as the thread shows the context); `replyTo.editable: true` lets the author edit it while composing or editing (in view mode it isn't drawn) (`PostReplyTo`, dropped before publishing; `messages.replyTarget`, `ReplyTargetMessages`).

`@stufftr/web/post` defines `<str-post-form>` alone, for pages that only show or compose posts: the renderer (json-render and Zod) loads when the first post draws.
`@stufftr/web/posts-around`: `postsAround(element)`, the `StrPost`s an element is drawn in across shadow roots, innermost first, for a part that reads their settings (`hideFields`, `readonlyFields`, …); `drawingRender(element)`, the `<str-render>` drawing it (`DrawingRender`: its `post`, `host` and `runtime`), and `postValuesOf(render)`, the post's values in it as published; it defines no element.

Properties: `mode`, `postType`, `manifest`, `jsonCodec`, `event`, `format`, `replyTo` (`PostReplyTo`), `dTag`, `readonlyFields` (fields shown with their value, not editable; attribute `readonly-fields`), `extraTags` (`tagname:value, …` added to every event; attribute `extra-tags`), `space`, `schedule`, `sendAt`, `uploadLater`, `drafts`, `draftId`, `values`, `address`, `events`, `thread`, `editable`, the card's `interactionEvents`, `trustedEditors`, `linkedEvents` (default: fetched by its post type's kinds), `showTags`, `showKind`, `hideParts` (parts left out, `POST_PARTS` of `@stufftr/render/postParts`: the card's `card`, `author`, `private`, `actions`, `menu`, `source`, `manifest-note`, `linked`, `updates`, `suggestions`, `raw`, `edit`, `comments`, and the form's `header`, `format`, `reply`; set on the element it replaces `/host/hideParts` and the manifest's own, see MANIFEST.md) and `menuMessages`, `hideEmpty` (default `true`: in view mode the field frames inside leave out empty fields; `false` shows them, as does the manifest's `hideEmpty: false`), `hideFields` (attribute `hide-fields`: field ids not drawn in any mode, neither view nor input, e.g. what the page around it shows already or what a preset fills; they are still published with their value and in its values; a required one hidden with no value refuses publishing at the post, `messages.hiddenRequired`), `standardsWarnings` (set by `<str-render>` as the values change: what they would publish that the NIPs don't define, listed above Publish with `messages.notStandard`; `standardsWarnings(post, values, format?)` of `@stufftr/posts`), `relays`, `publisher` (publishes the post's values instead of `publishPost`, as `<str-render>`'s; the card's inline editor uses it to publish a kind 1 note's or someone else's edit as an update comment), the post's contract (`rules`, `output`, …, read by the loader and publishing), `messages` (`DEFAULT_POST_MESSAGES`, and the card's: raw data, Edit, suggestions and source line).
Post presets set these properties by name: `applyPreset(post, preset?, shared?)` and the options form `postOptionsManifest(postType?)` (with `postOptionsFromForm`, `postOptionsToForm`, `presetOptions`, `presetPost`; `render/postPresets.ts`), generated from the element's declared properties without the per-post ones (`NOT_PRESET_OPTIONS`), so a new property shows up in every app's preset form.
Publishing also follows the device's advanced mode (`advancedMode()`).
When a kind publisher's check couldn't tell whether the post may be published (a relay didn't answer, e.g. whether a new wiki page's name is taken), `StrPost` asks the author in a dialog (`messages.uncheckedTitle`, `messages.publishAnyway`; Q23 on #698); a check that refuses is shown like any refusal.
`loadPostAt(address, relays)`, `postView(events, post)` (its values and `/host/event`), `newestVersion(events)`, `postTypeRefOf(event)` (the post type it names) and `postTypeFor(event)` (that, else its kind's: `kindPostType` of `@stufftr/manifest/kindPostTypes`, so an event without a post type, a kind 1 note too, is drawn from a spec) are that part without the element (`@stufftr/render`).
`loadPostPage({ address, events?, shown?, values?, postType?, relays? })` loads it all as the element does: the versions (a domain's kind reader's, `@stufftr/plugins/kindReaders`, e.g. every author's version of a wiki page), the shown one (the reader's pick, else the newest), its post type and its values; `null` when either can't be loaded.
`withUpdateComments(page, { interactionEvents, trustedEditors, accepted })` (`@stufftr/render/pageUpdates`) applies the update comments to it.
Parts: `container`, `button`, `primary`, `message`, `error`.

### `<str-dashboard>`

A page of components, given inline (`.manifest`, or JSON in the `manifest` attribute) or by its address (`src`: `30078:…` or `naddr1…`), drawn by a `<str-render>` of its own.
The host's context is kept current: `/host/user`, `/host/signedIn` (the signer's known key) and `/host/screen` (the window's size); `host` adds to it (`mode` is `view` unless it says otherwise).
`pageHost(given)` and `watchPageHost(changed)` are that part, for an app's own renderer.

The state at the manifest's `persist` pointers is kept between visits (MANIFEST.md), under the page's address (`src`) or, inline, the manifest's id; `persist` set on the element (any registered target but `nostr` by pointer, `null` keeping one in the page only) wins over the manifest's per pointer; `space:community` goes to the group space the host names (`host: { space: { id, name } }`, a space the page opened with its keys: `ensureCommunityKeepers` of `@stufftr/local/browser`, called for you), where the members see it; a target nothing keeps in falls back (`space:community` to the private space while sync runs, else this device), and the user has the final say: asked before anything leaves the device, they may keep it on this device, and `<str-kept-settings>` (`@stufftr/local/web/keep`) lists their choices to change.
Such a page shows where those values go, above it: `<str-kept-place>` (part `kept-place`), "Shared with: <group> ▾" with the host's space preselected, a picker when several group spaces are open, else "Your private space" or "Only on this device"; the reader's choice becomes the page's `/host/space`, so its posts default to the same group (#721).

Sections (#696, Q35): the page's `StrSection`s, with the navigation the manifest placed (`StrTabs`, `StrMenu`, or none: a long page).
- `section`: show only those sections (one id, a list, or ids in the attribute separated by commas or spaces), with what is inside them; a navigation lists only those it holds; empty shows everything.
- `str-sections` (`SectionsDetail`: `{ sections, inView }`, each section `{ id, label, icon?, parent? }`): fired when the sections or the one in view change, so an app shell can build its own navigation (#718).
- Anchors, on unless `anchors="false"` (e.g. several dashboards on one URL): `#<id>` opens that section (every navigation it is in chooses it, as if picked, so a bound `selected` follows) and scrolls to it, also when the hash changes; once the reader scrolls or picks, the URL follows the section in view (`history.replaceState`, #654).
- `pageSections(root)`, `revealSection(root, id)`, `showOnlySections(root, ids)`, `sectionInView(root)` and `watchSections(root, watch)` (`@stufftr/web/render`'s `dashboardSections`) are that part, for an app's own renderer.

Properties: `src`, `manifest`, `relays`, `host`, `persist`, `section`, `anchors`, `messages` (`DEFAULT_DASHBOARD_MESSAGES`).
`.state` is the page's state now; `str-state-change` comes from it when it changed.
Parts: `container`, `message`, `error`.

### `<str-dashboard-composer>`

The editors are entries of their own, not part of `@stufftr/web/render`, so a page that only shows posts or pages doesn't load them: import them where the page switches to editing (`await import('@stufftr/web/dashboard-composer')`).

`@stufftr/web/dashboard-composer` (with `DEFAULT_DASHBOARD_COMPOSER_MESSAGES`, which `@stufftr/web/dashboard-composer-messages` gives alone, without the element; `@stufftr/plugin-spec` reads its issues with them): a page written as raw JSON, checked while typing with `checkManifest` (issues at their JSON pointers), with a live `<str-dashboard>` preview (anchors off: a preview never changes the URL).
Its panels follow its width (UI finding 6 on #691): from 64rem the tree, the element's form and the preview side by side; from 40rem the tree above the form, beside the preview; editor and preview in a `<str-split>` the user resizes.
Below 40rem, one panel at a time, with tabs: Tree, Element and Preview (`messages.treeTab`, `elementTab`, `preview`; with the JSON, JSON and Preview); picking an element in the tree shows its form.
`<str-spec-editor>` takes the same as its `layout`: `columns`, `stacked`, `tree` or `element` (unset: by its own width).
For each post type the page places inline (a `StrPost` with children and no `postType`), it offers to publish it as its own manifest (`<page id>-<element id>`, #701): published like the page (`str-post-submit`, or by itself with `auto-publish`), after which the page's `StrPost` names it by `postType` instead of holding it (part `inline-types`).
Text around the JSON (an AI's answer) is ignored.
It opens on "Elements", the page in `<str-spec-editor>`; "JSON" is the text itself, and the two follow each other.
The switch between them is on the editor's first line, with the editor or the JSON under it and the preview beside them.
Each issue reads as a sentence (`messages.issue`: "The tag “rating” isn’t standard in kind 1 posts (NIP-10)."), with its JSON pointer after it in a quieter style.
The preview draws it as a new post's form, a post being edited, or shown ("New post", "Editing", "Viewing": the host's `mode`).
With `extends`, its parents are loaded (`loadParents`): the editor marks what's inherited, and the JSON keeps only the changes.
Parents come from `resolve`, the app's own manifests by reference (an id or an address, e.g. its examples), then from relays.
A page `checkManifest` can't load (a `fatal` issue) can't be published; spec issues (`presentation`) are shown and don't block it.

Properties: `manifest` or `src` (where it starts), `resolve`, `relays`, `pubkey`, `auto-publish`, `messages` (`DEFAULT_DASHBOARD_COMPOSER_MESSAGES`).
Publishing records the versions of the components the body uses above version 1 in the envelope's `components` (`recordComponentVersions` of `@stufftr/render`, ADR-0024); with only version-1 components the manifest is published as written.
A manifest opened (`manifest`, `src`) that records an older version of a component it uses than the app's (absent: 1) gets a warning above the editor per type (`messages.outdated`: "StrStars has changed since this manifest was written (version 1 → 2): check and test it before publishing."), with a "Migrate" button (`messages.migrate`) where a migration chain is registered, which rewrites that type's props in the text and records its version (`migrateComponent` of `@stufftr/render`).
While such a type is still recorded older and its elements' props are as opened, Publish asks first in a `<str-confirm-dialog>` (`messages.outdatedHeading`, `publishAnyway`), so stamping the current versions is a conscious choice (Q32 on #698).
A paste into the JSON box that replaces the whole text (the box was empty, or all of it was selected) counts as opening what it pastes: the same warnings, and the same question before Publish (Q33 on #698); a paste into part of the text is an edit, measured from the manifest opened before.
Events: `str-post-published` (the event) with `auto-publish`, else `str-post-submit` (`{ event, manifest }`, the event from `envelopeToEvent`); `str-post-form-change` (`{ manifest, issues }`) after each check; `str-post-error` (`{ message }`).
`checked` is a promise of the current check.
Parts: `container`, `input`, `error`, `button`, `primary`, `content`.

### `<str-spec-editor>`

A manifest's body edited element by element (#697), from `@stufftr/web/spec-editor` (with `DEFAULT_SPEC_EDITOR_MESSAGES`; `@stufftr/web/dashboard-composer` loads it too): the elements as a tree on the left (`<str-tree>` of `@stufftr/ui/web/tree`; an element in a slot notes the slot; an element that holds others has a "+", which picks it and moves to the form that adds into it; Esc or a second click deselects), the picked element's form beside it with ↑ ↓ ✕ (`<str-reorder>`) under it, a form to add an element of a registered type (a field plugin's too while only its stub is loaded) to the picked one (in a slot of its, with an id: by default `freeId`; a field starts with `newElementProps`: its plugin's value type and an empty `mapTo` to fill), and the picked element's props as a form from its catalog contract: a `<str-render>` of `propsForm`'s post, drawn with the field plugins, kept while it's typed into; the props it leaves out, and `visible`, `repeat` and `on`, as JSON.
A value that doesn't parse stays in its control with the parser's message and changes nothing.
Issues are shown at their element (a count in the tree, whose hover text and screen-reader text are the issues; the list in its form), the others below the tree, each as `issueText` says it with its pointer after it.

Properties: `manifest` (as written), `parent` (the merged parents of its `extends`: elements are marked inherited, changed or added, and what's written is `ownChanges`), `issues` (from `checkManifest`), `issueText`, `catalog` (default the registered one), `messages` (`DEFAULT_SPEC_EDITOR_MESSAGES`).
It fires `str-spec-change` (`{ manifest }`, the envelope as written) after each change.
The renderer's body is edited; other bodies are kept.
Parts: `container`, `tree`, `button`, `input`, `error`, `actions`.

### `<str-compose-linked>`

Opens the composer of a `composeLinked` request in a dialog: put it around the `<str-render>` (or `<str-post-form>`) of an entity page.
It looks the post type up by id or address (`resolveManifestRef`: registered, else relays) and opens a `<str-post-form>` composing it with the pages that have a field in it (`composeLinkedPrefill`); the pages without one are checkboxes above it ("Also show on", part `also`, named by their titles: `loadPageNames` of `@stufftr/posts`), each ticked one an `a` tag.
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

### `<str-note-text>`

Plain text as Nostr clients show a note's: links, images and videos, #hashtags and `nostr:` references in place, mentioned people by name.
It is the view of the built-in `textarea` field (`StrTextarea`), so a kind 1 note drawn from its post type reads as it did in the card.

Properties: `value` (the text), `author` (their Blossom servers are tried when an image fails to load), `nostr-link-base` (where `nostr:` references link to; default `https://njump.me/`).

