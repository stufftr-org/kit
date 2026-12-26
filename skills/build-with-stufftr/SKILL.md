---
name: build-with-stufftr
description: Build web pages and apps on Nostr with the stufftr kit (stufftr.org/kit) - post forms, feeds, reviews and other post types, agendas, wikis, maps, chats, whole pages from JSON - with one script tag or with React. Use when someone wants Nostr posts, events, reviews, chat or a community page on a site, mentions stufftr or `str-` elements, or asks for a stufftr manifest.
---

# Build with stufftr

stufftr is a set of Web Components (and React components) for Nostr.
A **manifest** is JSON that describes a post type (a form and the events it publishes) or a page of components; the components draw it, so most work needs little code or none.

Every docs page is also plain Markdown: read the ones linked here with `curl` before writing, and don't guess names of components, props or events.

## 1. Choose the smallest thing that does the job

| They want | Make | Read |
|---|---|---|
| One thing on a site they have (a feed, a form, an agenda) | A snippet: the script line and one element | [posts and feeds](https://stufftr.org/kit/docs/guide/posts.md), [wikis, calendars, lists and maps](https://stufftr.org/kit/docs/guide/domains.md), [embedding](https://stufftr.org/kit/docs/guide/embedding.md) |
| A kind of post of their own (a review, a recipe, a place) | A post type: a manifest whose root is `StrPost` | [post types and pages](https://stufftr.org/kit/docs/guide/post-types.md), [fields](https://stufftr.org/kit/docs/guide/fields.md) |
| A page with several parts (agenda beside a feed, tabs, a map) | A page: a manifest whose root is a layout, drawn by `<str-dashboard>` | [post types and pages](https://stufftr.org/kit/docs/guide/post-types.md) |
| An app with its own logic or in React | npm packages | [React and Next.js](https://stufftr.org/kit/docs/guide/react.md), [getting started](https://stufftr.org/kit/docs/guide/getting-started.md) |
| Their own design from scratch | The logic without our UI | [your own UI](https://stufftr.org/kit/docs/guide/headless.md) |

They would rather click than have code: the [manifest creator](https://stufftr.org/kit/manifest-creator/).

## 2. Load it

One file with everything:

```html
<link rel="stylesheet" href="https://stufftr.org/kit/ui.css" />
<script type="module" src="https://stufftr.org/kit/stufftr.js"></script>
```

To call functions, import them from the same file in a module script: `import { fetchEvents } from 'https://stufftr.org/kit/stufftr.js'`.
Smaller pages use the [split build](https://github.com/stufftr-org/kit/blob/main/packages/cdn/README.md#split-build-smaller-pages-esm) instead; never both on one page, as elements would be defined twice.

From npm: `npm install @stufftr/react` (or `@stufftr/web`), and a package per field or part used ([packages](https://stufftr.org/kit/docs/reference/packages.md)).
If npm answers 404, the first release isn't out yet: say so, and use the script line.

## 3. The components used most

| Element | In React (`@stufftr/react`) | In a manifest | Does |
|---|---|---|---|
| `<str-post mode="compose">` | `StrPost` | `StrPost` | A form; without a post type, a short note (kind 1) |
| `<str-post mode="view">` | `StrPost` | `StrPost` | Shows a post by its `address` |
| `<str-post-feed>` | `NostrPostFeed` | `StrFeed` | Posts from relays, by kind, author, tag |
| `<str-calendar-agenda>` | | `StrAgenda` | Calendar events by day |
| `<str-map>` | `StrMap` (`@stufftr/map/react`) | `StrMap` | Places on a map |
| `<str-chat-panel>` | `NostrChatPanel` (`@stufftr/chat/react`) | `StrChatPanel` | Private chats, groups, channels |
| `<str-dashboard>` | `StrDashboard` | `StrDashboard` | Draws a page's manifest |

All others, by group, with a link to each: [llms.txt](https://stufftr.org/kit/docs/llms.txt).
Each has a page with its props, slots, events and an example manifest at `https://stufftr.org/kit/docs/components/<Type>.md`, e.g. [StrAgenda](https://stufftr.org/kit/docs/components/StrAgenda.md).
These pages are made from the components' code on every release.

## 4. Write a manifest

1. Read the page of **every** component you place. Copy its example and change it.
2. Put the spec in the envelope:

   ```json
   {
     "$schema": "stufftr:manifest@0.1.0",
     "id": "my-review-v1",
     "version": "1.0.0",
     "metadata": { "name": "Review", "description": "What it is for, in a sentence" },
     "body": [{ "format": "json-render@0.24", "spec": { "root": "post", "elements": {} } }]
   }
   ```

3. `elements` is flat: each has an id, `type`, `props` and `children` (a list of ids). An element's id in a post type is its field's id.
4. In a post type every field says where its value goes with `mapTo`: the content or a tag of a kind that is in the post's `publishFormats`.
5. Rarer things (showing and hiding, rules, actions, extending another manifest, state shared by parts of a page) are in the [manifest reference](https://stufftr.org/kit/docs/reference/manifest.md).

Draw it by setting it on the element, a post type on `<str-post mode="compose">`, a page on `<str-dashboard>`:

```html
<str-dashboard id="page"></str-dashboard>
<script type="module">
  import 'https://stufftr.org/kit/stufftr.js';
  document.getElementById('page').manifest = await (await fetch('./page.json')).json();
</script>
```

## 5. Check it, always

A wrong prop is not an error on the page: that part is only missing. So check every manifest before you hand it over.

- **Fully**, in a page opened in a browser (headless works). `issues` must have no `error`; read the warnings too:

  ```html
  <pre id="issues">checking</pre>
  <script type="module">
    import 'https://stufftr.org/kit/split/base.js';
    import { checkManifest } from 'https://stufftr.org/kit/split/dashboard-editor.js';
    const manifest = await (await fetch('./page.json')).json();
    const { issues } = await checkManifest(manifest);
    document.getElementById('issues').textContent = JSON.stringify(issues, null, 2);
  </script>
  ```

- **The shape only**, without a browser: any JSON Schema validator (draft 2020-12) with [manifest.schema.json](https://stufftr.org/kit/manifest.schema.json).

Then open the real page and look: every part is there, the form shows its fields, nothing is in the console.

## 6. Signing, testing, privacy

- Reading needs no sign-in. To publish, the page needs `window.nostr`: a browser extension, or a sign-in widget's script tag ([sign-in](https://stufftr.org/kit/docs/guide/sign-in.md)). Never ask for or store someone's secret key (`nsec`).
- **Test without publishing:** `setDryRun(true)` from the kit signs and shows events but sends nothing. Use it while you build, and tell the person how to turn it off.
- What is published is public, and deleting is only a request to relays. `visible` hides a field from view, not from the event.
- An empty feed is often the filter: widen `kinds`, `tags` or the days before you call it broken.

## 7. Looks

Every component takes its colours, font and roundness from CSS variables, `--str-*`; a `dark` class on `<html>` gives the dark theme.
Set a few on `:root` rather than styling the insides: [styling](https://stufftr.org/kit/docs/guide/styling.md).
Buttons, inputs and cards of the page around them can use the same classes (`str-button str-filled`, `str-input`, `str-card`), with `class="str-app"` on `<body>`.

Something fails: [errors and fixes](https://stufftr.org/kit/docs/guide/errors.md).
