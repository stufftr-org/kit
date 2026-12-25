/**
 * @stufftr/calendar/components - The calendar's components for dashboards (#458), registered as
 * stubs: their elements (`/web`) load when a dashboard places one
 */

import { registerKindPostType } from '@stufftr/manifest/kindPostTypes';
import { listElementFilters } from '@stufftr/manifest/listFilters';
import { registerComponent, strictInput } from '@stufftr/plugins/components';
import { listSourceInput, manifestRelays, texts } from '@stufftr/plugins/contractSchemas';
import { CALENDAR_EVENT_ENVELOPE } from './calendarManifest';

// Calendar events (31922, 31923) without a post type of their own are drawn with it (#698)
registerKindPostType(CALENDAR_EVENT_ENVELOPE);

const load = () => import('./web');

registerComponent({
  id: 'str-agenda',
  tagName: 'str-calendar-agenda',
  load,
  input: strictInput({
    from: { type: 'string', description: 'First day, YYYY-MM-DD; default today' },
    days: { type: 'integer', minimum: 1, maximum: 366 },
    view: { enum: ['list', 'month'] },
    timeZone: { type: 'string' },
    eventZones: { type: 'boolean' },
    ...listSourceInput,
    calendar: { type: 'string', description: "One calendar's events: 31924:<pubkey>:<d-tag>" },
    manifestRelays,
  }),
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
      relays: texts,
      manifestRelays,
    },
    { required: ['address'] }
  ),
});
