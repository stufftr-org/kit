# @stufftr/plugin-identifier

Field for an external id in an `i` tag (NIP-73), such as a book's ISBN: people type `9780141036144`, the event gets `isbn:9780141036144`.

```bash
npm install @stufftr/plugin-identifier
```

## Main entry (no UI)

```ts
import { identifierPlugin } from '@stufftr/plugin-identifier';
import type { PostField } from '@stufftr/plugins/types';

const isbn: PostField = {
  id: 'isbn',
  type: 'string',
  uiPlugin: 'identifier',
  input: { prefix: 'isbn' },
  mapTo: [{ kind: 1, target: 'tag', tagName: 'i' }],
};

identifierPlugin.serializeValue?.('9780141036144', isbn); // 'isbn:9780141036144'
identifierPlugin.deserializeValue?.('isbn:9780141036144', isbn); // the same: a field's value keeps its prefix
```

`identifierPlugin` checks the value, writes it with the field's `prefix`, and reads the tag with that prefix when an event has several `i` tags.

## `/web`

```ts
import '@stufftr/plugin-identifier/web';
```

Registers the field. It has no elements of its own: the composer shows a text box.

The composer and view load it for post types with a `StrIdentifier` field once its stub is registered: `import '@stufftr/plugin-identifier/stub'` (small: it loads `/web` when needed). The CDN bundle registers it.
The `prefix` prop is in [Manifest reference](https://stufftr.org/kit/docs/reference/manifest#component-props).
