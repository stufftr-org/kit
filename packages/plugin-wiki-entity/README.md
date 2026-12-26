# @stufftr/plugin-wiki-entity

Field that links a post to wiki pages (NIP-54) of things: the beer a review is about, the performers of a gig.
People search for a page and pick it, or create it with the post.
The pages themselves are [`@stufftr/wiki`](../wiki/README.md)'s.

```bash
npm install @stufftr/plugin-wiki-entity
```

## Main entry (no UI)

```ts
import { createTarget, searchEntities } from '@stufftr/plugin-wiki-entity';

createTarget('Pilsner Urquell', [], { prefix: '', suffix: '-beer' }); // { dTag: 'pilsner-urquell-beer', exists: false }

const found = await searchEntities('pilsner', { relays: ['wss://relay.example.com'] });
found.map(({ event, versions }) => [event.tags, versions]);
```

| Export | Does |
| --- | --- |
| `searchEntities(query, { entityManifest?, relays? })` | Pages by title, only of one type with `entityManifest` |
| `resolveEntities(items, config?)` | Pages of things given by name and links, e.g. performers read from a text |
| `createTarget(name, dTags, affixes)` | The address (`d` tag) a new page would get, and whether it is taken |
| `createEntityPage(value, field, publish)` | Creates the page of a picked entity that has none yet, with your `publish` |
| `setEntityPageHref(href)` | Where your app shows a page, so posts link there |
| `wikiEntityPickerPlugin`, `wikiEntityActions` | The field (its id is `entity`) and its actions |

## `/web`

```ts
import '@stufftr/plugin-wiki-entity/web';

const picker = document.createElement('str-entity');
picker.addEventListener('str-value-changed', (event) => {
  console.log((event as CustomEvent).detail.value);
});
document.body.append(picker);
```

- `<str-entity>`: the picker. `.value`, `.field`, `.messages`; dispatches `str-value-changed`, and `wiki-entity-create` when someone wants a new page (`preventDefault()` to show your own form).
- `<str-wiki-entity-view>`: the linked pages of a post. `.value`, `.field`, `.messages`.

The composer and view load it for post types with a `StrEntity` field once its stub is registered: `import '@stufftr/plugin-wiki-entity/stub'` (small: it loads `/web` when needed). The CDN bundle registers it.
The props of `StrEntity` (`entityManifest`, `relays`, …) are in [Manifest reference](https://stufftr.org/kit/docs/reference/manifest#component-props).

## `/react`

```tsx
import { StrEntity } from '@stufftr/plugin-wiki-entity/react';
```

The elements as React components: their properties are props, their events `on…` props, and each loads when it is first shown ([how](https://github.com/stufftr-org/kit/blob/main/packages/react/README.md#wrappers)).

| Component | Element | Does | Events |
| --- | --- | --- | --- |
| `StrEntity` | `<str-entity>` | Picks a wiki page, or makes one | `onChange`, `onCreate` |
| `StrWikiEntityView` | `<str-wiki-entity-view>` | A picked wiki page |  |
