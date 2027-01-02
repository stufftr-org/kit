---
name: build-with-stufftr
description: Build web pages and apps on Nostr with the stufftr kit (stufftr.org/kit) - post forms, feeds, reviews and other post types, agendas, wikis, maps, chats, whole pages from JSON - with one script tag or with React. Use when someone wants Nostr posts, events, reviews, chat or a community page on a site, mentions stufftr or `str-` elements, or asks for a stufftr manifest.
---

# Build with stufftr

stufftr is a set of Web Components (and React components) for Nostr.
A **manifest** is JSON that describes a post type (a form and the events it publishes) or components put together; the components draw it, so most work needs little code or none.

Every docs page is also plain Markdown: read the ones linked here with `curl` before writing, and don't guess names of components, props or events.

## 1. Choose the smallest thing that does the job

| They want | Make | Read |
|---|---|---|
| One thing on a site they have (a feed, a form, an agenda) | A snippet: the script line and one element | [posts and feeds](https://stufftr.org/kit/docs/guide/posts.md), [wikis, calendars, lists and maps](https://stufftr.org/kit/docs/guide/domains.md), [embedding](https://stufftr.org/kit/docs/guide/embedding.md) |
| A kind of post of their own (a review, a recipe, a place) | A post type: a manifest whose root is `StrPost` | [post types and other manifests](https://stufftr.org/kit/docs/guide/post-types.md), [fields](https://stufftr.org/kit/docs/guide/fields.md) |
| Several parts together (agenda beside a feed, tabs, a map) | A manifest whose root is a layout, drawn by `<str-dashboard>` | [post types and other manifests](https://stufftr.org/kit/docs/guide/post-types.md) |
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

From npm: `npm install @stufftr/react` (or `@stufftr/web`), and every package you import from: `@stufftr/ui` for `import '@stufftr/ui/ui.css'`, and one per field or part used ([packages](https://stufftr.org/kit/docs/reference/packages.md)).
A field needs its stub imported once, e.g. `import '@stufftr/plugin-stars/stub'`; the one-file script has them all.
If npm answers 404, the first release isn't out yet: say so, and use the script line.

## 3. The components used most

| Element | In React (`@stufftr/react`) | In a manifest | Does |
|---|---|---|---|
| `<str-post mode="compose">` | `StrPost` | `StrPost` | A form; without a post type, a short note (kind 1) |
| `<str-post mode="view">` | `StrPost` | `StrPost` | Shows a post by its `address` |
| `<str-post-feed>` | `NostrPostFeed` | `StrFeed` | Posts from relays, by kind, author, tag |
| `<str-calendar-agenda>` | `StrAgenda` (`@stufftr/calendar/react`) | `StrAgenda` | Calendar events by day |
| `<str-map>` | `StrMap` (`@stufftr/map/react`) | `StrMap` | Places on a map |
| `<str-chat-panel>` | `StrChatPanel` (`@stufftr/chat/react`) | `StrChatPanel` | Private chats, groups, channels |
| `<str-ask-to-join>` | `StrAskToJoin` (`@stufftr/chat/react`) | `StrAskToJoin` | "Ask to join" a group, on a public page |
| `<str-dashboard>` | `StrDashboard` | `StrDashboard` | Draws a manifest |

Can you fetch only one file? [reference.md](https://stufftr.org/kit/docs/skills/build-with-stufftr/reference.md) is this skill, the guides to manifests, fields and styling, and every component with its props.

All others, by group, with a link to each: [llms.txt](https://stufftr.org/kit/docs/llms.txt).
Each has a page with its props, slots, events and an example manifest at `https://stufftr.org/kit/docs/components/<Type>.md`, e.g. [StrAgenda](https://stufftr.org/kit/docs/components/StrAgenda.md).
These pages are made from the components' code on every release.

## 4. Write a manifest

Start from a whole one that works and change it:

- [page.json](https://stufftr.org/kit/docs/skills/build-with-stufftr/examples/page.json): an agenda beside a feed
- [notes.json](https://stufftr.org/kit/docs/skills/build-with-stufftr/examples/notes.json): notes of people the reader follows, by topic and of everyone, with a button to write one
- [review.json](https://stufftr.org/kit/docs/skills/build-with-stufftr/examples/review.json): a review with stars, photos, tags and a question asked only after another answer

Then:

1. Read the page of **every** component you place; its example shows its props in use.
2. `elements` is flat: each has an id, `type`, `props` and `children` (a list of ids). `root` names the first one. In a post type an element's id is its field's id.
3. In a post type the root is a `StrPost`, `publishFormats` lists the kinds it publishes, and every field says where its value goes with `mapTo`: the content or a tag of one of those kinds.
4. Keep the kind the content fits. Text for people is kind 1, so every Nostr app shows it.
5. Everything else (rules, actions, extending another manifest, state shared by its parts) is in the [manifest reference](https://stufftr.org/kit/docs/reference/manifest.md).

Draw a post type on `<str-post mode="compose">`, any other manifest on `<str-dashboard>`, both through `manifest`:

```html
<str-post id="form" mode="compose"></str-post>
<script type="module">
  import 'https://stufftr.org/kit/stufftr.js';
  document.getElementById('form').manifest = await (await fetch('./review.json')).json();
</script>
```

What people ask for most:

- **Readable in other Nostr apps.** They show the content of a kind 1 post, not its tags. Put such values in a `StrGroup` with `"target": "table"`: it writes a small table under the text. The columns are the fields' ids, so choose readable ids. Give a required group `"required": true` itself, not only its fields.
- **A form beside other parts.** Put a `StrPost` with the fields as its children in the manifest, e.g. in a `StrSection` of its tabs, or behind a button with a `StrDialogButton` around it. A feed in the same manifest shows its posts with `"manifests": ["<the page's id>#<the StrPost's element id>"]`, and loads again after one is published. The form can also be a manifest of its own, which the `StrPost` names in `postType`.
- **Photos in the text.** `StrMedia` with `"attachTo": "<the text field's id>"` puts each link in the text, as every app expects.
- **Ask B only if A.** B gets `"visible": { "$state": "/post/<A>" }`. For a number compare it: `"visible": { "$state": "/post/stars", "lte": 2 }` (also `eq`, `neq`, `lt`, `gt`, `gte`; hidden while there's no answer). A hidden field still publishes its value, so A clears it on change with `setState`, as `wifi` does in review.json. `visible` doesn't work on the fields inside a `StrGroup`.
- **Two parts side by side.** `StrGrid` puts its children in columns and stacks them on a phone; columns are at least 16rem wide, so give a page with two of them a `max-width` of about 48rem. `StrSplit` stays side by side on a phone too.
- **Only one place.** Events carry a geohash in `g`: filter with `"place": { "near": "u2fkb", "names": ["Prague", "Praha"] }`: 25 km around the geohash, and events without coordinates that name it.
- **Only people the reader follows.** `"filters": [{ "authors": { "$list": { "$template": "3:${/host/user/pubkey}:" } } }]` on a list. Several filters mean any of them, several keys in one filter mean all. Signed out it is empty: say so with a `StrNotice` that has `"visible": { "$state": "/host/signedIn", "not": true }`.
- **A filter the reader picks.** Keep it in the page's `state` and bind both sides: `"value": { "$bindState": "/topics" }` on a `StrCombo` (or `StrTabs`, `StrSelect`; `StrSegmented` where one of a few is always chosen, e.g. an agenda's `view`), `"filters": [{ "#t": { "$state": "/topics" } }]` on the list. A list without `authors`, `tags` or the like shows everyone's posts; "+ Filter" above it is only for the reader to add one. notes.json has both.
- **A filter the reader can't remove.** `lockFilters`. The filters still show above the list.

## 5. Check it, always

A wrong prop is not an error on the page: that part is only missing. So check every manifest before you hand it over.

- **Fully**, in a page of its own opened in a browser (headless works):

  ```html
  <pre id="issues">checking</pre>
  <script type="module">
    import { checkManifest } from 'https://stufftr.org/kit/stufftr.js';
    const { issues } = await checkManifest(await (await fetch('./page.json')).json());
    document.getElementById('issues').textContent = JSON.stringify(issues, null, 2);
  </script>
  ```

  Each issue has a `severity`. `fatal`, `event` and `presentation` must all be gone; `presentation` is where a misspelled prop or component shows up.
  A `warning` can stay when you mean it: `standard-tag` only says that a tag of your own, such as `rating`, isn't in the Nostr standard.
- **The shape only**, without a browser: any JSON Schema validator (draft 2020-12) with [manifest.schema.json](https://stufftr.org/kit/manifest.schema.json).

Then go through what the person asked for, one by one, and find the prop that does it: a list described as "people you follow" without `authors` passes every check and shows everyone.
Then open the real page and look: every part is there, the form shows its fields, and the console has nothing but relays that don't answer.
Publish once in test mode and read the event: is every value where you meant it?

## 6. Show a draft in the chat

When the person wants to see it first, and you can show them a web page (in Claude: an artifact), show them the draft before you put it anywhere.
Such a page usually can't load scripts from stufftr.org or connect to relays, so it brings its own files:

1. Put four files in one folder: [draft.html](https://stufftr.org/kit/docs/skills/build-with-stufftr/examples/draft.html) as `index.html`, your manifest as `manifest.json`, the components, and `stufftr.md`, from which whoever changes the page later learns the kit:

   ```bash
   curl -fsSL -o index.html https://stufftr.org/kit/docs/skills/build-with-stufftr/examples/draft.html
   curl -fsSL -o stufftr.js https://stufftr.org/kit/stufftr.js
   curl -fsSL -o stufftr.md https://stufftr.org/kit/docs/skills/build-with-stufftr/reference.md
   ```

2. Change `samples` in `index.html` to made-up events with the kinds and tags your manifest asks for, and the page's `<title>`. The page draws a post type or a page, in test mode.
3. Open it in a browser from a local web server (a module script doesn't load from `file:`), check it as in step 5, then show all four files together. Keep the comment at the top of `index.html`: an agent that only sees the page reads it.

To restyle the draft, change the page's CSS **and** `theme` and `css` at the top of its script: only these reach inside the components (step 8).

No relays, sign-in, map tiles or pictures from the web work there: say so, and that the posts are made up.
The page has a link that opens the manifest in the app, with real posts, and a button that copies it for the [manifest creator](https://stufftr.org/kit/manifest-creator/) ("⋯", "JSON").

### A link that opens it

Give this link with every manifest you hand over, also when you can't download the components or show a page.
The manifest is in the link, after `#manifest=`: nothing is published. [app.stufftr.org](https://app.stufftr.org) shows it, and the person can save it as a draft there.

- On any page you make, also one without the components: a link written by the page's own script, with no code for you to run. `manifest` is the object, not its text:

  ```js
  link.href = 'https://app.stufftr.org/#manifest=' + encodeURIComponent(JSON.stringify(manifest));
  ```

- With the components loaded: `await manifestLink('https://app.stufftr.org/', manifest)` from the same script file; it compresses the manifest, for a link to send.
- With Python or Node:

  ```bash
  python3 -c 'import base64,json,sys,zlib; c=zlib.compressobj(9,wbits=-15); d=c.compress(json.dumps(json.load(open(sys.argv[1])),separators=(",",":")).encode())+c.flush(); print("https://app.stufftr.org/#manifest="+base64.urlsafe_b64encode(d).decode().rstrip("="))' manifest.json
  ```

- With neither a page nor code: the manifest's JSON on one line, percent-encoded as `encodeURIComponent` does it, and only for a short one: one wrong character breaks it. For a longer one give the JSON, to paste in the app under "New", "From JSON or a file".

## 7. Signing, testing, privacy

- Reading needs no sign-in. To publish, the page needs `window.nostr`: a browser extension, or a sign-in widget's script tag ([sign-in](https://stufftr.org/kit/docs/guide/sign-in.md)). Never ask for or store someone's secret key (`nsec`).
- **Test without publishing:** in test mode events are signed and show up in feeds in this browser, but nothing is sent, photos included. It stays on after a reload until `setDryRun(false)`, so tell the person how to turn it off.

  ```js
  import { setDryRun } from 'https://stufftr.org/kit/stufftr.js'; // or '@stufftr/react'
  setDryRun(true);
  document.querySelector('str-post').addEventListener('str-post-published', (e) => console.log(e.detail.events));
  ```

  In an automated test without a signer, set `window.nostr` to a stand-in with `getPublicKey()` and `signEvent(event)`.
- A form keeps its values after publishing. To start an empty one, replace the element (in React, change its `key`; [the whole example](https://stufftr.org/kit/docs/guide/react.md)) on `str-post-published`.
- What is published is public, and deleting is only a request to relays. `visible` hides a field from view, not from the event.
- An empty feed is often the filter: widen `kinds`, `tags` or the days before you call it broken.

## 8. Looks

Every component takes its colours, font and roundness from CSS variables, `--str-*`; a `dark` class on `<html>` gives the dark theme.
To follow the reader's system: `import { followColorScheme } from 'https://stufftr.org/kit/stufftr.js'; followColorScheme('system');`.
Set a few on `:root` rather than styling the insides, which the page's CSS can't reach.
For a whole look ("make it hippie"), give the components a theme and, for what it doesn't reach (headings, tabs), CSS inside them with `registerStyles('*', css)`; the theme is `applyPageTheme({ seeds: { primary: '#b8175c', surface: '#fff3d6' }, font: 'Georgia, serif', roundness: 1 })`, from the same script file: [styling](https://stufftr.org/kit/docs/guide/styling.md).
Buttons, inputs and cards of the page around them can use the same classes (`str-button str-filled`, `str-input`, `str-card`), with `class="str-app"` on `<body>`.

Something fails: [errors and fixes](https://stufftr.org/kit/docs/guide/errors.md).
