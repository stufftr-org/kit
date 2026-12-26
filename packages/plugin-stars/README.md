# @stufftr/plugin-stars

Star rating field for stufftr: a number from 1 to 5, or another range, with half stars if you want.

```bash
npm install @stufftr/plugin-stars
```

## Main entry (no UI)

```ts
import { starsPlugin, starsRange } from '@stufftr/plugin-stars';
import { checkNow } from '@stufftr/plugins/checks';
import type { PostField } from '@stufftr/plugins/types';

const rating: PostField = { id: 'rating', type: 'number', uiPlugin: 'stars', mapTo: [] };

starsRange(rating); // { min: 1, max: 5 }
checkNow(starsPlugin, 4, rating)?.errors; // []
checkNow(starsPlugin, 9, rating)?.errors; // ['Rating must be between 1 and 5']
```

| Export | Does |
| --- | --- |
| `starsPlugin` | The field: checks a rating, writes it to a tag and reads it back |
| `starsRange(field?)` | The rating's range: the value schema's `minimum` and `maximum`, default 1 to 5 |

## `/web`

```ts
import '@stufftr/plugin-stars/web';

const input = document.createElement('str-stars-input');
input.addEventListener('str-value-changed', (event) => {
  console.log((event as CustomEvent<{ value: number }>).detail.value);
});
document.body.append(input);
```

- `<str-stars-input>`: `.value`, `.field`; dispatches `str-value-changed`.
- `<str-stars-view>`: `.value`, `.field`.

The composer and view load it for post types with a `StrStars` field once its stub is registered: `import '@stufftr/plugin-stars/stub'` (small: it loads `/web` when needed). The CDN bundle registers it.

## `/react`

```tsx
import { StrStarsInput } from '@stufftr/plugin-stars/react';
```

The elements as React components: their properties are props, their events `on…` props, and each loads when it is first shown ([how](https://github.com/stufftr-org/kit/blob/main/packages/react/README.md#wrappers)).

| Component | Element | Does | Events |
| --- | --- | --- | --- |
| `StrStarsInput` | `<str-stars-input>` | The input of a `StrStars` field | `onChange` |
| `StrStarsView` | `<str-stars-view>` | A `StrStars` field’s value |  |

## `StrStars` in a post type

<!-- #region manifest -->
A `StrStars` element; the value schema's `minimum` and `maximum` are the scale (default 1 to 5):

```json
"stars": {
  "type": "StrStars",
  "props": {
    "label": "Stars",
    "type": "number",
    "step": 0.5,
    "schema": { "minimum": 1, "maximum": 5 },
    "mapTo": [{ "kind": 1, "target": "tag", "tagName": "rating" }]
  },
  "children": []
}
```

A rating of 4 is published as `["rating", "4/5"]`: the value and the scale's maximum, so another app knows what 4 means.
Reading takes `4/5` and a plain `4`.
<!-- #endregion manifest -->

The props of `StrStars` (`step`, `showNumber`) are in [Manifest reference](https://stufftr.org/kit/docs/reference/manifest#component-props).
