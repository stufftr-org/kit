/**
 * The examples of #691 as manifests (envelope and json-render body), for tests, as corrected on
 * 2026-12-18: `metadata` in the envelope, fields bound by id (no `value` binding), `/host`,
 * `options` as `{ value, label }`, `StrTab` children, a contract in the envelope's `fields`
 * (applied to the element with the same id by the loader, #694). `<pubkey>` stands for an
 * author's key, as in the issue.
 */

export const reviewManifest = {
  $schema: 'stufftr:manifest@0.1.0',
  id: 'venue-review',
  version: '0.1.0',
  metadata: { name: 'Venue review', description: 'A review of a venue: rating and text.' },
  rules: [
    {
      id: 'lowRatingNeedsText',
      check: { or: [{ '>': [{ var: 'rating' }, 2] }, { '!!': { var: 'text' } }] },
      message: 'Say why, for a low rating',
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
            props: {
              rules: ['lowRatingNeedsText'],
              output: { events: [{ kind: 30078, requiredTags: ['d', 'a'] }] },
            },
            children: ['venue', 'rating', 'text'],
          },
          venue: {
            type: 'StrVenue',
            props: {
              label: 'Venue',
              schema: { type: 'array', maxItems: 1 },
              required: true,
              mapTo: [{ kind: 30078, target: 'tag', tagName: 'a' }],
            },
            children: [],
          },
          rating: {
            type: 'StrStars',
            props: {
              label: 'Rating',
              schema: { type: 'number', minimum: 1, maximum: 5 },
              required: true,
              mapTo: [{ kind: 30078, target: 'content', path: 'rating' }],
            },
            children: [],
          },
          text: {
            type: 'StrMarkdown',
            props: {
              label: 'Review',
              schema: { type: 'string', maxLength: 2000 },
              mapTo: [{ kind: 30078, target: 'content', path: 'text' }],
              checks: [{ type: 'rule', args: { name: 'lowRatingNeedsText' } }],
            },
            children: [],
            visible: {
              $or: [
                { $state: '/host/mode', neq: 'view' },
                { $state: '/post/text', neq: null },
              ],
            },
          },
        },
        state: {},
      },
    },
  ],
};

export const gigManifest = {
  $schema: 'stufftr:manifest@0.1.0',
  id: 'gig',
  version: '0.1.0',
  metadata: { name: 'Gig', description: 'A concert: line-up and price.' },
  fields: [
    {
      id: 'price',
      type: 'number',
      schema: { minimum: 0 },
      mapTo: [{ kind: 31923, target: 'tag', tagName: 'price' }],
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
            props: { output: { events: [{ kind: 31923, requiredTags: ['d', 'start'] }] } },
            children: ['lineup', 'price', 'currency'],
          },
          lineup: {
            type: 'StrGroup',
            props: {
              label: 'Line-up',
              schema: { type: 'array', maxItems: 30 },
              mapTo: [{ kind: 31923, target: 'table' }],
            },
            children: ['band', 'time'],
          },
          band: {
            type: 'StrEntity',
            props: {
              label: 'Band',
              schema: { type: 'array', maxItems: 1 },
              mapTo: [{ kind: 31923, target: 'tag', tagName: 'a' }],
            },
            children: [],
          },
          time: {
            type: 'StrText',
            props: { label: 'Time', schema: { type: 'string', pattern: '^\\d{2}:\\d{2}$' } },
            children: [],
          },
          price: { type: 'StrNumber', props: { label: 'Price' }, children: [] },
          currency: {
            type: 'StrSelect',
            props: {
              label: 'Currency',
              options: [
                { value: 'CZK', label: 'CZK' },
                { value: 'EUR', label: 'EUR' },
                { value: 'sats', label: 'sats' },
              ],
              mapTo: [{ kind: 31923, target: 'tag', tagName: 'currency' }],
            },
            children: [],
            visible: { $state: '/post/price', neq: null },
          },
        },
        state: {},
      },
    },
  ],
};

export const sceneManifest = {
  $schema: 'stufftr:manifest@0.1.0',
  id: 'prague-scene',
  version: '0.1.0',
  metadata: { name: 'Prague scene', description: 'Gigs and venue reviews of the Prague scene.' },
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'page',
        elements: {
          page: {
            type: 'StrSplit',
            props: {},
            children: [],
            slots: { start: ['filter', 'stats'], end: ['main'] },
          },
          filter: {
            type: 'StrSelect',
            props: {
              label: 'Genre',
              value: { $bindState: '/genre' },
              options: [
                { value: 'punk', label: 'Punk' },
                { value: 'metal', label: 'Metal' },
              ],
            },
            children: [],
          },
          main: {
            type: 'StrTabs',
            props: {},
            children: ['agendaTab', 'addGigTab', 'reviewsTab'],
          },
          agendaTab: { type: 'StrTab', props: { label: 'Agenda' }, children: ['agenda'] },
          addGigTab: {
            type: 'StrTab',
            props: { label: 'Add a gig' },
            children: ['addGig'],
            visible: { $state: '/host/signedIn' },
          },
          reviewsTab: { type: 'StrTab', props: { label: 'Reviews' }, children: ['reviews'] },
          agenda: {
            type: 'StrAgenda',
            props: {
              postType: '30078:<pubkey>:stufftr:gig',
              authors: '30000:<pubkey>:prague-members',
              tags: { t: { $state: '/genre' } },
            },
            children: [],
          },
          addGig: {
            type: 'StrPost',
            props: { postType: '30078:<pubkey>:stufftr:gig' },
            children: [],
          },
          reviews: {
            type: 'StrFeed',
            props: {
              postType: '30078:<pubkey>:stufftr:venue-review',
              authors: '30000:<pubkey>:prague-members',
            },
            children: [],
          },
          stats: {
            type: 'StrAggregate',
            props: {
              postType: '30078:<pubkey>:stufftr:venue-review',
              authors: '30000:<pubkey>:prague-members',
              maxEvents: 500,
              hideEmpty: true,
              aggregate: [
                { op: 'count', as: 'reviews' },
                { op: 'mean', field: 'rating', as: 'rating' },
              ],
            },
            children: [],
          },
        },
        state: { genre: 'punk' },
      },
    },
  ],
};

/** A dashboard with two posts side by side: each has its own `/post` */
export const twoPostsSpec = {
  root: 'page',
  elements: {
    page: { type: 'StrSplit', props: {}, slots: { start: ['first'], end: ['second'] } },
    first: { type: 'StrPost', props: {}, children: ['title'] },
    second: { type: 'StrPost', props: {}, children: ['title'] },
    title: { type: 'StrText', props: { label: 'Title' } },
  },
  state: {},
};
