import { ENVELOPE_SCHEMA_ID, type Envelope } from '@stufftr/manifest/envelope';

/**
 * An artist's wiki page (NIP-54): name, genres and media links shown as players; on the page,
 * the artist's upcoming gigs (linking the page, or one of its profile links) with "Add" a gig with
 * the artist as a performer, and their photos and videos
 */
export const ARTIST_ENVELOPE: Envelope = {
  $schema: ENVELOPE_SCHEMA_ID,
  id: 'gigs-musician-v1',
  version: '1.0.0',
  metadata: {
    name: 'Musician',
    description: 'A band, musician or DJ, with links to their music and profiles',
  },
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'post',
        elements: {
          post: {
            type: 'StrPost',
            props: {
              // biome-ignore lint/suspicious/noTemplateCurlyInString: the manifest's template syntax, as data
              titleTemplate: { pattern: '${title} (musician)', mode: 'raw' },
              // biome-ignore lint/suspicious/noTemplateCurlyInString: the manifest's template syntax, as data
              dTagTemplate: { pattern: '${title}-(musician)', mode: 'raw' },
              wikiConfig: { lead: ['genres', 'media'] },
            },
            children: [
              'wiki-header',
              'wiki-slug',
              'title',
              'genres',
              'media',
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
                'Bandcamp, Spotify, SoundCloud, YouTube (players), Instagram or Facebook profiles, or any link',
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
              label: 'Add',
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
              label: 'Add',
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
