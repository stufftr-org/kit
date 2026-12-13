# @stufftr/plugins

The plugin interface: fields, views, actions and components, registered by id, loaded on demand,
with their contracts as JSON Schema. Framework-free; no DOM. How to write a plugin, the sorts and
the field plugin hooks: [PLUGINS.md](../../PLUGINS.md).

## Entry points

| Subpath | What it has |
| --- | --- |
| `/fields` | `registerField`, `getField`, `listFields`, `loadField`, `loadFieldsFor(manifest)`, `onFieldsChange`, `fieldsTaking(type)` |
| `/views` | `registerView({ id, target, tagName?, render? })`, `viewForKind`, `viewForLink`, `viewForSection`, `viewForMessage`; `View`, `ViewTarget` |
| `/actions` | `registerAction({ id, place?, trigger?, … })`, `getAction`, `loadAction`, `actionsAt(place)`, `actionsFor(place, manifest)`; `Action`, `ActionPlace`, `ActionTrigger` |
| `/components` | `registerComponent`, `getComponent`, `loadComponent`, `listComponents`; `Component` |
| `/registerAll` | `registerAll(plugins)`: plugins as data (`{ sort, id, … }`); `addSort(sort, register)` for a package's own sort; `SortedPlugin` |
| `/types` | `FieldPlugin`, `PostField`, `FieldAction`, `JsonSchema` and the other field plugin types |
| `/publish` | `runBeforePublish`, `runAfterPublish`, `runPublishHooks`: the fields' publish hooks |
| `/formJson` | `formJsonSchema(manifest)`, `parseFormJson(manifest, input)`: a post's form data as JSON |
| `/activity` | `startActivity(label, options)` and the list `<str-activity>` shows |
| `/signIn` | `requestSignIn(reason)`, `onSignInNeeded(listener)` |
| `/panelPosition` | Where a field's panel opens |

Every register function returns the function that removes the registration; a later registration
with the same id wins until it's removed. Built on `createRegistry` of `@stufftr/core/helpers/registry`.

## License

MIT
