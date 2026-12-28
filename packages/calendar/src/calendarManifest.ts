/**
 * @stufftr/calendar - NIP-52 calendar event manifest
 *
 * One manifest for both calendar event kinds: its publish formats pick all-day (31922)
 * or timed (31923), and the date field writes the matching `start`/`end` tags. The event's image
 * (its poster) comes right under the title. `CALENDAR_EVENT_ENVELOPE` is the manifest;
 * `CALENDAR_EVENT_MANIFEST` its post, as headless code reads it.
 */

import { ENVELOPE_SCHEMA_ID, type Envelope } from '@stufftr/manifest/envelope';
import { builtInPost } from '@stufftr/manifest/envelopeLoader';
import type { NostrPostManifest } from '@stufftr/manifest/types';

export const CALENDAR_EVENT_ENVELOPE: Envelope = {
  $schema: ENVELOPE_SCHEMA_ID,
  id: 'calendar-event-v1',
  version: '1.0.0',
  metadata: {
    name: 'Calendar event',
    description:
      'A NIP-52 calendar event: all-day (kind 31922) or at a time (kind 31923), with location, description, image and tags',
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
              preview: ['image', 'title', 'when', 'location', 'place', 'description', 'tags'],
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
              // Only for a post type that says which pages its venues have (`wikiEntity`), as
              // the gigs example and calendar-event-venue-v1 do (#749)
              actions: [
                {
                  id: 'location-page',
                  action: 'create-venue-page',
                  trigger: 'beforePublish',
                  input: { field: 'location', default: false },
                },
              ],
            },
            children: [
              'imageDisclosure',
              'title',
              'when',
              'location',
              'place',
              'link',
              'sourceDisclosure',
              'participantsDisclosure',
              'description',
              'summaryDisclosure',
              'tags',
              'duplicates',
            ],
          },
          duplicates: { type: 'StrEventDuplicates', props: {}, children: [] },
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
              formatPicker: true,
              zoneFrom: 'location',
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
              searchFrom: 'place',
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
            props: { label: 'Source', openWith: { $state: '/post/source' } },
            children: ['source'],
          },
          participants: {
            type: 'StrProfile',
            props: {
              label: 'Participants',
              description:
                'People taking part, e.g. hosts and speakers: search by name or paste an npub',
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
              roles: ['host', 'speaker', 'organizer', 'performer', 'participant'],
            },
            children: [],
          },
          participantsDisclosure: {
            type: 'StrDisclosure',
            props: { label: 'Participants' },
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
              label: 'Tags',
              description: 'Topics, so people find the event',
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
            },
            children: [],
          },
        },
      },
    },
  ],
};

export const CALENDAR_EVENT_MANIFEST: NostrPostManifest = builtInPost(CALENDAR_EVENT_ENVELOPE);
