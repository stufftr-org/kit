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
import { MEDIA_POST_ENVELOPE } from '@stufftr/plugin-media';
import { ARTIST_ENVELOPE } from './artistManifest';
import { EVENT_MEDIA_ENVELOPE } from './eventMediaManifest';
import { GIG_ENVELOPE } from './gigManifest';

// The event's photos and videos extend the photos and videos post type of `@stufftr/plugin-media`
export const EVENT_MEDIA_MANIFEST: NostrPostManifest = builtInPost(EVENT_MEDIA_ENVELOPE, [
  MEDIA_POST_ENVELOPE,
]);
export const ARTIST_MANIFEST: NostrPostManifest = builtInPost(ARTIST_ENVELOPE);
// The gig extends the calendar event of `@stufftr/calendar`
export const GIG_MANIFEST: NostrPostManifest = builtInPost(GIG_ENVELOPE, [CALENDAR_EVENT_ENVELOPE]);

/** Registers the envelopes, so pickers, "Add" and manifests extending them find them by id */
export function registerGigManifests(): void {
  // The parents first (the gig's, the media's), also where their packages didn't register them
  for (const parent of [CALENDAR_EVENT_ENVELOPE, MEDIA_POST_ENVELOPE]) {
    if (!registeredEnvelope(parent.id)) registerManifest(parent);
  }
  for (const envelope of [EVENT_MEDIA_ENVELOPE, ARTIST_ENVELOPE, GIG_ENVELOPE]) {
    registerManifest(envelope);
  }
}
