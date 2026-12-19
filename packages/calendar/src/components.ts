/**
 * @stufftr/calendar/components - The calendar's components for dashboards (#458), registered as
 * stubs: their elements (`/web`) load when a dashboard places one
 */

import { registerKindPostType } from '@stufftr/manifest/kindPostTypes';
import { type ListSource, listLinkFilters, listTagFilters } from '@stufftr/manifest/listFilters';
import { SCOPE_FILTERS } from '@stufftr/manifest/listScope';
import { registerComponent, strictInput } from '@stufftr/plugins/components';
import { CALENDAR_EVENT_ENVELOPE } from './calendarManifest';

// Calendar events (31922, 31923) without a post type of their own are drawn with it (#698)
registerKindPostType(CALENDAR_EVENT_ENVELOPE);

const load = () => import('./web');
const texts = { type: 'array', items: { type: 'string' } };
/** Removable filters (#700): `true` locks all of them, or the names of those locked */
const lockFilters = {
  anyOf: [
    { type: 'boolean' },
    { type: 'array', items: { type: 'string', enum: [...SCOPE_FILTERS] }, uniqueItems: true },
  ],
  description:
    'Filters the reader may not remove or change: true for all, or names of authors, area, topic, calendar',
};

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
    postType: { type: 'string', description: "A post type's manifest address (30078:…)" },
    authors: {
      anyOf: [{ type: 'string' }, texts],
      description: 'Pubkeys, or addresses of lists of people (30000:…)',
    },
    tags: {
      type: 'object',
      additionalProperties: { anyOf: [{ type: 'string' }, texts] },
      description: 'Tag values by tag name, e.g. {"t": "punk"}',
    },
    kinds: { type: 'array', items: { type: 'integer' } },
    manifests: { ...texts, description: 'Manifest ids: posts made with any of them' },
    links: {
      anyOf: [{ type: 'string' }, texts],
      description:
        'Addresses, event ids or i values (NIP-73) the events link to, any of them (an entity page: /host/event/links)',
    },
    label: { type: 'string', description: "The list's heading" },
    calendar: { type: 'string', description: "One calendar's events: 31924:<pubkey>:<d-tag>" },
    relays: texts,
    lockFilters,
  }),
  output: {
    type: 'object',
    properties: { from: { type: 'string' }, view: { enum: ['list', 'month'] } },
  },
  viewOnly: true,
  properties: ({ tags, postType, manifests, links, ...input }) => {
    const source: ListSource = { postType, manifests, links, tags };
    const given = Object.values(source).some((value) => value !== undefined);
    const filters = given
      ? { tagFilters: listTagFilters(source), linkFilters: listLinkFilters(source) }
      : {};
    return { ...input, filterBar: true, ...filters };
  },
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
    },
    { required: ['address'] }
  ),
});
