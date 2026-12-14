/**
 * A venue field's wiki page as the manifest declares it (#598): a `create-venue-page` action whose
 * input names the field, with `default` (ticked at first) and `required` (no opt-out).
 */

import type { ManifestAction } from '@stufftr/manifest/types';
import { CREATE_VENUE_PAGE } from '@stufftr/plugin-venue';

export interface VenuePageSettings {
  /** Publishing offers to create or update the venue's page */
  declared: boolean;
  default: boolean;
  required: boolean;
}

const isFor = (action: ManifestAction, fieldId: string) =>
  action.action === CREATE_VENUE_PAGE && action.input?.field === fieldId;

/** The venue page settings of a field, from the manifest's actions */
export function venuePageOf(
  actions: readonly ManifestAction[],
  fieldId: string
): VenuePageSettings {
  const found = actions.find((a) => isFor(a, fieldId));
  return {
    declared: found !== undefined,
    default: found?.input?.default !== false,
    required: found?.input?.required === true,
  };
}

/** The actions with the field's venue page declaration set, or removed when not declared */
export function withVenuePage(
  actions: readonly ManifestAction[],
  fieldId: string,
  settings: VenuePageSettings
): ManifestAction[] {
  const others = actions.filter((a) => !isFor(a, fieldId));
  if (!settings.declared) return others;
  const input: Record<string, unknown> = { field: fieldId };
  if (!settings.default) input.default = false;
  if (settings.required) input.required = true;
  const id = actions.find((a) => isFor(a, fieldId))?.id ?? `${fieldId}-page`;
  return [...others, { id, action: CREATE_VENUE_PAGE, trigger: 'beforePublish', input }];
}

/**
 * The examples' declarations for venue fields with a page (`input.wikiEntity`): publishing
 * offers to create or update each venue's page, unticked at first; an existing page is linked
 * either way (#668)
 */
export const venuePageActions = (...fieldIds: string[]): ManifestAction[] =>
  fieldIds.reduce<ManifestAction[]>(
    (actions, fieldId) =>
      withVenuePage(actions, fieldId, { declared: true, default: false, required: false }),
    []
  );
