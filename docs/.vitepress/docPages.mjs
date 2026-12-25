/**
 * The docs' pages by section, in order: the nav, the sidebar and llms.txt list them from here.
 * `about` is the page's one line in llms.txt. `generated` pages are made by the build (their
 * Markdown isn't the text), and llms-full.txt takes their text from where they are made.
 */
export const SECTIONS = [
  {
    title: 'Guide',
    dir: 'guide',
    pages: [
      {
        title: 'Getting started',
        path: 'guide/getting-started',
        about: 'one HTML file: sign-in, a post form and a feed; the CDN and npm',
      },
      {
        title: 'Posts and feeds',
        path: 'guide/posts',
        about: 'writing, showing and editing posts, and feeds: what the form and the feed can do',
      },
      {
        title: 'Post types and pages',
        path: 'guide/post-types',
        about:
          'your own kinds of post and pages of components, as manifests: writing, registering, publishing, checking',
      },
      {
        title: 'Fields',
        path: 'guide/fields',
        about:
          'the field plugins in a post type (rating, map, place, media, Markdown, hashtags): an element each and what it publishes',
      },
      {
        title: 'Example: places and venue pages',
        path: 'guide/example-venues',
        about:
          "the creator's venue post types together: reviews, photos and events linking venue wiki pages filled from OpenStreetMap",
      },
      {
        title: 'Example: beers and breweries',
        path: 'guide/example-beers',
        about:
          'wiki pages that link each other in roles: beers, breweries, taprooms, and reviews naming where a beer was had',
      },
      {
        title: 'Sign-in',
        path: 'guide/sign-in',
        about: 'any signer (extension, bunker, sign-in widget), several accounts, test mode',
      },
      {
        title: 'React and Next.js',
        path: 'guide/react',
        about: 'the React components and hooks',
      },
      {
        title: "An app's menu",
        path: 'guide/app-menu',
        about: "`<str-app-nav>`: an app's menu made from its pages' sections",
      },
      {
        title: 'Styling',
        path: 'guide/styling',
        about: 'tokens, themes, parts and style overrides; light and dark',
      },
      {
        title: 'Drafts, offline and sync',
        path: 'guide/offline',
        about:
          'the outbox (drafts, timed posts, uploads on wifi), the offline cache, sync between devices',
      },
      {
        title: 'Chat',
        path: 'guide/chat',
        about: 'private chats, groups and public channels',
      },
      {
        title: 'Wikis, calendars, articles, lists and maps',
        path: 'guide/domains',
        about:
          'the packages for NIP-54 wikis, NIP-52 calendars, NIP-23 articles, NIP-51 lists and maps',
      },
      {
        title: 'Plugins',
        path: 'guide/plugins',
        about: 'fields, views, actions and components of your own',
      },
      {
        title: 'Your own UI',
        path: 'guide/headless',
        about: 'the packages without UI: events from values, publishing, reading',
      },
      {
        title: 'Putting it online',
        path: 'guide/deploying',
        about: 'static hosting, an nsite on Nostr, an installable app',
      },
      {
        title: 'Embedding',
        path: 'guide/embedding',
        about: 'a component as a snippet for another site, or a page of its own',
      },
      {
        title: 'Examples',
        path: 'guide/examples',
        about: 'apps built on the kit, running online, with their code',
      },
      {
        title: 'Errors and fixes',
        path: 'guide/errors',
        about: 'what goes wrong most, and what to do',
      },
    ],
  },
  {
    title: 'For users',
    dir: 'users',
    pages: [
      {
        title: 'What this is',
        path: 'users/what-is-it',
        about: 'for people using an app made with stufftr: what it is and does',
      },
      {
        title: 'Your data',
        path: 'users/your-data',
        about: 'what is public, what stays on the device, what syncs, and who sees it',
      },
      {
        title: 'Another device or app',
        path: 'users/devices',
        about: 'signing in elsewhere, and what comes along',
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
      {
        title: 'How it works',
        path: 'reference/how-it-works',
        about: 'the design: packages, plugins, manifests, the NIPs used',
      },
      {
        title: 'Packages',
        path: 'reference/packages',
        about: 'every package, what it has, and its README',
        generated: true,
      },
      {
        title: 'Decisions',
        path: 'reference/decisions/',
        about: 'the architecture decision records: what was decided and why',
        generated: true,
      },
    ],
  },
];

export const ALL_PAGES = SECTIONS.flatMap((section) => section.pages);
