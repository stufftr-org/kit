# @stufftr/embed

<!-- #region main -->
Any stufftr component as a snippet to paste into a website, or as a one-page site with a link
preview (put online with [@stufftr/nsite](https://github.com/stufftr-org/kit/blob/main/packages/nsite/README.md)).

```bash
npm install @stufftr/embed
```

```ts
import { buildEmbed, buildPage } from '@stufftr/embed';

const snippet = buildEmbed({ component: 'agenda', attributes: { days: '7' } });
const files = buildPage({ component: 'feed', attributes: {} }, { title: 'News' });
```

- `buildEmbed({ component, attributes, signIn?, offline?, sync?, cdn? })`: a `Result` with the HTML (`cdn` must be an `http(s)` address).
  `component` is an id of `EMBED_COMPONENTS` (`feed`, `item`, `composer`, `agenda`, `event`,
  `article`, `wiki`, `list`, `chat`). Values are escaped; event handlers (`onclick`) are refused.
  With `signIn`, the signer's script tag declares the permission groups the component uses
  (`data-permissions`), so nostr-shard-signer asks them together with its first question.
- `embedPermissions(options)`: those groups (`posting`, `uploads`, `lists`, `chats`, `marmot`,
  `sync`); empty without `signIn`.
- `buildPage(embed, { title, description?, image?, preview?, source?, openIn?, installable? })`: a
  `Result` with the page's files. The same options make the same files, so a page someone already
  put online can be reused.
- `embedForEvent(event)`: the component and attributes that show an event; `eventPreview(event)`:
  its title, text and picture.
- `optionsManifest`, `optionsToAttributes`, `attributesToOptions`, `parseAttributes`: attributes as a
  form's values and back, for your own UI.
- Snippets load the newest stufftr build from `DEFAULT_CDN`.
<!-- #endregion main -->

## `/web`

<!-- #region web -->
Importing `@stufftr/embed/web` at app start adds "Embed / Share" to posts' "⋯" menu (the CDN
bundle does it by itself); `no-embed` on the
component, or on anything around it, leaves it out.

- `loadEmbed()`: loads `<str-post-embed>`, to place it yourself. `.event` starts from an event
  (its component is used while it is set; `component` itself isn't changed), `component` from a
  component, `.initial` gives starting attributes, `preview` shows it live. The form comes from the
  attributes each component declares; others can be typed as text. A deployment's result shows
  until the form changes.
- `messages` overrides `DEFAULT_EMBED_MESSAGES`. Parts: `container`, `content`, `input`, `label`,
  `button`, `primary`, `hint`, `error`.
<!-- #endregion web -->

## `/react`

```tsx
import { StrPostEmbed } from '@stufftr/embed/react';
```

The elements as React components: their properties are props, their events `on…` props, and each loads when it is first shown ([how](https://github.com/stufftr-org/kit/blob/main/packages/react/README.md#wrappers)).

| Component | Element | Does | Events |
| --- | --- | --- | --- |
| `StrPostEmbed` | `<str-post-embed>` | The snippet, link and preview to put a component on another page |  |
