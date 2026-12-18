/**
 * @stufftr/calendar/components - The calendar's components for dashboards (#458), registered as
 * stubs: their elements (`/web`) load when a dashboard places one
 */

import { tagFiltersOf } from '@stufftr/core/nostr/tags';
import { registerComponent, strictInput } from '@stufftr/plugins/components';

const load = () => import('./web');
const texts = { type: 'array', items: { type: 'string' } };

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
    calendar: { type: 'string', description: "One calendar's events: 31924:<pubkey>:<d-tag>" },
    relays: texts,
  }),
  output: {
    type: 'object',
    properties: { from: { type: 'string' }, view: { enum: ['list', 'month'] } },
  },
  properties: ({ tags, ...input }) => ({
    ...input,
    ...(tags === undefined ? {} : { tagFilters: tagFiltersOf(tags) }),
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
    },
    { required: ['address'] }
  ),
});
