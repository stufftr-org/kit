# @stufftr/plugin-spec

The `spec` field (#560): a field whose value is a manifest's body, the list of its formats and specs (`[{ "format": "json-render@0.24", "spec": { "root", "elements" } }]`).
It is how the manifest that describes manifests writes a body, and it works in any post.
What a body holds: [MANIFEST.md](../../MANIFEST.md).

## Without a UI

```typescript
import { specPlugin } from "@stufftr/plugin-spec";
import { registerField } from "@stufftr/plugins/fields";

registerField(specPlugin); // the body's shape, and its check
```

| Export | Description |
| ------ | ----------- |
| `specPlugin` | The field: its `check` takes a list of formats with specs (else an error) and loads the manifest the body makes with the post's other values and checks it against the registered components (`checkManifest` of `@stufftr/render`): fatal issues are errors that block publishing, the others are warnings |
| `specCheck(text?)` | That check, with issues read by `text` (default: the issue's detail and where) |
| `specEnvelope(body, values?, field?)` | The manifest a body makes with the post's values (`id`, `version`, `metadata`, `extends`, …; the field's own key left out), else a placeholder id and version |
| `checkedSpec(manifest)` | `checkManifest` with parents by address (the app's, else relays'); the last result is kept, so the input and the check share it |
| `splitIssues(issues, text)` | Issues as `{ errors, warnings }`: fatal ones are errors |
| `emptyBody()`, `isBody(value)` | A body to start from (one spec with an empty `StrSection`), and whether a value is a body |

## `/web`

```typescript
import "@stufftr/plugin-spec/web"; // or "/stub": loads when a manifest uses a spec field
```

- `<str-spec-input>`: `<str-spec-editor>` of `@stufftr/web` on the manifest the body makes with the post's values (`.formData`): the elements as a tree, the picked element's form, and its issues; with `extends`, the inherited elements, the body written as changes.
  `.value`, `.field`, `.formData`; fires `str-value-changed` with the body.
  Its issues read with the dashboard composer's texts (`DEFAULT_DASHBOARD_COMPOSER_MESSAGES.issue`).
  Part: `input`.
- `<str-spec-view>`: the elements as a read-only tree (`<str-tree>`), `specTreeItems(spec, label)`.
  `.value`, `.messages` (`SpecMessages`, `DEFAULT_SPEC_MESSAGES`).
  Part: `container`.

The spec editor stays in `@stufftr/web` while the dashboard composer uses it too (#560 step 7 moves the composer onto these parts).
