/**
 * @stufftr/render/manifestSearch - Finding published manifests by name or address in a menu's "New"
 * (`registerMenuSearch(manifestMenuSearch())`, #718). Most relays can't search text, so the
 * newest ones with a type label are read and matched here; `limit` says how many.
 */

import { parseAddress } from '@stufftr/core/nostr/address';
import type { UnsignedNostrEvent } from '@stufftr/core/nostr/event';
import { eventToEnvelope } from '@stufftr/manifest/envelopeNostr';
import { fetchManifestAt } from '@stufftr/manifest/lookup';
import { NIP78_KIND } from '@stufftr/manifest/nip78';
import { MANIFEST_SEARCH, type MenuResult, type MenuSearch } from '@stufftr/plugins/menu';
import { getDefaultRelays } from '@stufftr/posts';
import { fetchEvents } from '@stufftr/signer';
import { MANIFEST_LIST_FILTER } from './manifestListing';

/** The start of an author's key, so two manifests of the same name can be told apart */
const author = (pubkey: string): string => `${pubkey.slice(0, 8)}…`;

/** Those of `events` whose manifest's name or description has `query`, the newest of each address */
export function matchingManifests(
  events: readonly UnsignedNostrEvent[],
  query: string
): MenuResult[] {
  const wanted = query.trim().toLowerCase();
  const found = new Map<string, MenuResult>();
  for (const event of [...events].sort((a, b) => b.created_at - a.created_at)) {
    const d = event.tags.find(([name]) => name === 'd')?.[1] ?? '';
    const id = `${event.kind}:${event.pubkey}:${d}`;
    if (found.has(id)) continue;
    const metadata = eventToEnvelope(event)?.metadata;
    const label = metadata?.name?.trim();
    if (!label) continue;
    const text = `${label} ${metadata?.description ?? ''}`.toLowerCase();
    if (text.includes(wanted)) found.set(id, { id, label, note: author(event.pubkey) });
  }
  return [...found.values()];
}

/** The search; a result's id is the manifest's address (`src` of `<str-dashboard>`) */
export function manifestMenuSearch(
  options: { label?: string; relays?: string[]; limit?: number } = {}
): MenuSearch {
  // Read once for all that is typed; again when nothing came
  let newest: Promise<readonly UnsignedNostrEvent[]> | undefined;
  const read = async () => {
    const events = await fetchEvents(
      { kinds: [NIP78_KIND], ...MANIFEST_LIST_FILTER, limit: options.limit ?? 200 },
      options.relays ?? getDefaultRelays()
    );
    if (events.length === 0) newest = undefined;
    return events;
  };
  return {
    id: MANIFEST_SEARCH,
    label: options.label ?? 'Manifests',
    search: async (query) => {
      const address = query.trim();
      if (parseAddress(address)) {
        const name = (await fetchManifestAt(address, options.relays))?.metadata?.name;
        return name ? [{ id: address, label: name }] : [];
      }
      newest ??= read();
      return matchingManifests(await newest, query);
    },
  };
}
