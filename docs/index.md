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
      link: https://stufftr-org.github.io/kit/manifest-creator/
    - theme: alt
      text: GitHub
      link: https://github.com/stufftr-org/kit

features:
  - title: For a developer
    details: Add Nostr to a page with one script tag, or from npm in React, Next.js or plain TypeScript. Any signer works.
    link: /guide/getting-started
  - title: For a site owner
    details: Make a post type or a page in the manifest creator, no code, and place it on your site.
    link: https://stufftr-org.github.io/kit/manifest-creator/
  - title: Components with their contracts
    details: Every component a manifest can place has a page with a live example, its props, slots and events, made from the code.
    link: /components/
---

```html
<script type="module" src="https://stufftr-org.github.io/kit/stufftr.js"></script>

<str-post></str-post>
<str-post-feed kinds="[1]" limit="20"></str-post-feed>
```
