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
<script type="module" src="https://stufftr.org/kit/stufftr.js"></script>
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
- [Posts and feeds](/guide/posts), [post types and pages](/guide/post-types) and their [fields](/guide/fields); the [manifest reference](/reference/manifest), and the [whole format as one JSON Schema](https://stufftr.org/kit/manifest.schema.json) to check a manifest against
- [Plugins](/guide/plugins) of your own

## With an AI agent

Give your agent the skill [build-with-stufftr](https://stufftr.org/kit/docs/skills/build-with-stufftr/SKILL.md): what to choose, how to load it, how to write a manifest and check it.
For Claude Code, in your project's folder:

```bash
curl -fsSL --create-dirs -o .claude/skills/build-with-stufftr/SKILL.md \
  https://stufftr.org/kit/docs/skills/build-with-stufftr/SKILL.md
```

Any other agent can read the same file, or [llms.txt](/llms.txt) (an index of these docs) and [llms-full.txt](/llms-full.txt) (all of them as one text).
Every page here is also plain Markdown: add `.md` to its address.
