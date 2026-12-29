---
layout: home

hero:
  name: stufftr
  text: Nostr components for any page
  tagline: Posts, feeds, wikis, calendars, maps and chats as web components, with one script tag. Post types and pages are data (manifests), so anyone can make one without code.
  actions:
    - theme: brand
      text: Get started
      link: /guide/getting-started
    - theme: alt
      text: Components
      link: /components/
    - theme: alt
      text: Manifest creator
      link: https://stufftr.org/kit/manifest-creator/
    - theme: alt
      text: GitHub
      link: https://github.com/stufftr-org/kit

features:
  - title: For a developer
    details: Add Nostr to a page with one script tag, or from npm in React, Next.js or plain TypeScript. Any signer works.
    link: /guide/getting-started
  - title: For a site owner
    details: Make a post type or a page in the manifest creator, no code, and place it on your site.
    link: https://stufftr.org/kit/manifest-creator/
  - title: Components with their contracts
    details: Every component a manifest can place has a page with a live example, its props, slots and events, made from the code.
    link: /components/
  - title: The format as one JSON Schema
    details: Every component, field and option of a manifest, made from the code on each build. Check a manifest against it, in an editor or with an AI.
    link: https://stufftr.org/kit/manifest.schema.json
  - title: Describe it to an AI
    details: Tell Claude what page or form you want, see a working draft in the chat, and take it to the manifest creator.
    link: /guide/with-ai
---

<!-- #region snippet -->
```html
<script type="module" src="https://stufftr.org/kit/stufftr.js"></script>

<str-post></str-post>
<str-post-feed kinds="[1]" limit="20"></str-post-feed>
```
<!-- #endregion snippet -->
