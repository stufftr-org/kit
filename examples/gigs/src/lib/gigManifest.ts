import { ENVELOPE_SCHEMA_ID, type Envelope } from '@stufftr/manifest/envelope';
import { GENRES, VENUE_ENTITY_MANIFEST } from './gigConstants';

/**
 * A gig: the calendar event of `@stufftr/calendar` (`calendar-event-v1`, which it `extends`)
 * with performers (artist pages), organizers instead of participants, genres instead of tags, and
 * its location linked to the venue's page; on its page, the gig's photos and videos with "Add"
 */
export const GIG_ENVELOPE: Envelope = {
  $schema: ENVELOPE_SCHEMA_ID,
  id: 'gigs-gig-v1',
  version: '1.0.0',
  metadata: {
    name: 'Gig',
    description: 'A concert or party: when, where, who plays',
  },
  extends: 'calendar-event-v1',
  components: { StrGallery: '0.2' },
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'post',
        elements: {
          post: {
            type: 'StrPost',
            props: {},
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
              'image',
              'tags',
              'performers',
              'duplicates',
              'media',
              'media-add',
            ],
          },
          location: {
            type: 'StrVenue',
            props: { wikiEntity: VENUE_ENTITY_MANIFEST },
            children: [],
          },
          image: {
            type: 'StrMedia',
            props: {
              label: 'Poster',
              description: "The gig's poster or a picture; “Fill with AI” reads the rest from it",
            },
            children: [],
          },
          when: {
            type: 'StrDate',
            props: {
              description:
                "Start, and optionally end, in the venue's time zone; all-day events take the last day as the end",
            },
            children: [],
          },
          source: {
            type: 'StrText',
            props: {
              description:
                "The page the gig was published on first, e.g. a Facebook event, the venue's or promoter's page, a Resident Advisor, Gancio or ticket page; one known for certain when the text only names it",
            },
            children: [],
          },
          description: {
            type: 'StrTextarea',
            props: { description: 'What the gig is about, naming everyone who plays' },
            children: [],
          },
          participants: {
            type: 'StrProfile',
            props: {
              label: 'Organizers',
              description:
                'Organizers or hosts on Nostr, by npub or the name of their Nostr profile; not the performers',
              roles: ['organizer', 'host'],
            },
            children: [],
          },
          participantsDisclosure: {
            type: 'StrDisclosure',
            props: { label: 'Organizers' },
            children: ['participants'],
          },
          tags: {
            type: 'StrHashtag',
            props: {
              label: 'Genres',
              description: 'Music genres, e.g. punk or techno',
              suggestions: GENRES,
              // Its own input, not the description's toolbar: what the AI fills in is seen
              attachTo: null,
              extractFrom: 'description',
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
              label: 'Add a photo or video',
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
