# Getting started

One script tag and an element are enough: a form for a note, and a feed, on any HTML page.

<!--@include: ../index.md#snippet-->

- `<str-post>` with no post type composes a kind 1 note; with `post-type` (a manifest's address) it composes that type.
- `<str-post-feed>` reads notes from relays; `authors`, `kinds`, `tags` and `limit` choose which.
- The components sign with any signer that installs `window.nostr`: a NIP-07 extension, a NIP-46 bunker, or a sign-in widget ([Sign-in](/guide/sign-in)).

The file has every component and field of the kit; for smaller pages it comes [in parts](/reference/cdn#split-build-smaller-pages-esm) too, as the [component pages](/components/) load it.

## What do you want to do?

| You want to | Go to |
| --- | --- |
| Make a form or a whole view without code | [Manifest creator](https://stufftr.org/kit/manifest-creator/), or [ask an AI](/guide/with-ai) |
| Understand manifests and write one | [Post types and other manifests](/guide/post-types), then [fields](/guide/fields) |
| Find a component, with a live example to copy | [Components](/components/) |
| Put posts, a calendar, a wiki, a map or a chat on a page | [Posts and feeds](/guide/posts), [wikis, calendars and more](/guide/domains), [chat](/guide/chat) |
| Give it your look | [Styling](/guide/styling) |
| Put it online | [Putting it online](/guide/deploying), or [embed one component](/guide/embedding) |
| Use it in React, or with your own UI | [React and Next.js](/guide/react), [your own UI](/guide/headless) |
| Look up a key of a manifest | [Manifest reference](/reference/manifest), or the [JSON Schema](https://stufftr.org/kit/manifest.schema.json) |

## In a project with a bundler

```bash
npm install @stufftr/web
```

```ts
import '@stufftr/web';
```

The packages aren't on npm yet: [In your own project](/guide/quickstart) shows how to use them from the repository, and which one you need.

React and Next.js: [`@stufftr/react`](https://github.com/stufftr-org/kit/blob/main/packages/react/README.md) and the [React](https://github.com/stufftr-org/kit/tree/main/examples/react-demo) and [Next.js](https://github.com/stufftr-org/kit/tree/main/examples/nextjs-demo) examples.

## A whole example

The repository's [basic example](https://github.com/stufftr-org/kit/tree/main/examples/basic), with a sign-in widget, shown here as it is.
It imports the packages from the repository, where a page of yours loads the script above:

<<< @/../examples/basic/index.html
