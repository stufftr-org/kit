import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitepress';
import { GROUPS } from './componentGroups.mjs';
import { GUIDE, GUIDE_GROUPS, REFERENCE_PAGES, USAGE, USERS } from './guidePages.mjs';
import { llmsFull, llmsIndex, markdownFiles } from './llms.mjs';
import { manifestExcerptsPlugin } from './manifestExcerpts.mjs';
import { repoLinksPlugin } from './repoLinks.mjs';

// The site's path: '/kit/docs/' on GitHub Pages (PAGES_BASE_PATH '/kit'), '/docs/' in PR previews.
// As a site of its own (the `docs` nsite) DOCS_BASE is '/', and DOCS_BUNDLE_URL says where the
// live examples load the CDN bundle from (the `kit` nsite); beside it, they load it from '../'
const pagesBase = (process.env.PAGES_BASE_PATH ?? '').replace(/\/$/, '');
const base = process.env.DOCS_BASE ?? `${pagesBase}/docs/`;
const bundleUrl = process.env.DOCS_BUNDLE_URL ?? '';
/**
 * The site with the examples and the manifest creator, as a full URL: VitePress puts the docs' base
 * in front of any link starting with `/` (#873). The bundle's site when the docs are on their own,
 * else the GitHub Pages site (DOCS_SITE_URL for another)
 */
const siteRoot = bundleUrl || process.env.DOCS_SITE_URL || 'https://stufftr.org/kit/';
const cdnDist = fileURLToPath(new URL('../../packages/cdn/dist/', import.meta.url));
const schema = JSON.parse(readFileSync(`${cdnDist}manifest.schema.json`, 'utf8'));
const known = new Set(Object.keys(schema.$defs));

export default defineConfig({
  title: 'stufftr',
  description: 'Nostr components for any page: posts, feeds, wikis, calendars, maps and chats',
  base,
  // Links without `.html`: GitHub Pages finds `a.html` for `/a`, nsite gateways don't (the `docs`
  // nsite is built with DOCS_CLEAN_URLS=0)
  cleanUrls: process.env.DOCS_CLEAN_URLS !== '0',
  // The package's README is for contributors, not a page of the site
  srcExclude: ['README.md'],
  lastUpdated: true,
  markdown: {
    config(md) {
      md.use(repoLinksPlugin);
      // `<!--@manifest: file#elements-->`: parts of the example manifests, from their JSON
      md.use(manifestExcerptsPlugin);
      // Inline code is shown as written: Vue doesn't read `{{ … }}` in it (the guides quote Lit
      // and JSX code like `${{ lockFilters: true }}`); code blocks already are
      const codeInline = md.renderer.rules.code_inline;
      md.renderer.rules.code_inline = (tokens, idx, options, env, self) => {
        tokens[idx]?.attrSet('v-pre', '');
        return codeInline
          ? codeInline(tokens, idx, options, env, self)
          : self.renderToken(tokens, idx, options);
      };
    },
  },
  head: [['link', { rel: 'icon', href: `${base}favicon.svg` }]],
  vue: {
    template: { compilerOptions: { isCustomElement: (tag) => tag.startsWith('str-') } },
  },
  vite: {
    define: {
      // The CDN bundle in dev: the package's dist, served by Vite under the site's base
      __STUFFTR_DEV_CDN__: JSON.stringify(`${base}@fs${cdnDist}`),
      __STUFFTR_BUNDLE_URL__: JSON.stringify(bundleUrl),
    },
  },
  // llms.txt and llms-full.txt beside the pages, from the same sources (#228)
  buildEnd({ outDir }) {
    writeFileSync(`${outDir}/llms.txt`, llmsIndex(schema));
    writeFileSync(`${outDir}/llms-full.txt`, llmsFull(schema));
    // Each page as Markdown and the skill (#773); not on nsites, as relays take a limited number
    // of files per site (#845): the skill links to the main site
    if (process.env.DOCS_CLEAN_URLS === '0') return;
    for (const [path, text] of markdownFiles(schema)) {
      mkdirSync(dirname(`${outDir}/${path}`), { recursive: true });
      writeFileSync(`${outDir}/${path}`, text);
    }
  },
  themeConfig: {
    logo: '/favicon.svg',
    nav: [
      { text: 'Guide', link: `/${GUIDE[0].path}` },
      { text: 'Components', link: '/components/' },
      { text: 'For users', link: `/${USERS[0].path}` },
      { text: 'Reference', link: `/${REFERENCE_PAGES[0].path}` },
      { text: 'Manifest creator', link: `${siteRoot}manifest-creator/`, target: '_self' },
      { text: 'Examples', link: `${siteRoot}examples/`, target: '_self' },
    ],
    sidebar: {
      '/guide/': [
        ...GUIDE_GROUPS.map(({ title, pages }) => ({
          text: title,
          items: pages.map((page) => ({ text: page.title, link: `/${page.path}` })),
        })),
        {
          text: 'Functions by package',
          collapsed: true,
          items: USAGE.map((page) => ({ text: page.title, link: `/${page.path}` })),
        },
      ],
      '/users/': [
        {
          text: 'For users',
          items: USERS.map((page) => ({ text: page.title, link: `/${page.path}` })),
        },
      ],
      '/reference/': [
        {
          text: 'Reference',
          items: REFERENCE_PAGES.map((page) => ({ text: page.title, link: `/${page.path}` })),
        },
        {
          text: 'Files',
          items: [
            // The whole manifest format, made from the code on each build (#815)
            { text: 'Manifest JSON Schema', link: `${siteRoot}manifest.schema.json` },
            // The docs for AI agents and tools (#228), written by the build
            { text: 'llms.txt', link: `${base}llms.txt`, target: '_self' },
            { text: 'llms-full.txt', link: `${base}llms-full.txt`, target: '_self' },
          ],
        },
      ],
      '/components/': [
        { text: 'Components', link: '/components/' },
        ...GROUPS.map(([text, types]) => ({
          text,
          collapsed: true,
          items: types
            .filter((type) => known.has(type))
            .map((type) => ({ text: type, link: `/components/${type}` })),
        })),
      ],
    },
    socialLinks: [{ icon: 'github', link: 'https://github.com/stufftr-org/kit' }],
    editLink: {
      pattern: 'https://github.com/stufftr-org/kit/edit/main/docs/:path',
      text: 'Edit this page on GitHub',
    },
    search: { provider: 'local' },
    footer: { message: 'MIT License' },
  },
});
