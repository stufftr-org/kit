# Putting it online

A page with the kit is static: HTML and the CDN bundle, or what your bundler makes.
It needs no server of its own, since the posts are on the relays, so any static host serves it: GitHub Pages, Netlify, Vercel, your own server, or Nostr itself.

## As a site on Nostr (nsite)

<!--@include: ../../packages/nsite/README.md#main-->

Nsite gateways serve files as they are: link `page.html`, not `page` (these docs are built so for their nsite).
The [gigs example](https://github.com/stufftr-org/kit/tree/main/examples/gigs) is built for it.

## As an app to install

<!--@include: ../../packages/pwa/README.md#intro-->

The [PWA README](https://github.com/stufftr-org/kit/blob/main/packages/pwa/README.md) has the rest; the [chat app](https://github.com/stufftr-org/kit/tree/main/examples/chat-pwa) and [share](https://github.com/stufftr-org/kit/tree/main/examples/pwa-share) examples use it.

## With Next.js

The components run in the browser: put them in files with `'use client'` ([React and Next.js](/guide/react.md)).
The [Next.js example](https://github.com/stufftr-org/kit/tree/main/examples/nextjs-demo) is a static export (`output: 'export'`), served from GitHub Pages.

## One component as its own page

[Embedding](/guide/embedding.md) makes a one-page site of a component, with a link preview, to put online the same way.
