import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitepress';
import { GROUPS } from './componentGroups.mjs';
import { GUIDE } from './guidePages.mjs';
import { llmsFull, llmsIndex } from './llms.mjs';

// The site's path: '/kit/docs/' on GitHub Pages (PAGES_BASE_PATH '/kit'), '/docs/' in PR previews
const pagesBase = (process.env.PAGES_BASE_PATH ?? '').replace(/\/$/, '');
const cdnDist = fileURLToPath(new URL('../../packages/cdn/dist/', import.meta.url));
const schema = JSON.parse(readFileSync(`${cdnDist}manifest.schema.json`, 'utf8'));
const known = new Set(Object.keys(schema.$defs));

export default defineConfig({
  title: 'stufftr',
  description: 'Nostr components for any page: posts, feeds, wikis, calendars, maps and chats',
  base: `${pagesBase}/docs/`,
  cleanUrls: true,
  // The package's README is for contributors, not a page of the site
  srcExclude: ['README.md'],
  lastUpdated: true,
  head: [['link', { rel: 'icon', href: `${pagesBase}/docs/favicon.svg` }]],
  vue: {
    template: { compilerOptions: { isCustomElement: (tag) => tag.startsWith('str-') } },
  },
  vite: {
    define: {
      // The CDN bundle in dev: the package's dist, served by Vite under the site's base
      __STUFFTR_DEV_CDN__: JSON.stringify(`${pagesBase}/docs/@fs${cdnDist}`),
    },
  },
  // llms.txt and llms-full.txt beside the pages, from the same sources (#228)
  buildEnd({ outDir }) {
    writeFileSync(`${outDir}/llms.txt`, llmsIndex(schema));
    writeFileSync(`${outDir}/llms-full.txt`, llmsFull(schema));
  },
  themeConfig: {
    nav: [
      { text: 'Guide', link: `/${GUIDE[0].path}` },
      { text: 'Components', link: '/components/' },
      { text: 'Manifest creator', link: `${pagesBase}/manifest-creator/`, target: '_self' },
      { text: 'Examples', link: `${pagesBase}/examples/`, target: '_self' },
    ],
    sidebar: {
      '/guide/': [
        {
          text: 'Guide',
          items: GUIDE.map((page) => ({ text: page.title, link: `/${page.path}` })),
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
