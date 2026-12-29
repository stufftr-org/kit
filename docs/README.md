# stufftr docs

The documentation site of the kit, made with [VitePress](https://vitepress.dev): the guide, and a page per component made from the components' contracts (the manifest JSON Schema of `@stufftr/cdn`'s build), with a live example.

```bash
pnpm build                          # from the repo root: the packages and the CDN bundle the pages need
pnpm docs:dev                       # http://localhost:5173/docs/
pnpm docs:build                     # .vitepress/dist; `pnpm build:pages` puts it at /docs/ of the Pages site
```

Where it's published: at `/docs/` of the GitHub Pages site (`build:pages`), and as a site of its own, the `docs` nsite (`.github/workflows/nsite.yml`), built with `DOCS_BASE=/`, `DOCS_BUNDLE_URL` (the `kit` nsite, where its live examples load the CDN bundle from) and `DOCS_CLEAN_URLS=0` (links with `.html`, as nsite gateways don't add it).

- `components/examples/<Type>.json`: each component's example, a spec (`root`, `elements`, `state`), written by hand. The page draws it live (in test mode, with a switch to turn it off) and shows it as HTML and as a manifest. Examples that read events by address name the docs' sample author: `.vitepress/sampleEvents.mjs` signs sample events for them when the site is built (keys made for the docs), and the page reads them through a read source (`addReadSource`), not relays and not test mode's log; they're listed in `READS_SAMPLES` (`.vitepress/componentGroups.mjs`), and what one does differently from a real page (StrEntities' `links`) in `SAMPLE_NOTES`, shown under it. A component whose example can't be live is listed with the reason in `CODE_ONLY` and shows code only (none now). A test of `@stufftr/cdn` (`componentExamples.test.ts`) fails when a component has none or one isn't a valid manifest.
- Descriptions of components and props belong in their contracts (`strictInput`, the plugins' `input.ts`), not here: the pages, the manifest JSON Schema, editors and AI agents all read them.
- `.vitepress/componentGroups.mjs`: the groups of the overview and the sidebar.
- `.vitepress/guidePages.mjs`: the pages of the guide, the usage guide, for users and the reference, in order; a new page goes there, and the sidebar and `llms.txt` list it.
- Pages include what a package README already says (`<!--@include: ../../packages/x/README.md#name-->`, a region marked in the README), never a copy; links inside a region are full URLs.
- A page showing parts of an example manifest takes them from its JSON: `<!--@manifest: beerReviewV1#beer,tasting_at-->` (`.vitepress/manifestExcerpts.mjs`; element ids, `@post.props`, `@post.children`, `@envelope`) reads `tools/manifest-creator/lib/manifests/<file>.json` when the site is built; a name that isn't there fails the build.
- Pages showing a Markdown file of the repository (USAGE_GUIDE.md, MANIFEST.md, …) include its regions (`<!-- #region name -->` … `<!-- #endregion name -->` in the file, `<!--@include: ../../MANIFEST.md#body-->` in the page); the text stays in the file. The includes sit in `<div v-pre>`, so Vue reads no `{{ }}` in the file's text; its relative links go to GitHub (`.vitepress/repoLinks.mjs`), and `llms-full.txt` inlines the same regions.
- `llms.txt` and `llms-full.txt` ([llmstxt.org](https://llmstxt.org), #228) are written at the end of the build (`.vitepress/llms.mjs`) from the guide, the component pages and the reference docs it names (the CDN README, MANIFEST.md, PLUGINS.md), so they're never edited by hand; they're served at `/docs/llms.txt`.
  The same build writes every page as Markdown (its address with `.md`) and publishes the skill for people's own agents, `skills/build-with-stufftr/` (#773), which links to those pages and has example manifests (`packages/cdn/src/skill.test.ts` checks them) and the page that shows a draft in a chat (`draft.html`), and writes its `reference.md` (`agentReference` in `llms.mjs`): what an agent needs, in one file; the build fails when it links to one that isn't there. Not on the `docs` nsite, for its number of files.
- Each page's **Styling** section lists the component's element and parts as its live example draws them (`.vitepress/theme/exampleStyling.ts`, following `exportparts` as CSS does), so the list needs no upkeep; the example's Theme menu tries it in a few themes (`THEMES`). Pages whose example is code only show the shared part names.
