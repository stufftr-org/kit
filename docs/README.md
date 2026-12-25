# stufftr docs

The documentation site of the kit, made with [VitePress](https://vitepress.dev) and laid out like [nostr-shard-signer's](https://github.com/saintego/nostr-shard-signer/tree/main/docs): the guide (`guide/`, one short page per task), pages for the people using the apps (`users/`), the reference (`reference/`: the manifest format, Nostr conventions, how it works, the packages and the decisions), and a page per component made from the components' contracts (the manifest JSON Schema of `@stufftr/cdn`'s build), with a live example.

```bash
pnpm build                          # from the repo root: the packages and the CDN bundle the pages need
pnpm docs:dev                       # http://localhost:5173/docs/
pnpm docs:build                     # .vitepress/dist; `pnpm build:pages` puts it at /docs/ of the Pages site
```

Where it's published: at `/docs/` of the GitHub Pages site (`build:pages`), and as a site of its own, the `docs` nsite (`.github/workflows/nsite.yml`), built with `DOCS_BASE=/`, `DOCS_BUNDLE_URL` (the `kit` nsite, where its live examples load the CDN bundle from) and `DOCS_CLEAN_URLS=0` (links with `.html`, as nsite gateways don't add it).

- `components/examples/<Type>.json`: each component's example, a spec (`root`, `elements`, `state`), written by hand. The page draws it live (in test mode, with a switch to turn it off) and shows it as HTML and as a manifest. Components whose example can't be live (it points at an event of a made-up author, or needs a published post around it) are listed with the reason in `.vitepress/componentGroups.mjs` (`CODE_ONLY`) and show code only. A test of `@stufftr/cdn` (`componentExamples.test.ts`) fails when a component has none or one isn't a valid manifest.
- Descriptions of components and props belong in their contracts (`strictInput`, the plugins' `input.ts`), not here: the pages, the manifest JSON Schema, editors and AI agents all read them.
- `.vitepress/componentGroups.mjs`: the groups of the overview and the sidebar.
- `.vitepress/docPages.mjs`: the pages of the guide, for users and the reference, in order; a new page goes there, and the nav, the sidebar and `llms.txt` list it.
- One source for each text: a page includes the regions of a package README (`<!--@include: ../../packages/web/README.md#str-post-->`, the README marks them `<!-- #region str-post -->` … `<!-- #endregion str-post -->`) instead of copying them; links in a region are full URLs, and the build fails on a relative one. `llms.mjs` expands the includes the same way.
- Parts of the manifest creator's example manifests come from their JSON: `<!--@manifest: beerReviewV1#beer,tasting_at-->` becomes a JSON block of those elements (`@post.props`, `@post.children`, `@envelope` for the rest), made by `.vitepress/manifestExcerpts.mjs` for the site and llms-full.txt; a name the file doesn't have fails the build.
- Made from the repository on each build: `guide/examples.md` from the examples site's index (`packages/cdn/examples-index.html`), `reference/packages.md` from every `packages/*/package.json` (`.vitepress/packages.mjs`), and `reference/decisions/` from `adr/` (a page per file; `[adr].paths.mjs`, its edit link goes to the file in `adr/`). Links between pages are written `/reference/manifest.md#anchor` (the build checks them); links to the repo are full GitHub URLs.
- `llms.txt` and `llms-full.txt` ([llmstxt.org](https://llmstxt.org), #228) are written at the end of the build (`.vitepress/llms.mjs`) from the pages of `docPages.mjs`, the component pages and the package READMEs it names (`REFERENCE`: the CDN README), so they're never edited by hand; they're served at `/docs/llms.txt`.
- Each page's **Styling** section lists the component's element and parts as its live example draws them (`.vitepress/theme/exampleStyling.ts`, following `exportparts` as CSS does), so the list needs no upkeep; the example's Theme menu tries it in a few themes (`THEMES`). Pages whose example is code only show the shared part names.
