import { ENVELOPE_SCHEMA_ID, type Envelope } from '@stufftr/manifest/envelope';

/**
 * An artist's wiki page (NIP-54): name, genres, country, media links shown as players,
 * members and releases (#97); on the page, the artist's upcoming gigs (linking the page, or one of its profile links) with "Add" a gig with
 * the artist as a performer, and their photos and videos
 */
export const ARTIST_ENVELOPE: Envelope = {
  $schema: ENVELOPE_SCHEMA_ID,
  id: 'gigs-musician-v1',
  version: '1.1.0',
  metadata: {
    name: 'Musician',
    description: 'A band, musician or DJ, with links to their music and profiles',
  },
  components: { StrAgenda: '0.2', StrGallery: '0.2' },
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'post',
        elements: {
          post: {
            type: 'StrPost',
            props: {
              actions: [
                // A picture is uploaded, or its address checked, by the author
                {
                  id: 'ai-fill',
                  action: 'ai-fill',
                  place: 'composer-menu',
                  input: { exclude: ['image'] },
                },
              ],
              // biome-ignore lint/suspicious/noTemplateCurlyInString: the manifest's template syntax, as data
              titleTemplate: { pattern: '${title} (musician)', mode: 'raw' },
              // biome-ignore lint/suspicious/noTemplateCurlyInString: the manifest's template syntax, as data
              dTagTemplate: { pattern: '${title}-(musician)', mode: 'raw' },
              wikiConfig: { lead: ['genres', 'country', 'media'] },
            },
            children: [
              'wiki-header',
              'wiki-slug',
              'title',
              'summary',
              'imageDisclosure',
              'facts',
              'genres',
              'media',
              'members',
              'releases',
              'about',
              'wiki-links',
              'wiki-versions',
              'gigs',
              'gigs-add',
              'media-list',
              'media-list-add',
            ],
          },
          title: {
            type: 'StrText',
            props: {
              label: 'Artist or band',
              placeholder: 'e.g. Doomsday Ceremony',
              type: 'string',
              required: true,
              mapTo: [
                {
                  kind: 30818,
                  target: 'table',
                },
              ],
            },
            children: [],
          },
          genres: {
            type: 'StrHashtag',
            props: {
              label: 'Genres',
              description: 'Their music genres, e.g. punk or techno',
              type: 'string[]',
              mapTo: [
                {
                  kind: 30818,
                  target: 'tag',
                  tagName: 't',
                },
              ],
              suggestions: [],
            },
            children: [],
          },
          media: {
            type: 'StrLinks',
            props: {
              label: 'Listen',
              description:
                'Bandcamp, Spotify, SoundCloud, YouTube (players), Instagram or Facebook profiles, their website or any link; for a known artist also pages known for certain, beyond what the text has',
              type: 'string[]',
              mapTo: [
                {
                  kind: 30818,
                  target: 'tag',
                  tagName: 'r',
                },
              ],
            },
            children: [],
          },
          facts: {
            type: 'StrWikiInfobox',
            props: {},
            children: ['country', 'active', 'label'],
          },
          summary: {
            type: 'StrTextarea',
            props: {
              label: 'In short',
              description:
                'One or two neutral sentences: who they are, what they play, from where and since when. No marketing text. Shown in lists and previews',
              type: 'string',
              mapTo: [{ kind: 30818, target: 'tag', tagName: 'summary' }],
            },
            children: [],
          },
          image: {
            type: 'StrMedia',
            props: {
              label: 'Logo or photo',
              description: 'Their logo or a photo you may use',
              type: 'string[]',
              schema: { maxItems: 1 },
              accept: ['image/*'],
              mapTo: [{ kind: 30818, target: 'tag', tagName: 'image' }],
            },
            children: [],
          },
          imageDisclosure: {
            type: 'StrDisclosure',
            props: { label: 'Logo or photo' },
            children: ['image'],
          },
          country: {
            type: 'StrVenue',
            props: {
              label: 'Country',
              description: 'The country they come from',
              type: 'geo[]',
              schema: { maxItems: 1 },
              levels: ['country'],
              providers: ['osm'],
              mapTo: [{ kind: 30818, target: 'tag', tagName: 'g' }],
            },
            children: [],
          },
          active: {
            type: 'StrText',
            props: {
              label: 'Years active',
              placeholder: 'e.g. 1998–present',
              description:
                'The years they have been playing, e.g. 1981–1997, 2001–2019, 2024–present',
              type: 'string',
              mapTo: [{ kind: 30818, target: 'table' }],
            },
            children: [],
          },
          label: {
            type: 'StrText',
            props: {
              label: 'Record label',
              description:
                'The label that releases their music now, or the last one; "independent" when they release it themselves',
              type: 'string',
              mapTo: [{ kind: 30818, target: 'table' }],
            },
            children: [],
          },
          members: {
            type: 'StrGroup',
            props: {
              label: 'Members',
              description:
                'Who plays in the band, current members first, then former ones with their years. Empty for a solo artist',
              type: 'object[]',
              schema: { type: 'array', maxItems: 60 },
              mapTo: [{ kind: 30818, target: 'table' }],
            },
            children: ['member', 'plays', 'years'],
          },
          member: {
            type: 'StrText',
            props: {
              label: 'Name',
              description: 'The name they play under',
              type: 'string',
            },
            children: [],
          },
          plays: {
            type: 'StrText',
            props: {
              label: 'Role',
              placeholder: 'e.g. bass, vocals',
              description: 'What they do in the band, e.g. vocals, guitar',
              type: 'string',
            },
            children: [],
          },
          years: {
            type: 'StrText',
            props: {
              label: 'Years',
              description:
                'Their years in the band, e.g. 1981–1992, 2001–2013; since then: 2013–present',
              type: 'string',
            },
            children: [],
          },
          releases: {
            type: 'StrGroup',
            props: {
              label: 'Albums and releases',
              description: 'Their albums, EPs and other releases, oldest first',
              type: 'object[]',
              schema: { type: 'array', maxItems: 100 },
              mapTo: [{ kind: 30818, target: 'table' }],
            },
            children: ['release', 'year', 'format', 'listen'],
          },
          release: {
            type: 'StrText',
            props: {
              label: 'Title',
              description: 'Its title',
              type: 'string',
            },
            children: [],
          },
          year: {
            type: 'StrText',
            props: {
              label: 'Year',
              placeholder: '1986',
              description: 'The year it came out',
              type: 'string',
            },
            children: [],
          },
          format: {
            type: 'StrSelect',
            props: {
              label: 'Type',
              description: 'What kind of release it is',
              type: 'enum',
              options: [
                { value: 'album', label: 'Album' },
                { value: 'ep', label: 'EP' },
                { value: 'single', label: 'Single' },
                { value: 'live', label: 'Live' },
                { value: 'compilation', label: 'Compilation' },
                { value: 'demo', label: 'Demo' },
              ],
            },
            children: [],
          },
          listen: {
            type: 'StrLinks',
            props: {
              label: 'Link',
              description:
                'Where to hear or buy it, e.g. its Bandcamp page: only a link the text gives',
              type: 'string[]',
              schema: { maxItems: 1 },
            },
            children: [],
          },
          // The wiki page's heading, links and versions (#698, Q12)
          'wiki-slug': { type: 'StrWikiSlug', props: {}, children: [] },
          'wiki-header': {
            type: 'StrWikiHeader',
            props: { address: { $state: '/host/event/address' } },
            children: [],
          },
          'wiki-links': {
            type: 'StrWikiLinks',
            props: { address: { $state: '/host/event/address' } },
            children: [],
          },
          'wiki-versions': {
            type: 'StrWikiVersions',
            props: { address: { $state: '/host/event/address' } },
            children: [],
          },
          // The page's text as its article
          about: {
            type: 'StrWikiArticle',
            props: {
              label: 'About',
              description:
                'Their story in a few neutral paragraphs: how they started, their music and what changed over the years. For a well-known artist the AI may add what it knows for certain',
              type: 'string',
              mapTo: [
                {
                  kind: 30818,
                  target: 'content',
                },
              ],
            },
            children: [],
          },
          gigs: {
            type: 'StrAgenda',
            props: {
              label: 'Gigs',
              kinds: [31922, 31923],
              links: {
                $state: '/host/event/links',
              },
            },
            children: [],
          },
          'gigs-add': {
            type: 'StrButton',
            props: {
              label: 'Add a gig',
              variant: 'outlined',
            },
            children: [],
            on: {
              press: {
                action: 'composeLinked',
                params: {
                  manifest: 'gigs-gig-v1',
                  links: [{ from: 'page', to: 'performers' }],
                },
              },
            },
          },
          'media-list': {
            type: 'StrGallery',
            props: {
              label: 'Photos and videos',
              kinds: [20, 21, 22],
              links: {
                $state: '/host/event/links',
              },
            },
            children: [],
          },
          'media-list-add': {
            type: 'StrButton',
            props: {
              label: 'Add a photo or video',
              variant: 'outlined',
            },
            children: [],
            on: {
              press: {
                action: 'composeLinked',
                params: {
                  manifest: 'event-media-v1',
                  links: [{ from: 'page', to: 'event' }],
                },
              },
            },
          },
        },
      },
    },
  ],
};
