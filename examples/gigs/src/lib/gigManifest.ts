import { ENVELOPE_SCHEMA_ID, type Envelope } from '@stufftr/manifest/envelope';
import { GENRES, VENUE_ENTITY_MANIFEST } from './gigConstants';

/**
 * A gig: the calendar event with performers (artist pages) and genre suggestions; on its page,
 * the gig's photos and videos with "Add"
 */
export const GIG_ENVELOPE: Envelope = {
  $schema: ENVELOPE_SCHEMA_ID,
  id: 'gigs-gig-v1',
  version: '1.0.0',
  metadata: {
    name: 'Gig',
    description: 'A concert or party: when, where, who plays',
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
              publishFormats: [
                {
                  id: 'all-day',
                  label: 'All-day',
                  description: 'Takes whole days, e.g. a festival or a holiday (kind 31922)',
                  kinds: [31922],
                  default: true,
                  userSelectable: true,
                },
                {
                  id: 'timed',
                  label: 'Timed',
                  description: 'Starts at a time of day, in a time zone (kind 31923)',
                  kinds: [31923],
                  userSelectable: true,
                },
              ],
            },
            children: [
              'title',
              'when',
              'location',
              'place',
              'link',
              'sourceDisclosure',
              'participantsDisclosure',
              'description',
              'summaryDisclosure',
              'imageDisclosure',
              'tags',
              'performers',
              'media',
              'media-add',
            ],
          },
          title: {
            type: 'StrText',
            props: {
              label: 'Title',
              description: 'Name of the event',
              type: 'string',
              required: true,
              mapTo: [
                {
                  kind: 31922,
                  target: 'tag',
                  tagName: 'title',
                },
                {
                  kind: 31923,
                  target: 'tag',
                  tagName: 'title',
                },
              ],
            },
            children: [],
          },
          when: {
            type: 'StrDate',
            props: {
              label: 'When',
              description: 'Start, and optionally end; all-day events take the last day as the end',
              type: 'date',
              required: true,
              mapTo: [
                {
                  kind: 31922,
                  target: 'tag',
                  tagName: 'start',
                },
                {
                  kind: 31923,
                  target: 'tag',
                  tagName: 'start',
                },
              ],
            },
            children: [],
          },
          location: {
            type: 'StrVenue',
            props: {
              label: 'Location',
              description: 'Where it takes place: search OpenStreetMap',
              type: 'geo[]',
              schema: {
                maxItems: 1,
              },
              mapTo: [
                {
                  kind: 31922,
                  target: 'tag',
                  tagName: 'g',
                },
                {
                  kind: 31923,
                  target: 'tag',
                  tagName: 'g',
                },
              ],
              providers: ['osm'],
              wikiEntity: VENUE_ENTITY_MANIFEST,
            },
            children: [],
          },
          place: {
            type: 'StrText',
            props: {
              label: 'Place details',
              description: 'A room or address, or "Online"; with or without a location above',
              type: 'string',
              mapTo: [
                {
                  kind: 31922,
                  target: 'tag',
                  tagName: 'location',
                },
                {
                  kind: 31923,
                  target: 'tag',
                  tagName: 'location',
                },
              ],
            },
            children: [],
          },
          link: {
            type: 'StrText',
            props: {
              label: 'Link',
              placeholder: 'https://',
              description: 'A video call for online events, tickets or the event page',
              type: 'string',
              mapTo: [
                {
                  kind: 31922,
                  target: 'tag',
                  tagName: 'r',
                },
                {
                  kind: 31923,
                  target: 'tag',
                  tagName: 'r',
                },
              ],
            },
            children: [],
          },
          source: {
            type: 'StrText',
            props: {
              label: 'Source',
              placeholder: 'https://',
              description:
                "The page the event was published on first, e.g. the venue's page or a Facebook event: marks it as imported from there",
              type: 'string',
              mapTo: [
                {
                  kind: 31922,
                  target: 'tag',
                  tagName: 'proxy',
                  tagExtra: ['web'],
                },
                {
                  kind: 31923,
                  target: 'tag',
                  tagName: 'proxy',
                  tagExtra: ['web'],
                },
                {
                  kind: 31922,
                  target: 'tag',
                  tagName: 'r',
                },
                {
                  kind: 31923,
                  target: 'tag',
                  tagName: 'r',
                },
              ],
            },
            children: [],
          },
          sourceDisclosure: {
            type: 'StrDisclosure',
            props: { label: 'Source' },
            children: ['source'],
          },
          participants: {
            type: 'StrProfile',
            props: {
              label: 'Organizers',
              description:
                'Organizers or hosts on Nostr, by npub or the name of their Nostr profile; not the performers',
              type: 'profile[]',
              mapTo: [
                {
                  kind: 31922,
                  target: 'tag',
                  tagName: 'p',
                },
                {
                  kind: 31923,
                  target: 'tag',
                  tagName: 'p',
                },
              ],
              roles: ['organizer', 'host'],
            },
            children: [],
          },
          participantsDisclosure: {
            type: 'StrDisclosure',
            props: { label: 'Organizers' },
            children: ['participants'],
          },
          description: {
            type: 'StrTextarea',
            props: {
              label: 'Description',
              description: 'What the event is about',
              type: 'string',
              mapTo: [
                {
                  kind: 31922,
                  target: 'content',
                },
                {
                  kind: 31923,
                  target: 'content',
                },
              ],
            },
            children: [],
          },
          summary: {
            type: 'StrText',
            props: {
              label: 'Summary',
              description: 'One line about the event, shown in lists',
              type: 'string',
              mapTo: [
                {
                  kind: 31922,
                  target: 'tag',
                  tagName: 'summary',
                },
                {
                  kind: 31923,
                  target: 'tag',
                  tagName: 'summary',
                },
              ],
            },
            children: [],
          },
          summaryDisclosure: {
            type: 'StrDisclosure',
            props: { label: 'Summary' },
            children: ['summary'],
          },
          image: {
            type: 'StrMedia',
            props: {
              label: 'Image',
              description: 'A picture for the event',
              type: 'string[]',
              schema: {
                maxItems: 1,
              },
              mapTo: [
                {
                  kind: 31922,
                  target: 'tag',
                  tagName: 'image',
                },
                {
                  kind: 31923,
                  target: 'tag',
                  tagName: 'image',
                },
              ],
              accept: ['image/*'],
            },
            children: [],
          },
          imageDisclosure: {
            type: 'StrDisclosure',
            props: { label: 'Image' },
            children: ['image'],
          },
          tags: {
            type: 'StrHashtag',
            props: {
              label: 'Genres',
              description: 'Music genres, e.g. punk or techno',
              type: 'string[]',
              mapTo: [
                {
                  kind: 31922,
                  target: 'tag',
                  tagName: 't',
                },
                {
                  kind: 31923,
                  target: 'tag',
                  tagName: 't',
                },
              ],
              attachTo: 'description',
              suggestions: GENRES,
            },
            children: [],
          },
          performers: {
            type: 'StrEntity',
            props: {
              label: 'Performers',
              description: 'The artists or bands playing',
              type: 'ref[]',
              mapTo: [
                {
                  kind: 31922,
                  target: 'tag',
                  tagName: 'a',
                },
                {
                  kind: 31923,
                  target: 'tag',
                  tagName: 'a',
                },
                {
                  kind: 31922,
                  target: 'content',
                },
                {
                  kind: 31923,
                  target: 'content',
                },
              ],
              entityManifest: 'gigs-musician-v1',
            },
            children: [],
          },
          media: {
            type: 'StrGallery',
            props: {
              label: 'Photos and videos',
              self: {
                $state: '/host/event/address',
              },
              links: {
                $state: '/host/event/links',
              },
            },
            children: [],
          },
          'media-add': {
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
                  // One photo for the gig's, the venue's and the artists' galleries: the venue's
                  // page offered ticked, the performers' pages unticked (a crowd shot isn't of a band)
                  links: [
                    { from: 'page', to: 'event' },
                    { from: 'location', checked: true },
                    { from: 'performers' },
                  ],
                },
              },
            },
          },
        },
      },
    },
  ],
};
