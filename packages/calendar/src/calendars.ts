/**
 * @stufftr/calendar - Calendars (NIP-52 kind 31924): named lists of calendar events, anyone's.
 * Creating and editing them is @stufftr/list's (`CALENDAR_LISTS`), reading one's events every
 * list's `$list` (`resolveLists`); here: which manifests make such events. No DOM dependencies.
 */

import { getFieldTargets } from '@stufftr/manifest/manifestMappings';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { ALL_DAY_EVENT_KIND, TIMED_EVENT_KIND } from '@stufftr/plugin-date';

/** Whether a manifest publishes calendar events (kind 31922 or 31923) */
export const publishesCalendarEvents = (manifest: NostrPostManifest): boolean =>
  manifest.fields.some((field) =>
    getFieldTargets(field).some(
      (target) => target.kind === ALL_DAY_EVENT_KIND || target.kind === TIMED_EVENT_KIND
    )
  );
