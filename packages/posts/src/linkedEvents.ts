/** A post's linked events: the author's events of the manifest's other kinds that refer to it */

import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import { getManifestAvailableKinds } from '@stufftr/manifest/manifestMappings';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { fetchEvents } from '@stufftr/signer';

// Module state: found events by post id, for the session
const found = new Map<string, DisplayableEvent[]>();

/** The post's linked events; [] when the manifest makes only its own kind, or none is found */
export async function fetchLinkedEvents(
  event: DisplayableEvent,
  manifest: NostrPostManifest
): Promise<DisplayableEvent[]> {
  const { id, kind, pubkey } = event;
  const kinds = getManifestAvailableKinds(manifest).filter((k) => k !== kind);
  if (!id || !kind || !pubkey || kinds.length === 0) return [];
  const known = found.get(id);
  if (known) return known;
  const filter = { kinds, '#e': [id], authors: [pubkey], limit: 10 };
  const events = await fetchEvents(filter, undefined, { waitForAll: true }).catch(() => []);
  if (events.length > 0) found.set(id, events);
  return events;
}
