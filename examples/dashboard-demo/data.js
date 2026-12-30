/** The demo's data: a page (a json-render spec), a gig manifest and theme presets, all plain JSON */

/** A public list on Nostr (NIP-51 starter pack "Photography"): its people are the feed's authors */
const PHOTOGRAPHERS =
  '39089:64bfa9abffe5b18d0731eed57b38173adc2ba89bf87c168da90517f021e722b5:frwuenx3icsi';

/** A filter for the agenda and the feed: the page's state `/topics` */
const filter = (id) => ({
  [id]: {
    type: 'StrCombo',
    props: {
      label: 'Topics',
      hint: 'Filters the events and the posts',
      options: ['photography', 'nature', 'blackandwhite', 'bitcoin', 'meetup'],
      value: { $bindState: '/topics' },
    },
    children: [],
  },
});
const agenda = (id) => ({
  [id]: {
    type: 'StrAgenda',
    props: { days: 3, filters: [{ '#t': { $state: '/topics' } }] },
    children: [],
  },
});
const feed = (id) => ({
  [id]: {
    type: 'StrFeed',
    props: {
      kinds: [1],
      limit: 3,
      filters: [{ authors: PHOTOGRAPHERS, '#t': { $state: '/topics' } }],
      commentsEnabled: false,
      reactionsEnabled: false,
    },
    children: [],
  },
});
const wide = { $state: '/host/screen/width', gte: 700 };
const narrow = { $state: '/host/screen/width', lt: 700 };

/**
 * One filter for an agenda and a feed (#696): a manifest whose body is a json-render spec. Side
 * by side on a wide screen; on a narrow one the same three components below each other
 * (`visible` on `/host/screen`), as a split doesn't stack by itself.
 */
export const SCENE = {
  $schema: 'stufftr:manifest@0.1.0',
  id: 'demo-scene',
  version: '1.0.0',
  metadata: { name: 'Demo scene', description: 'Events and posts by topic' },
  components: { StrAgenda: '0.2', StrFeed: '0.2' },
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'tabs',
        state: { topics: ['photography', 'bitcoin', 'meetup'], view: 'scene' },
        elements: {
          tabs: {
            type: 'StrTabs',
            props: { selected: { $bindState: '/view' } },
            children: ['scene', 'month'],
          },
          scene: {
            type: 'StrSection',
            props: { label: 'Scene' },
            children: ['split', 'narrowFilter', 'narrowAgenda', 'narrowFeed'],
          },
          split: {
            type: 'StrSplit',
            props: { startSize: '32%' },
            visible: wide,
            children: [],
            slots: { start: ['wideFilter'], end: ['wideAgenda', 'wideFeed'] },
          },
          ...filter('wideFilter'),
          ...agenda('wideAgenda'),
          ...feed('wideFeed'),
          ...filter('narrowFilter'),
          ...agenda('narrowAgenda'),
          ...feed('narrowFeed'),
          month: { type: 'StrSection', props: { label: 'Month' }, children: ['monthAgenda'] },
          monthAgenda: {
            type: 'StrAgenda',
            props: { view: 'month', filters: [{ '#t': { $state: '/topics' } }] },
            visible: { $state: '/view', eq: 'month' },
            children: [],
          },
        },
      },
    },
  ],
};
for (const id of ['narrowFilter', 'narrowAgenda', 'narrowFeed']) {
  SCENE.body[0].spec.elements[id].visible = narrow;
}

const tag = (tagName, more = {}) => [{ kind: 31923, target: 'tag', tagName, ...more }];

/**
 * A gig (NIP-52, kind 31923) with a line-up of rows, and a price only for paid gigs: a post type
 * (#698), its fields bound by id in the post's state (`/post/<id>`)
 */
