/** The guide's pages, in order: the sidebar and llms.txt both list them from here */
export const GUIDE = [
  { title: 'Getting started', path: 'guide/getting-started' },
  { title: 'Quick start', path: 'guide/quickstart' },
  { title: 'With an AI', path: 'guide/with-ai' },
  { title: 'Posts and feeds', path: 'guide/posts' },
  { title: 'Post types and pages', path: 'guide/post-types' },
  { title: 'Fields', path: 'guide/fields' },
  { title: 'Example: places and venue pages', path: 'guide/example-venues' },
  { title: 'Example: beers and breweries', path: 'guide/example-beers' },
  { title: 'Sign-in', path: 'guide/sign-in' },
  { title: 'React and Next.js', path: 'guide/react' },
  { title: "An app's menu", path: 'guide/app-menu' },
  { title: 'Styling', path: 'guide/styling' },
  { title: 'Drafts, offline and sync', path: 'guide/offline' },
  { title: 'Chat', path: 'guide/chat' },
  { title: 'Wikis, calendars, articles, lists and maps', path: 'guide/domains' },
  { title: 'Plugins', path: 'guide/plugins' },
  { title: 'Your own UI', path: 'guide/headless' },
  { title: 'Putting it online', path: 'guide/deploying' },
  { title: 'Embedding', path: 'guide/embedding' },
  { title: 'Apps built on the kit', path: 'guide/apps' },
  { title: 'Code examples', path: 'guide/examples' },
  { title: 'Integration', path: 'guide/integration' },
  { title: 'Errors and fixes', path: 'guide/errors' },
];

/**
 * The usage guide (USAGE_GUIDE.md), a page per part: each includes a region of the file, which
 * stays where it is
 */
export const USAGE = [
  { title: 'Core', path: 'guide/usage/core' },
  { title: 'Web components', path: 'guide/usage/web' },
  { title: 'React', path: 'guide/usage/react' },
  { title: 'Plugins', path: 'guide/usage/plugins' },
  { title: 'Common patterns', path: 'guide/usage/patterns' },
  { title: 'Best practices', path: 'guide/usage/best-practices' },
  { title: 'Troubleshooting', path: 'guide/usage/troubleshooting' },
];

/** For people using apps made with the kit */
export const USERS = [
  { title: 'What this is', path: 'users/what-is-it' },
  { title: 'Your data', path: 'users/your-data' },
  { title: 'Another device or app', path: 'users/devices' },
];

/**
 * The reference's pages. Some include regions of the repository's Markdown files
 * (`<!--@include: ../../MANIFEST.md#body-->`), which stay where they are; packages and decisions
 * are made on each build from `packages/*` and `adr/`
 */
export const REFERENCE_PAGES = [
  { title: 'Manifest reference', path: 'reference/manifest' },
  { title: 'Nostr conventions', path: 'reference/nostr-conventions' },
  { title: 'Architecture', path: 'reference/architecture' },
  { title: 'Packages', path: 'reference/packages' },
  { title: 'Decisions', path: 'reference/decisions/' },
];
