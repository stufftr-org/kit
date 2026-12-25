# stufftr docs

The documentation site of the kit, made with [VitePress](https://vitepress.dev): the guide, and a page per component made from the components' contracts (the manifest JSON Schema of `@stufftr/cdn`'s build), with a live example.

```bash
pnpm build                          # from the repo root: the packages and the CDN bundle the pages need
pnpm --filter @stufftr/docs dev     # http://localhost:5173/docs/
pnpm --filter @stufftr/docs build   # .vitepress/dist; `pnpm build:pages` puts it at /docs/
```

- `components/examples/<Type>.json`: each component's example, a spec (`root`, `elements`, `state`), written by hand. The page draws it live, unless the component reads from relays (`.vitepress/componentGroups.mjs`), and shows it as HTML and as a manifest. A test of `@stufftr/cdn` (`componentExamples.test.ts`) fails when a component has none or one isn't a valid manifest.
- Descriptions of components and props belong in their contracts (`strictInput`, the plugins' `input.ts`), not here: the pages, the manifest JSON Schema, editors and AI agents all read them.
- `.vitepress/componentGroups.mjs`: the groups of the overview and the sidebar.
