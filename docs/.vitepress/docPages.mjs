/**
 * The docs' pages by section, in order: the nav, the sidebar and llms.txt list them from here.
 * `about` is the page's one line in llms.txt.
 */
export const SECTIONS = [
  {
    title: 'Guide',
    dir: 'guide',
    pages: [
      {
        title: 'Getting started',
        path: 'guide/getting-started',
        about: 'one HTML file: sign-in, a post form and a feed',
      },
      {
        title: 'Quick start',
        path: 'guide/quick-start',
        about: 'installing, a first post type, the components and plugins',
      },
      {
        title: 'Usage guide',
        path: 'guide/usage',
        about: 'every package: posts, feeds, manifests, fields, pages, sign-in',
      },
      {
        title: 'Integration',
        path: 'guide/integration',
        about: 'using the kit in another project: npm, frameworks, the CDN',
      },
      {
        title: 'Examples',
        path: 'guide/examples',
        about: 'code for common tasks across the packages',
      },
      {
        title: 'Plugins',
        path: 'guide/plugins',
        about: 'fields, views, actions and components of your own',
      },
    ],
  },
  {
    title: 'Reference',
    dir: 'reference',
    pages: [
      {
        title: 'Manifest',
        path: 'reference/manifest',
        about: 'post types and pages as JSON, every key',
      },
      {
        title: 'Nostr conventions',
        path: 'reference/nostr-conventions',
        about: 'what the kit writes to Nostr beyond the NIPs',
      },
      { title: 'Architecture', path: 'reference/architecture', about: 'why it is built as it is' },
    ],
  },
  {
    title: 'Contributing',
    dir: 'contributing',
    pages: [
      {
        title: 'Development guide',
        path: 'contributing/development',
        about: 'building, testing and releasing the repository',
      },
    ],
  },
];

export const ALL_PAGES = SECTIONS.flatMap((section) => section.pages);
