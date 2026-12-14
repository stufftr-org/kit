/**
 * @stufftr/plugin-venue - The venue's actions (#598, ADR-0020)
 *
 * - `create-venue-page`: declared by a manifest (`actions`), before publishing: creates or updates
 *   the venue's wiki page (the venue hub) from OpenStreetMap and links the post to it. The author
 *   chooses at every publish (its summary, `<str-venue-wiki-publish>`), unless the declaration
 *   requires it; an existing page is linked either way.
 * - `venue-resolve`: a field action: a place read from JSON ("JAM, Bangkok") is looked up on
 *   OpenStreetMap (`venueJson.ts`).
 */

import type { PublishStepAction, ResolveAction } from '@stufftr/plugins/actions';
import type { VenueData } from './core';
import { parseVenueJson } from './venueJson';
import { syncsVenuePage } from './wikiEntity';

/** The id manifests declare it by */
export const CREATE_VENUE_PAGE = 'create-venue-page';

export const createVenuePageAction: PublishStepAction = {
  id: CREATE_VENUE_PAGE,
  label: "Create or update the venue's page",
  trigger: 'beforePublish',
  input: {
    type: 'object',
    required: ['field'],
    properties: {
      /** The venue field (with `input.wikiEntity`, the page's entity manifest) */
      field: { type: 'string' },
      /** Ticked unless the author unticks it; default yes */
      default: { type: 'boolean' },
      /** No opt-out */
      required: { type: 'boolean' },
    },
    additionalProperties: false,
  },
  output: { events: [{ kind: 30818, requiredTags: ['d'] }] },
  needs: { consent: ['sign-events'] },
  tagName: 'str-venue-wiki-publish',
  run: async ({ value, field, input, enabled, publish }) => {
    if (!field?.input?.wikiEntity || !value || typeof value !== 'object') return undefined;
    const venue = value as VenueData;
    // Only an exact place gets a venue wiki page
    if (venue.level && venue.level !== 'place') return undefined;
    const { syncVenueEntity } = await import('./wikiSync');
    const sync = syncsVenuePage(field, input, enabled);
    return { tags: await syncVenueEntity(venue, field, { sync, publish }) };
  },
};

export const venueResolveAction: ResolveAction = {
  id: 'venue-resolve',
  label: 'Find the place on OpenStreetMap',
  field: 'venue',
  trigger: 'resolve',
  run: ({ value, field }) => parseVenueJson(value, field),
};

export const venueActions: [PublishStepAction, ResolveAction] = [
  createVenuePageAction,
  venueResolveAction,
];
