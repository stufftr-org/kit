/**
 * The gig app's own data: its artist, gig and media manifests (envelopes, #698) and genres.
 * App-specific (they stay in the example, AGENTS.md "Packages are the product"); everything else
 * comes from the packages. `registerGigManifests()` registers them, so the performer picker, the
 * lists' "Add" and manifests extending them find them by id.
 */

import { CALENDAR_EVENT_ENVELOPE } from '@stufftr/calendar';
import { builtInPost } from '@stufftr/manifest/envelopeLoader';
import { registeredEnvelope } from '@stufftr/manifest/envelopeRegistry';
import { registerManifest } from '@stufftr/manifest/registered';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { ARTIST_ENVELOPE } from './artistManifest';
import { EVENT_MEDIA_ENVELOPE } from './eventMediaManifest';
import { GIG_ENVELOPE } from './gigManifest';

export const EVENT_MEDIA_MANIFEST: NostrPostManifest = builtInPost(EVENT_MEDIA_ENVELOPE);
export const ARTIST_MANIFEST: NostrPostManifest = builtInPost(ARTIST_ENVELOPE);
// The gig extends the calendar event of `@stufftr/calendar`
export const GIG_MANIFEST: NostrPostManifest = builtInPost(GIG_ENVELOPE, [CALENDAR_EVENT_ENVELOPE]);

/** Registers the envelopes, so pickers, "Add" and manifests extending them find them by id */
export function registerGigManifests(): void {
  // The gig's parent first, also where calendar's components didn't register it
  if (!registeredEnvelope(CALENDAR_EVENT_ENVELOPE.id)) registerManifest(CALENDAR_EVENT_ENVELOPE);
  for (const envelope of [EVENT_MEDIA_ENVELOPE, ARTIST_ENVELOPE, GIG_ENVELOPE]) {
    registerManifest(envelope);
  }
}
