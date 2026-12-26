# @stufftr/plugin-spec

The `spec` field (#560): a field whose value is a manifest's body, the list of its formats and specs (`[{ "format": "json-render@0.24", "spec": { "root", "elements" } }]`).
It is how the manifest that describes manifests writes a body, and it works in any post.
What a body holds: [Manifest reference](https://stufftr.org/kit/docs/reference/manifest).

```bash
npm install @stufftr/plugin-spec
```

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
| `fieldManifest(body, values?, field?)` | The manifest a body makes with the post's values, as publishing makes it (`manifestAsFar` of `@stufftr/render/manifestForm`, by the manifest form's keys the field's element gives, `formOf(field)`: its `input.form`), and the keys whose JSON doesn't parse (the check refuses them); a body alone gets a placeholder id and version |
| `checkedSpec(manifest)` | `checkManifest` with parents by address (the app's, else relays'); the last result is kept, so the input and the check share it |
| `splitIssues(issues, text)` | Issues as `{ errors, warnings }`: fatal ones are errors |
| `emptyBody()`, `isBody(value)` | A body to start from (one spec with an empty `StrSection`), and whether a value is a body |

## `/web`

```typescript
import "@stufftr/plugin-spec/web"; // or "/stub": loads when a manifest uses a spec field
```

- `<str-spec-input>`: `<str-spec-editor>` (below) on the manifest the body makes with the post's values (`.formData`): the elements as a tree, the picked element's form, and its issues; with `extends`, the inherited elements, the body written as changes.
  By its own width (`@stufftr/ui/web/width-layout`) the tree and the form stand side by side (from 60rem), stacked (from 24rem), or one at a time with tabs (`treeTab`, `elementTab`; picking an element shows its form).
  A body given from outside (loaded, or pasted in the post's JSON) is what it was opened as: components changed since then whose elements are unchanged are warnings (`str-field-issues`, so Publish asks first), with "Migrate" where a migration is registered (`migrated`, `stillOutdated`; ADR-0024, Q32 on #698).
  Each post type the body places inline (a `StrPost` inside a page, not the body's own root) gets "Publish … as its own post type": published as its own manifest (`inlineTypeToPublish`, `<page id>-<element id>`), after which the body names it by `postType` (#701); to the field's `input.relays` when set (the manifest form sets the relays its manifest is published to), else the user's.
  `.value`, `.field`, `.formData`, `.messages` (`SpecMessages` and `ManifestMessages` of `@stufftr/web/manifest-messages`); fires `str-value-changed` with the body.
  Parts: `input`, `button`, `inline-types`.
- `<str-spec-view>`: the elements as a read-only tree (`<str-tree>`), `specTreeItems(spec, label)`.
  `.value`, `.messages` (`SpecMessages`, `DEFAULT_SPEC_MESSAGES`).
  Part: `container`.

A manifest's editor is a post of the manifest form (`editManifest` of `@stufftr/web/manifest-editor`), whose body is this field.

### `<str-spec-editor>` (`@stufftr/plugin-spec/spec-editor`)

A manifest's body edited element by element (#697), from `@stufftr/plugin-spec/spec-editor` (with `DEFAULT_SPEC_EDITOR_MESSAGES`; the spec field's input is one): the elements as a tree on the left (`<str-tree>` of `@stufftr/ui/web/tree`; an element in a slot notes the slot; an element that holds others has a "+", which picks it and moves to the form that adds into it; Esc or a second click deselects), the picked element's form beside it, its name at the top with ↑ ↓ ✕ (`<str-reorder>`) in one row that stays in view while the form scrolls (part `actions`), a form to add an element of a registered type (a field plugin's too while only its stub is loaded) to the picked one (in a slot of its, with an id: by default `freeId`; a field starts with `newElementProps`: its plugin's value type and an empty `mapTo` to fill), and the picked element's props as a form from its catalog contract: a `<str-render>` of `propsForm`'s post, drawn with the field plugins, kept while it's typed into; the props it leaves out, and `visible`, `repeat` and `on`, as JSON.
A value that doesn't parse stays in its control with the parser's message and changes nothing.
Issues are shown at their element (a count in the tree, whose hover text and screen-reader text are the issues; the list in its form), the others below the tree, each as `issueText` says it with its pointer after it.

Properties: `manifest` (as written), `parent` (the merged parents of its `extends`: elements are marked inherited, changed or added, and what's written is `ownChanges`), `issues` (from `checkManifest`), `issueText`, `catalog` (default the registered one), `messages` (`DEFAULT_SPEC_EDITOR_MESSAGES`).
It fires `str-spec-change` (`{ manifest }`, the envelope as written) after each change.
The renderer's body is edited; other bodies are kept.
Parts: `container`, `tree`, `button`, `input`, `error`, `actions`.

## `/react`

```tsx
import { StrSpecInput } from '@stufftr/plugin-spec/react';
```

The elements as React components: their properties are props, their events `on…` props, and each loads when it is first shown ([how](https://github.com/stufftr-org/kit/blob/main/packages/react/README.md#wrappers)).

| Component | Element | Does | Events |
| --- | --- | --- | --- |
| `StrSpecInput` | `<str-spec-input>` | The input of a `StrSpec` field | `onChange`, `onIssues` |
| `StrSpecView` | `<str-spec-view>` | The spec, read only |  |
| `StrSpecEditor` | `<str-spec-editor>` | Edits a json-render spec | `onSpecChange` |
