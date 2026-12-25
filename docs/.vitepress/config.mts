import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitepress';
import { GROUPS } from './componentGroups.mjs';
import { SECTIONS } from './docPages.mjs';
import { llmsFull, llmsIndex } from './llms.mjs';
import { manifestExcerptsPlugin } from './manifestExcerpts.mjs';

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

const docsSidebar = [
  ...SECTIONS.map((section) => ({
    text: section.title,
    items: section.pages.map((page) => ({ text: page.title, link: `/${page.path}` })),
  })),
  {
    text: 'More',
    items: [
      { text: 'Components', link: '/components/' },
      { text: 'llms.txt (for AI agents)', link: '/llms.txt', target: '_blank' },
    ],
  },
];

/** "Edit this page": a decision's page is its file in `adr/` (`params.adr`, its route's) */
const editUrl = ({ filePath, params }: { filePath: string; params?: Record<string, string> }) => {
  const decision = filePath.startsWith('reference/decisions/') ? params?.adr : undefined;
  const file = decision
    ? `adr/${decision === 'index' ? 'README' : decision}.md`
    : `docs/${filePath}`;
  return `https://github.com/stufftr-org/kit/edit/main/${file}`;
};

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
  head: [['link', { rel: 'icon', href: `${base}favicon.svg` }]],
  markdown: {
    // Inline code is shown as written: Vue doesn't read `{{ … }}` in it (the guides quote Lit and
    // JSX code like `${{ lockFilters: true }}`); code blocks already are
    config(md) {
      // `<!--@manifest: file#elements-->`: parts of the example manifests, from their JSON
      md.use(manifestExcerptsPlugin);
      const codeInline = md.renderer.rules.code_inline;
      md.renderer.rules.code_inline = (tokens, idx, options, env, self) => {
        tokens[idx]?.attrSet('v-pre', '');
        return codeInline
          ? codeInline(tokens, idx, options, env, self)
          : self.renderToken(tokens, idx, options);
      };
    },
  },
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
  },
  themeConfig: {
    nav: [
      ...SECTIONS.map((section) => ({
        text: section.title,
        link: `/${section.pages[0]?.path}`,
        activeMatch: `^/${section.dir}/`,
      })),
      { text: 'Components', link: '/components/' },
      { text: 'Examples', link: '/guide/examples', activeMatch: '^/guide/examples' },
      { text: 'Manifest creator', link: `${siteRoot}manifest-creator/`, target: '_self' },
    ],
    sidebar: {
      // The same sidebar on every page of the guide, for users and the reference
      ...Object.fromEntries(SECTIONS.map((section) => [`/${section.dir}/`, docsSidebar])),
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
      pattern: editUrl,
      text: 'Edit this page on GitHub',
    },
    search: { provider: 'local' },
    footer: { message: 'MIT License' },
  },
});
