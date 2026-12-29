/** The town's pages, as manifests: their sections are the entries of the app's menu */

/** What is in both tabs reads public events of a topic from relays */
const town = {
  type: 'StrTabs',
  props: {},
  children: ['events', 'news'],
};

export const TOWN_PAGE = {
  $schema: 'stufftr:manifest@0.1.0',
  id: 'demo-town',
  version: '1.0.0',
  metadata: { name: 'Town paper', description: 'What is on, and what people write' },
  components: { StrAgenda: '0.2', StrFeed: '0.2' },
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'page',
        elements: {
          page: town,
          events: {
            type: 'StrSection',
            props: { label: "What's on", icon: 'date' },
            children: ['agenda'],
          },
          agenda: {
            type: 'StrAgenda',
            props: { days: 7, filters: [{ '#t': 'meetup' }] },
            children: [],
          },
          news: { type: 'StrSection', props: { label: 'News', icon: '📰' }, children: ['feed'] },
          feed: {
            type: 'StrFeed',
            props: { kinds: [1], limit: 5, filters: [{ '#t': 'meetup' }] },
            children: [],
          },
        },
      },
    },
  ],
};
