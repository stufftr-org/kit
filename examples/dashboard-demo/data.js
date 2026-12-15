/** The demo's data: a dashboard, a gig manifest and theme presets, all plain JSON */

/** A public list on Nostr (NIP-51 starter pack "Photography"): its people are the feed's authors */
const PHOTOGRAPHERS =
  '39089:64bfa9abffe5b18d0731eed57b38173adc2ba89bf87c168da90517f021e722b5:frwuenx3icsi';

const filter = {
  component: 'str-combo',
  input: {
    label: 'Topics',
    hint: 'Filters the events and the posts',
    options: ['photography', 'nature', 'blackandwhite', 'bitcoin', 'meetup'],
    value: { $bind: 'topics' },
  },
  output: { value: 'topics' },
};
const agenda = {
  component: 'str-agenda',
  input: { days: 3, tags: { t: { $bind: 'topics' } } },
};
const feed = {
  component: 'str-feed',
  input: {
    kinds: [1],
    limit: 3,
    authors: PHOTOGRAPHERS,
    tags: { t: { $bind: 'topics' } },
    commentsEnabled: false,
    reactionsEnabled: false,
  },
};
const wide = { '>=': [{ var: 'screen.width' }, 700] };
const narrow = { '<': [{ var: 'screen.width' }, 700] };

/**
 * One filter for an agenda and a feed. Side by side on a wide screen; on a narrow one the same
 * three components below each other (`visible`), as a split doesn't stack by itself.
 */
export const SCENE = {
  format: 2,
  id: 'demo-scene',
  version: '1.0.0',
  metadata: { name: 'Demo scene', description: 'Events and posts by topic' },
  state: {
    topics: {
      type: 'array',
      items: { type: 'string' },
      default: ['photography', 'bitcoin', 'meetup'],
    },
    view: { type: 'string', default: 'scene' },
  },
  root: {
    component: 'str-tabs',
    input: {
      tabs: [
        { id: 'scene', label: 'Scene' },
        { id: 'month', label: 'Month' },
      ],
      selected: { $bind: 'view' },
    },
    output: { selected: 'view' },
    children: [
      {
        component: 'str-split',
        slot: 'scene',
        visible: wide,
        input: { startSize: '32%' },
        children: [
          { ...filter, slot: 'start' },
          { ...agenda, slot: 'end' },
          { ...feed, slot: 'end' },
        ],
      },
      { ...filter, slot: 'scene', visible: narrow },
      { ...agenda, slot: 'scene', visible: narrow },
      { ...feed, slot: 'scene', visible: narrow },
      {
        component: 'str-agenda',
        slot: 'month',
        visible: { '==': [{ var: 'state.view' }, 'month'] },
        input: { view: 'month', tags: { t: { $bind: 'topics' } } },
      },
    ],
  },
};

const tag = (tagName, more = {}) => [{ kind: 31923, target: 'tag', tagName, ...more }];

/** A gig (NIP-52, kind 31923) with a line-up of rows, and a price only for paid gigs */
export const GIG_MANIFEST = {
  format: 2,
  id: 'demo-gig',
  version: '1.0.0',
  metadata: { name: 'Gig', description: 'A concert with its line-up' },
  fields: [
    {
      id: 'title',
      type: 'string',
      uiPlugin: 'text',
      required: true,
      metadata: { label: 'Title' },
      mapTo: tag('title'),
    },
    {
      id: 'when',
      type: 'date',
      uiPlugin: 'date',
      required: true,
      metadata: { label: 'When' },
      mapTo: tag('start'),
    },
    {
      id: 'place',
      type: 'string',
      uiPlugin: 'text',
      metadata: { label: 'Place' },
      mapTo: tag('location'),
    },
    {
      id: 'about',
      type: 'string',
      uiPlugin: 'textarea',
      metadata: { label: 'About' },
      mapTo: [{ kind: 31923, target: 'content' }],
    },
    {
      id: 'paid',
      type: 'boolean',
      uiPlugin: 'checkbox',
      metadata: { label: 'Paid entry', description: 'Shows the price' },
      mapTo: tag('paid'),
    },
    {
      id: 'price',
      type: 'number',
      uiPlugin: 'number',
      required: true,
      metadata: { label: 'Price (€)' },
      visibility: { edit: { '==': [{ var: 'paid' }, true] } },
      mapTo: tag('price'),
    },
    {
      id: 'lineup',
      type: 'object[]',
      uiPlugin: 'group',
      metadata: { label: 'Line-up', description: 'Who plays, in order' },
      mapTo: [{ kind: 31923, target: 'table' }],
      input: {
        value: { schema: { maxItems: 6 } },
        fields: [
          {
            id: 'band',
            type: 'string',
            uiPlugin: 'text',
            required: true,
            metadata: { label: 'Band' },
          },
          {
            id: 'start',
            type: 'string',
            uiPlugin: 'text',
            metadata: { label: 'On stage', placeholder: '20:00' },
          },
          {
            id: 'genre',
            type: 'enum',
            uiPlugin: 'select',
            metadata: { label: 'Genre', description: 'A tag too, so relays find it' },
            input: {
              options: [
                { value: 'punk', label: 'Punk' },
                { value: 'ska', label: 'Ska' },
                { value: 'jazz', label: 'Jazz' },
              ],
            },
            mapTo: tag('t'),
          },
        ],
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
