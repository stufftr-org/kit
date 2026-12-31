# @stufftr/plugins

The plugin interface: fields, views, actions and components, registered by id, loaded on demand, with their contracts as JSON Schema.
Framework-free; no DOM. How to write a plugin, the sorts and the field plugin hooks: [Plugins](https://stufftr.org/kit/docs/guide/plugins).

```bash
npm install @stufftr/plugins
```

## Entry points

| Subpath | What it has |
| --- | --- |
| `/cells` | `pluginCells`: the field plugins' texts in a [group](https://stufftr.org/kit/docs/reference/manifest#groups)'s table |
| `/fields` | `registerField`, `getField`, `listFields`, `loadField`, `loadFieldsFor(manifest)`, `onFieldsChange`, `fieldsTaking(type)` |
| `/views` | `registerView({ id, target, tagName?, render? })`, `viewForKind`, `viewForLink`, `viewForMessage`; `View`, `ViewTarget` |
| `/kindReaders` | `registerKindReader({ id, kinds, versions?, pick?, values? })`, `readerForKind`: how a domain reads its kinds where `StrPost` shows a post by address (which versions, which one shows, its values; the wiki's: every author's version of a d-tag, its resolver, its table) |
| `/checks` | A field plugin's one check hook (`check`, answered directly or with a Promise; Q40 on #560): `checked(fn)` makes one from a `Result` check, `checkNow(plugin, value, field, values)` is what it answers at once (publishing, a group's rows), `checkResult` the same as a `Result`, `NO_ISSUES` |
| `/kindPublishers` | `registerKindPublisher({ id, kinds, adjust, check, similar })`, `publisherForKind`, `publishByKind`, `similarByKind` (posts already there that may be the same one), `checkByKind` (the events' checks before publishing: a refusal, or what they couldn't tell; Q23 on #698): how a domain publishes its kinds: `publishPost` builds a post's events, then each event's kind publisher adjusts it or adds events before signing (the wiki's: a page's Djot content with its infobox) |
| `/actions` | `registerAction({ id, place?, trigger?, field?, … })`, `getAction`, `loadAction`, `actionsAt(place)`, `actionsFor(place, manifest)`, `listActions`, `onActionsChange`, `fieldActions(pluginId, { trigger } \| { place })`; `Action` and its typed variants (`ExtractAction`, `PublishStepAction`, `ResolveAction`, `CompletionAction`, `TextEventAction`, `ToolbarAction`) |
| `/attached` | `prepareFormData(manifest, formData)`: runs the fields' extraction (`input` field actions, `attachTo`); `attachedActions(manifest, textFieldId, when)` |
| `/components` | `registerComponent`, `getComponent`, `loadComponent`, `listComponents`, `onComponentsChange`, `strictInput` (a strict input contract with `x-bindable` marks and the component's `description`); `Component` (with `version`, its contract's version, default `"0.1"`; a `FieldPlugin` has one too) |
| `/menu` | An app's menu (`<str-app-nav>` of `@stufftr/web`): `registerMenuEntries({ id, source, header?, above?, panel?, opens?, load? })`, a component's own entries in the section that places it (the chats where the chat list is). `source()` gives a `MenuSource`: `entries()` as plain data (`MenuEntry`: `{ id, label, note?, icon?, picture?, detail?, time?, count?, marked?, badges?, pinned?, quiet?, group?, folded?, actions?, search?, children? }`), `subscribe`, `set` (the app's properties) what the user does (`open`, `act`, `fold`) and optionally `search`, what the menu's "New" finds for it (the `header` element's `show(result)` starts it, without its own button) and `starts`, a button there for what else it starts, and `pages`, the pages its entries have (`MenuPage`: `{ entry, src, space? }`), each shown as a page with its entry in it; the menu draws, folds, searches, pins and counts them. `getMenuEntries`, `loadMenuEntries`, `listMenuEntries`; `registerMenuSearch({ id, label, search })`, a search beyond the menu, `listMenuSearches`; `onMenuChange` |
| `/contractSchemas` | Contract pieces the packages registering components share (JSON Schema): `text`, `flag`, `texts`, `schemaObject(properties, required?)`, `manifestRelays` (every component that draws posts takes it: `str-post`, `str-dashboard`, `str-feed`, `str-gallery`, `str-agenda`, `str-event`, `str-article`, `str-wiki-page`, `str-entities`; a test over the registered components checks it), `postType`, `people`, `tags`, `lockFilters`, and `listSourceInput` (a list's source and heading: `label`, `postType`, `authors`, `kinds`, `tags`, `manifests`, `links`, `relays`, `lockFilters`) |
| `/propsMigrations` | `registerPropsMigration(type, { from, to, migrate })`, `propsMigration(type, from)`, `migrationChain(type, from, to)`: migrations of a component's props from one contract version (`"0.1"`, …) to a later one, by element type (ADR-0024; see [Plugins](https://stufftr.org/kit/docs/guide/plugins#contracts)) |
| `/listMigration` | `LIST_VERSION`, `registerListMigration(type)`: the contract version of lists that take [`filters`](../../MANIFEST.md#filters), and the migration of a list component's older props (`authors`, `tags`, `calendar`, `near`) |
| `/registerAll` | `registerAll(plugins)`: plugins as data (`{ sort, id, … }`); `addSort(sort, register)` for a package's own sort; `SortedPlugin` |
| `/types` | `FieldPlugin`, `PostField`, `FieldAction`, `JsonSchema` and the other field plugin types |
| `/publish` | The publish runner (#598): `publishSteps`, `runBeforePublish`, `runAfterPublish`, `publishSummaries`, `stepEnabled`, `contractPublish` (events checked against output contracts before signing) |
| `/consent` | What the user agreed to: `setConsentPolicy`, `dataSettings`, `settingChoices`, `withConsent`, `consentTicks`, `consentChoices`, `pickConsent`, `setConsentMessages`, `rememberChoice` (see [the Plugins guide](https://stufftr.org/kit/docs/guide/plugins), Consent settings) |
| `/formJson` | `formJsonSchema(manifest)`, `parseFormJson(manifest, input)`: a post's form data as JSON |
| `/activity` | `startActivity(label, options)` and the list `<str-activity>` shows |
| `/signIn` | `requestSignIn(reason)`, `onSignInNeeded(listener)` |

Every register function returns the function that removes the registration; a later registration with the same id wins until it's removed.
Built on `createRegistry` of `@stufftr/core/helpers/registry`.

## License

MIT
