# Putting it online

A page with the kit is static: HTML and the CDN bundle, or what your bundler makes.
It needs no server of its own, since the posts are on the relays, so any static host serves it: GitHub Pages, Netlify, Vercel, your own server, or Nostr itself.

## As a site on Nostr (nsite)

`@stufftr/nsite` puts files online as an nsite (NIP-5A) from the browser: the files go to Blossom servers, a signed event lists them, and gateways such as nsite.lol serve them.

```ts
import { deploySite } from "@stufftr/nsite";

const result = await deploySite(
  [{ path: "/index.html", type: "text/html", content: "<h1>Hello</h1>" }],
  { name: "hello", title: "Hello" }
);
if (result.success) console.log(result.data.url);
```

- `name`: 1 to 13 of a–z, 0–9 and `-`; the user's site of that name is only replaced with `replace`.
- `reuse`: if anyone already put exactly these files online, it returns their page with nothing to sign.
- In test mode (`setDryRun`) nothing is uploaded or published.

Nsite gateways serve files as they are: link `page.html`, not `page` (these docs are built so for their nsite).
The [nsite README](https://github.com/stufftr-org/kit/blob/main/packages/nsite/README.md) has the rest; the [gigs example](https://github.com/stufftr-org/kit/tree/main/examples/gigs) is built for it.

## As an app to install

`@stufftr/pwa` makes an app installable: its web app manifest (colors from the tokens), a service worker that keeps the app for offline and receives shares from other apps, and elements that offer installing and a new version.
With Vite, its plugin writes the manifest and the worker into the build; plain HTML apps use the CDN's `split/pwa.js` and `pwa-sw.js`.
See the [PWA README](https://github.com/stufftr-org/kit/blob/main/packages/pwa/README.md) and the [chat app](https://github.com/stufftr-org/kit/tree/main/examples/chat-pwa) and [share](https://github.com/stufftr-org/kit/tree/main/examples/pwa-share) examples.

## With Next.js

The components run in the browser: put them in files with `'use client'` ([React and Next.js](/guide/react.md)).
The [Next.js example](https://github.com/stufftr-org/kit/tree/main/examples/nextjs-demo) is a static export (`output: 'export'`), served from GitHub Pages.

## One component as its own page

[Embedding](/guide/embedding.md) makes a one-page site of a component, with a link preview, to put online the same way.
