/**
 * @stufftr/calendar/components - The calendar's components for dashboards (#458), registered as
 * stubs: their elements (`/web`) load when a dashboard places one
 */

import { GEOHASH_PATTERN } from '@stufftr/core/helpers/geohash';
import { registerKindPostType } from '@stufftr/manifest/kindPostTypes';
import { listElementFilters } from '@stufftr/manifest/listFilters';
import { ALL_DAY_EVENT_KIND, TIMED_EVENT_KIND } from '@stufftr/plugin-date';
import { registerComponent, strictInput } from '@stufftr/plugins/components';
import {
  listSourceInput,
  manifestRelays,
  postType,
  previewSizeInput,
  tags,
  texts,
} from '@stufftr/plugins/contractSchemas';
import { registerKindPublisher } from '@stufftr/plugins/kindPublishers';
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

registerComponent({
  id: 'str-agenda',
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
      near: {
        type: 'string',
        pattern: GEOHASH_PATTERN,
        description: "Only events around this place: its geohash, e.g. a city's",
      },
      radius: {
        type: 'number',
        exclusiveMinimum: 0,
        description: 'How far from `near`, in km (default 25)',
      },
      nearName: {
        type: 'string',
        description:
          "The place's name, e.g. Berlin: also events without coordinates that name it as a topic or in their location",
      },
      calendar: { type: 'string', description: "One calendar's events: 31924:<pubkey>:<d-tag>" },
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
  properties: ({ tags, postType, manifests, links, ...input }) => ({
    ...input,
    filterBar: true,
    ...listElementFilters({ postType, manifests, links, tags }),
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
