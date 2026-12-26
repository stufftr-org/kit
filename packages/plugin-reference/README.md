# @stufftr/plugin-reference

Links and references field for stufftr: web addresses as `r` tags, and `nostr:` links to people and posts as `p`, `q` and `a` tags.
Links in the post's text are added by themselves.

```bash
npm install @stufftr/plugin-reference
```

## Main entry (no UI)

```ts
import { normalizeExternalUrl, referenceTag, urlToAdd } from '@stufftr/plugin-reference';

referenceTag('https://example.com/article'); // ['r', 'https://example.com/article']
normalizeExternalUrl('HTTPS://Example.com:443/a'); // 'https://example.com/a'
urlToAdd('https://example.com/a', ['https://example.com/a']); // undefined: it's in the list
```

| Export | Does |
| --- | --- |
| `referenceTag(item)` | The tag of a URL or a `nostr:` link; undefined if it is neither |
| `normalizeExternalUrl(url)` | A URL in one spelling |
| `urlToAdd(draft, items)` | The URL a typed text adds to a list; undefined if it isn't one or is there already |
| `referenceList(raw)` | A field's value as a list, also from the older JSON values |
| `referencePlugin`, `referenceActions`, `referencesFromText` | The field, and its action that adds the text's links |

## `/web`

```ts
import '@stufftr/plugin-reference/web';

const view = document.createElement('str-reference-view');
Object.assign(view, { value: ['https://example.com/article'] });
document.body.append(view);
```

- `<str-reference-input>`: `.value` (a list of URLs and `nostr:` links), `.field`, `.messages`; dispatches `str-value-changed`.
- `<str-reference-view>`: `.value`.

The composer and view load it for post types with a `StrReference` field once its stub is registered: `import '@stufftr/plugin-reference/stub'` (small: it loads `/web` when needed). The CDN bundle registers it. So does `@stufftr/web`.
The `urlDedupeMode` prop is in [Manifest reference](https://stufftr.org/kit/docs/reference/manifest#component-props).

## `/react`

```tsx
import { StrReferenceInput } from '@stufftr/plugin-reference/react';
```

The elements as React components: their properties are props, their events `on…` props, and each loads when it is first shown ([how](https://github.com/stufftr-org/kit/blob/main/packages/react/README.md#wrappers)).

| Component | Element | Does | Events |
| --- | --- | --- | --- |
| `StrReferenceInput` | `<str-reference-input>` | The input of a `StrReference` field | `onChange` |
| `StrReferenceView` | `<str-reference-view>` | A `StrReference` field’s value |  |
