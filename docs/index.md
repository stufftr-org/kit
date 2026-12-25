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
      text: Try it
      link: /guide/examples
    - theme: alt
      text: For users
      link: /users/what-is-it
    - theme: alt
      text: GitHub
      link: https://github.com/stufftr-org/kit

features:
  - title: One script tag
    details: Add Nostr to any page, or install from npm for React, Next.js or plain TypeScript. Any signer works.
    link: /guide/getting-started
  - title: Post types and pages as data
    details: A manifest is JSON that describes a form or a page. Write one in the manifest creator, publish it, and anyone can use it.
    link: /guide/post-types
  - title: Every component, live
    details: Each component has a page with a live example, its code, its props, slots and events, and its parts for styling.
    link: /components/
  - title: Your design, or none
    details: Restyle with tokens, themes and parts, or build your own UI on the packages without UI.
    link: /guide/styling
---

```html
<script type="module" src="https://stufftr-org.github.io/kit/stufftr.js"></script>

<str-post mode="compose"></str-post>
<str-post-feed kinds="[1]" limit="20"></str-post-feed>
```

Or, in a bundled app: `npm install @stufftr/web`, then `import '@stufftr/web'`.
[Getting started](/guide/getting-started.md) has a complete page; the [Manifest reference](/reference/manifest.md) has every key of a post type or page; [llms.txt](/llms.txt) is the same for AI coding agents.
