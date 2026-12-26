# @stufftr/article

NIP-23 long-form articles (kind 30023): interviews, reports, essays in Markdown, readable in other long-form clients (Habla, Yakihonne, …) as normal articles.
Comments (NIP-22), reactions and lists (bookmark sets take `a` tags to 30023) work as on any addressable post.

```bash
npm install @stufftr/article
```

## Main entry (no DOM)

```ts
import { ARTICLE_MANIFEST, articleFilter, articleCard } from '@stufftr/article';
```

| Export | Does |
| --- | --- |
| `ARTICLE_ENVELOPE`, `ARTICLE_MANIFEST` | The article manifest (`article-v1`), and its post as headless code reads it (`builtInPost`): `title`, `summary`, `image`, the Markdown text as the content, `t` topics, and `published_at`: the first publishing (the date field's `defaultNow`: empty means when you publish; an edit keeps the date it opened with). The d-tag is generated once and kept, so edits replace the article |
| `ARTICLE_KIND` | 30023 |
| `articleFilter({ authors?, topics?, limit? })` | Relay filter for articles by authors and/or topics (`#t`, lowercased); default limit 20 |
| `articleCard(event)` | What a list shows of an article: `address`, `title`, `summary?`, `image?`, `publishedAt` (`published_at`, else the version's time), `topics` |
| `isArticleAddress(address)` | Whether an address is an article's (`30023:<pubkey>:<d-tag>`) |

Write one with `StrPost` and the article post type (registered by `@stufftr/article/components`, `registerKindPostType`):

```html
<str-post mode="compose" post-type="article-v1"></str-post>
```

The text is edited with plugin-markdown's editor (visual, with a toolbar and a switch to Markdown) and shown formatted by its view (`renderMarkdown`: raw HTML is shown as text and script links aren't links, so articles from anyone are safe to show).

## `/web`

```ts
import '@stufftr/article/web';
```

Defines `<str-article>` and makes it the kind view of 30023: a post linking an article (`nostr:naddr1…`) shows it.

- `<str-article address="30023:<pubkey>:<d-tag>">`: loads the newest version and shows it with the articles' post type (`ARTICLE_ENVELOPE`, registered for kind 30023; web's `<str-post-address>`): title, image, summary, the formatted text, topics, the publishing date.
  `post-type` and `.envelope` (passed to `<str-post-address>`: another post type, or one as written, drawn when the article names it), `.relays`, `.manifestRelays` (`false`: the relays its post type names aren't used, passed to `<str-post-address>`; the dashboard component `str-article` takes it too), `thread` (the article's page: with its comments, reactions and update comments), `editable` (Edit: its author republishes it, anyone else suggests changes).
  Parts are forwarded from `<str-post>`.

## `/react`

```tsx
import { StrArticle } from '@stufftr/article/react';
```

The elements as React components: their properties are props, their events `on…` props, and each loads when it is first shown ([how](https://github.com/stufftr-org/kit/blob/main/packages/react/README.md#wrappers)).

| Component | Element | Does | Events |
| --- | --- | --- | --- |
| `StrArticle` | `<str-article>` | An article, by its `address` or `event` |  |
