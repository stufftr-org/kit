/**
 * @stufftr/calendar/components - The calendar's components for dashboards (#458), registered as
 * stubs: their elements (`/web`) load when a dashboard places one
 */

import { registerKindPostType } from '@stufftr/manifest/kindPostTypes';
import { listElementSource } from '@stufftr/manifest/listFilters';
import { ALL_DAY_EVENT_KIND, TIMED_EVENT_KIND } from '@stufftr/plugin-date';
import { registerComponent, strictInput } from '@stufftr/plugins/components';
import {
  filtersInput,
  listSourceInput,
  manifestRelays,
  postType,
  previewSizeInput,
  schemaObject,
  tags,
  texts,
  values,
} from '@stufftr/plugins/contractSchemas';
import { registerKindPublisher } from '@stufftr/plugins/kindPublishers';
import { LIST_VERSION, registerListMigration } from '@stufftr/plugins/listMigration';
import { CALENDAR_EVENT_ENVELOPE } from './calendarManifest';
import { similarEventsText } from './duplicates';

// Calendar events (31922, 31923) without a post type of their own are drawn with it (#698)
registerKindPostType(CALENDAR_EVENT_ENVELOPE);

// Asked before a new event is published (#956)
registerKindPublisher({
  id: 'calendar',
  kinds: [ALL_DAY_EVENT_KIND, TIMED_EVENT_KIND],
  similar: similarEventsText(),
});

const load = () => import('./web');

registerListMigration('StrAgenda');
registerComponent({
  id: 'str-agenda',
  version: LIST_VERSION,
  tagName: 'str-calendar-agenda',
  load,
  input: strictInput(
    {
      from: { type: 'string', description: 'First day, YYYY-MM-DD; default today' },
      days: {
        type: 'integer',
        minimum: 1,
        maximum: 366,
        description: "How many days (default 30); in month view the month's",
      },
      view: {
        enum: ['list', 'month'],
        description: '`list` (default) or `month`: a grid of the month',
      },
      timeZone: {
        type: 'string',
        description: "IANA time zone of the days; default: the reader's",
      },
      eventZones: {
        type: 'boolean',
        description:
          "true: events on the days and at the times of their own zone, e.g. a city's gigs",
      },
      ...listSourceInput,
      filters: filtersInput({
        rsvp: {
          ...schemaObject({
            authors: values('Whose answers: pubkeys, or a list of people'),
            status: {
              type: 'array',
              items: { enum: ['accepted', 'tentative', 'declined'] },
              description: 'Which answers; default accepted (going) and tentative (maybe)',
            },
          }),
          description: 'The events these people answered, e.g. what somebody is going to',
        },
      }),
      manifestRelays,
      ...previewSizeInput,
    },
    { description: 'Calendar events (NIP-52) by day, as a list or a month, filtered like a feed' }
  ),
  output: {
    type: 'object',
    properties: { from: { type: 'string' }, view: { enum: ['list', 'month'] } },
  },
  viewOnly: true,
  properties: ({ filters, postType, manifests, links, ...input }) => ({
    ...input,
    filterBar: true,
    ...listElementSource({ filters, postType, manifests, links }),
  }),
  events: { from: 'str-calendar-agenda-change', view: 'str-calendar-agenda-change' },
});

registerComponent({
  id: 'str-event',
  tagName: 'str-calendar-event',
  load,
  input: strictInput(
    {
      address: { type: 'string', description: '31922:… or 31923:<pubkey>:<d-tag>' },
      thread: { type: 'boolean', description: 'With its comments' },
      relays: { ...texts, description: 'Relay URLs it reads the event from' },
      manifestRelays,
    },
    { required: ['address'], description: 'One calendar event (NIP-52) by its address' }
  ),
});

// A calendar's file published as posts, checked against what is on relays (#775)
registerComponent({
  id: 'str-calendar-import',
  tagName: 'str-calendar-import',
  load: () => import('./web/calendarImport'),
  input: strictInput(
    {
      postType: {
        ...postType,
        description:
          "The post type its events are published as: its manifest's address (30078:<pubkey>:stufftr:<id>), or the app's id; default: calendar events",
      },
      tags: {
        ...tags,
        description:
          'Tags each event gets, by tag name, e.g. {"t": ["prague"]}; the user sees them',
      },
      relays: { ...texts, description: "Relay URLs besides the user's own" },
    },
    {
      description:
        "Publishes events from a calendar file (.ics) the user picks: lists what is new, changed or there already, and adds them to the user's calendars",
    }
  ),
});

// While composing an event: events already there that may be the same one (#956)
registerComponent({
  id: 'str-event-duplicates',
  tagName: 'str-event-duplicates',
  load: () => import('./web/eventDuplicates'),
  input: strictInput(
    {},
    {
      description:
        "In a calendar event's form: events already on Nostr that may be the same one, by day, place, links and title",
    }
  ),
});

// What others suggest for a calendar, "Suggested, not checked" (#1029)
registerComponent({
  id: 'str-calendar-suggestions',
  tagName: 'str-calendar-suggestions',
  load: () => import('./web/calendarSuggestions'),
  input: strictInput(
    {
      address: { type: 'string', description: "The calendar's address, 31924:<pubkey>:<d-tag>" },
      relays: { ...texts, description: "Relay URLs besides the calendar owner's own" },
    },
    {
      required: ['address'],
      description:
        'Events others suggest for a calendar (NIP-52) and that are not in it yet; its owner adds or declines them here',
    }
  ),
});
