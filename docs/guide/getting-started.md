# Getting started

The easiest page with the kit is one HTML file: sign-in, a post form and a feed.
It is the repository's [basic example](https://github.com/stufftr-org/kit/tree/main/examples/basic), shown here as it is:

<<< @/../examples/basic/index.html

- `<str-post>` with no post type composes a kind 1 note; with `post-type` (a manifest's address) it composes that type.
- `<str-post-feed>` reads notes from relays; `authors`, `kinds`, `tags` and `limit` choose which.
- The components sign with any signer that installs `window.nostr`: a NIP-07 extension, a NIP-46 bunker, or a sign-in widget such as nostr-shard-signer's script used here.

## Without a bundler

The example imports `@stufftr/web` from the repository.
On any page, load the CDN bundle instead, with every component and field of the kit:

```html
<script type="module" src="https://stufftr-org.github.io/kit/stufftr.js"></script>
```

Or the [split build](https://github.com/stufftr-org/kit/blob/main/packages/cdn/README.md#split-build-smaller-pages-esm) for smaller pages, as the [component pages](/components/) do.

## From npm

```bash
npm install @stufftr/web
```

```ts
import '@stufftr/web';
```

React and Next.js: [`@stufftr/react`](https://github.com/stufftr-org/kit/blob/main/packages/react/README.md) and the [React](https://github.com/stufftr-org/kit/tree/main/examples/react-demo) and [Next.js](https://github.com/stufftr-org/kit/tree/main/examples/nextjs-demo) examples.

## Next

- [Components](/components/): every component a manifest can place, with a live example and its props
- Post types and pages as data: [MANIFEST.md](https://github.com/stufftr-org/kit/blob/main/MANIFEST.md), and the [whole format as one JSON Schema](https://stufftr-org.github.io/kit/manifest.schema.json)
- Plugins of your own: [PLUGINS.md](https://github.com/stufftr-org/kit/blob/main/PLUGINS.md)