export const GIG_MANIFEST = {
  $schema: 'stufftr:manifest@0.1.0',
  id: 'demo-gig',
  version: '1.0.0',
  metadata: { name: 'Gig', description: 'A concert with its line-up' },
  // The price is asked only for a paid gig: shown while `paid` (`visible`), and this rule
  rules: [
    {
      id: 'priceWhenPaid',
      check: { or: [{ '!': { var: 'paid' } }, { '!!': { var: 'price' } }] },
      message: 'A paid gig needs its price',
    },
  ],
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'post',
        elements: {
          post: {
            type: 'StrPost',
            props: { rules: ['priceWhenPaid'] },
            children: ['title', 'when', 'place', 'about', 'paid', 'price', 'lineup'],
          },
          title: {
            type: 'StrText',
            props: { label: 'Title', type: 'string', required: true, mapTo: tag('title') },
            children: [],
          },
          when: {
            type: 'StrDate',
            props: { label: 'When', type: 'date', required: true, mapTo: tag('start') },
            children: [],
          },
          place: {
            type: 'StrText',
            props: { label: 'Place', type: 'string', mapTo: tag('location') },
            children: [],
          },
          about: {
            type: 'StrTextarea',
            props: { label: 'About', type: 'string', mapTo: [{ kind: 31923, target: 'content' }] },
            children: [],
          },
          paid: {
            type: 'StrCheckbox',
            props: {
              label: 'Paid entry',
              description: 'Shows the price',
              type: 'boolean',
              mapTo: tag('paid'),
            },
            children: [],
          },
          price: {
            type: 'StrNumber',
            props: {
              label: 'Price (€)',
              type: 'number',
              mapTo: tag('price'),
              checks: [{ type: 'rule', args: { name: 'priceWhenPaid' } }],
            },
            children: [],
            visible: { $state: '/post/paid', eq: true },
          },
          lineup: {
            type: 'StrGroup',
            props: {
              label: 'Line-up',
              description: 'Who plays, in order',
              schema: { type: 'array', maxItems: 6 },
              mapTo: [{ kind: 31923, target: 'table' }],
            },
            children: ['band', 'start', 'genre'],
          },
          band: {
            type: 'StrText',
            props: { label: 'Band', type: 'string', required: true },
            children: [],
          },
          start: {
            type: 'StrText',
            props: { label: 'On stage', placeholder: '20:00', type: 'string' },
            children: [],
          },
          genre: {
            type: 'StrSelect',
            props: {
              label: 'Genre',
              description: 'A tag too, so relays find it',
              options: [
                { value: 'punk', label: 'Punk' },
                { value: 'ska', label: 'Ska' },
                { value: 'jazz', label: 'Jazz' },
              ],
              mapTo: tag('t'),
            },
            children: [],
          },
        },
      },
    },
  ],
};

const inAWeek = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);

export const GIG = {
  title: 'Cellar night',
  when: { start: `${inAWeek}T19:30`, tzid: 'Europe/Prague' },
  place: 'The cellar, Prague',
  about: 'Doors at seven. Bring earplugs.',
  paid: false,
  lineup: [
    { band: 'The Safety Pins', start: '20:00', genre: 'punk' },
    { band: 'Offbeat Union', start: '21:15', genre: 'ska' },
  ],
};

export const DEFAULT_THEME = {
  design: 'material',
  scheme: 'auto',
  seeds: { primary: '#4f46e5' },
  font: 'system-ui, sans-serif',
  roundness: 0.5,
  elevation: 1,
};

const gray = { filter: 'grayscale(1) contrast(1.2)' };

/** Photocopied: typewriter font, black on white, square, flat, images without color */
export const ZINE_THEME = {
  design: 'bootstrap',
  scheme: 'light',
  seeds: {
    primary: '#000000',
    secondary: '#444444',
    tertiary: '#222222',
    surface: '#ffffff',
    gray: '#777777',
  },
  font: 'Courier New, Courier, monospace',
  roundness: 0,
  elevation: 0,
  parts: { '*': { media: gray, avatar: gray } },
};
