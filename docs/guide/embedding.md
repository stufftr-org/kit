# Embedding

Any component can go into another website as a snippet to paste, or become a one-page site of its own with a link preview.

## From a post's menu

With the CDN bundle (or `@stufftr/embed/web` imported at app start), every post's "⋯" menu has **Embed / Share**: a form for the component's options, a live preview, the snippet to copy, and a button that puts the page online as an nsite.
`no-embed` on the component, or on anything around it, leaves it out.

## In code

```ts
import { buildEmbed, buildPage } from "@stufftr/embed";

const snippet = buildEmbed({ component: "agenda", attributes: { days: "7" } });
const files = buildPage({ component: "feed", attributes: {} }, { title: "News" });
```

- `buildEmbed` gives the HTML to paste; `component` is one of `feed`, `item`, `composer`, `agenda`, `event`, `article`, `wiki`, `list`, `chat`.
  Values are escaped and event handlers (`onclick`) refused.
  With `signIn`, the snippet adds a sign-in and asks for the permissions the component needs.
- `buildPage` gives a page's files: put them online with [`deploySite`](/guide/deploying.md#as-a-site-on-nostr-nsite).
  The same options make the same files, so a page someone already put online is reused.
- `embedForEvent(event)` gives the component and attributes that show an event.

Snippets load the newest kit from the CDN.
The [embed README](https://github.com/stufftr-org/kit/blob/main/packages/embed/README.md) has every option.
