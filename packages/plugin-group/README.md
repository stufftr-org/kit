# @stufftr/plugin-group

Groups in manifests: a field made of fields, once (`object`) or as a list of rows (`object[]`), e.g.
a line-up with a band and a start time per row. What a manifest writes and how it is stored (JSON, a
table in the text, tags): [Manifest reference, Groups](https://stufftr.org/kit/docs/reference/manifest#groups).

```bash
npm install @stufftr/plugin-group
```

## Without a UI

```typescript
import { groupPlugin } from "@stufftr/plugin-group";
import { registerField } from "@stufftr/plugins/fields";

registerField(groupPlugin); // validation and the JSON Schema of the rows
```

| Export                                           | Description                                                        |
| ------------------------------------------------ | ------------------------------------------------------------------ |
| `groupPlugin`                                    | The field's data: checks each row with its fields' plugins         |
| `groupResolveAction`                             | Rows read from JSON (an AI's answer), resolved by their fields' plugins |
| `newRow`, `shownRows`, `canAddRow`, `moved`, `valueOfRows` | What an input's buttons do, for your own UI (whether a group repeats: `isRepeating` of `@stufftr/manifest/groupFields`) |

## `/web`

```typescript
import "@stufftr/plugin-group/web"; // or "/stub": loads when a manifest uses a group
```

- `<str-group-input>`: a form per row (`<str-post-fields>` of `@stufftr/web`) with Move up, Move down,
  Remove, and Add until `maxItems`. `.value`, `.field`, `.formData`, `.activeKinds`, `.pubkey`,
  `.messages` (`GroupMessages`, `DEFAULT_GROUP_MESSAGES`); fires `str-value-changed`, and `str-field-issues` with the issues of all the fields in its rows together (each input's latest, so one row clearing its own doesn't clear another's). Parts:
  `container`, `card`, `header`, `button`, and those of the fields inside.
- `<str-group-view>`: a table for `object[]` (it scrolls sideways when narrow), label and value for
  `object`; each value in its field's own view. Part: `list`.

## `/react`

```tsx
import { StrGroupInput } from '@stufftr/plugin-group/react';
```

The elements as React components: their properties are props, their events `on…` props, and each loads when it is first shown ([how](https://github.com/stufftr-org/kit/blob/main/packages/react/README.md#wrappers)).

| Component | Element | Does | Events |
| --- | --- | --- | --- |
| `StrGroupInput` | `<str-group-input>` | The input of a `StrGroup` field | `onChange` |
| `StrGroupView` | `<str-group-view>` | A `StrGroup` field’s value |  |
