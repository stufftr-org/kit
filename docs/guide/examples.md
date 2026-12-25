# Examples

Apps built on the kit, each running online and with its code in the repository.
They are thin: they put the packages together, so their code shows what an app needs.

| Example | Shows | |
| --- | --- | --- |
| Basic | One HTML file: sign-in, a post form and a feed ([Getting started](/guide/getting-started.md)) | [Open](https://stufftr.org/kit/examples/basic/) · [code](https://github.com/stufftr-org/kit/tree/main/examples/basic) |
| React | The React components and hooks with Vite | [Open](https://stufftr.org/kit/examples/react-demo/) · [code](https://github.com/stufftr-org/kit/tree/main/examples/react-demo) |
| Next.js | The same in the App Router, as a static export, and a map | [Open](https://stufftr.org/kit/examples/nextjs-demo/) · [code](https://github.com/stufftr-org/kit/tree/main/examples/nextjs-demo) |
| Dashboards and themes | A page of components as JSON with a live editor, the layout components, a theme editor | [Open](https://stufftr.org/kit/examples/dashboard-demo/) · [code](https://github.com/stufftr-org/kit/tree/main/examples/dashboard-demo) |
| Wiki | NIP-54 wiki pages of entities: viewing and writing | [Open](https://stufftr.org/kit/examples/wiki-demo/) · [code](https://github.com/stufftr-org/kit/tree/main/examples/wiki-demo) |
| Maps | Places from Nostr, OpenStreetMap and a list on one map, a point picker | [Open](https://stufftr.org/kit/examples/map-demo/) · [code](https://github.com/stufftr-org/kit/tree/main/examples/map-demo) |
| Chat app | Private chats, groups and channels as an installable app, several accounts | [Open](https://stufftr.org/kit/examples/chat-pwa/) · [code](https://github.com/stufftr-org/kit/tree/main/examples/chat-pwa) |
| Communities | Channels under their community, threads and an invite link, on a pretend transport in one file | [Open](https://stufftr.org/kit/examples/communities/) · [code](https://github.com/stufftr-org/kit/tree/main/examples/communities) |
| Share into a post | An installable app that takes links, text and photos shared from other apps | [Open](https://stufftr.org/kit/examples/pwa-share/) · [code](https://github.com/stufftr-org/kit/tree/main/examples/pwa-share) |
| Support | A page of ways to support a person: zaps, invoices, tip pages, on-chain Bitcoin | [Open](https://stufftr.org/kit/examples/support/) · [code](https://github.com/stufftr-org/kit/tree/main/examples/support) |
| Gigs | Concerts by city, genre and date, artist pages, iCalendar import; built as an nsite. Test mode on by default | [Open](https://stufftr.org/kit/examples/gigs/) · [code](https://github.com/stufftr-org/kit/tree/main/examples/gigs) |

The [manifest creator](https://stufftr.org/kit/manifest-creator/) writes post types and pages without code.

## Running them

```bash
pnpm install
pnpm build
pnpm --filter ./examples/basic dev
```

Each example's README says how it runs.
