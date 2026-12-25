/** The guide's pages, in order: the sidebar and llms.txt both list them from here */
export const GUIDE = [
  { title: 'Getting started', path: 'guide/getting-started' },
  { title: 'Quick start', path: 'guide/quickstart' },
  { title: 'Usage guide', path: 'guide/usage' },
  { title: 'Examples', path: 'guide/examples' },
  { title: 'Integration', path: 'guide/integration' },
  { title: 'Plugins', path: 'guide/plugins' },
  { title: "An app's menu", path: 'guide/app-menu' },
];

/**
 * The reference's pages. Like most of the guide's, they include regions of the repository's
 * Markdown files (`<!--@include: ../../MANIFEST.md#body-->`), which stay where they are
 */
export const REFERENCE_PAGES = [
  { title: 'Manifest reference', path: 'reference/manifest' },
  { title: 'Nostr conventions', path: 'reference/nostr-conventions' },
  { title: 'Architecture', path: 'reference/architecture' },
];
