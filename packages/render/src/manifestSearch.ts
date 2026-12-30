/**
 * @stufftr/render/manifestSearch - Finding published manifests by name or address in a menu's "New"
 * (`registerMenuSearch(manifestMenuSearch())`, #718). Most relays can't search text, so the
 * newest ones with a type label are read and matched here; `limit` says how many.
 */

import { parseAddress } from '@stufftr/core/nostr/address';
import type { UnsignedNostrEvent } from '@stufftr/core/nostr/event';
import type { Envelope } from '@stufftr/manifest/envelope';
import { eventToEnvelope } from '@stufftr/manifest/envelopeNostr';
import { fetchManifestAt } from '@stufftr/manifest/lookup';
import { MANIFEST_TYPE_FILTER, NIP78_KIND } from '@stufftr/manifest/nip78';
import { MANIFEST_SEARCH, type MenuResult, type MenuSearch } from '@stufftr/plugins/menu';
import { getDefaultRelays } from '@stufftr/posts';
import { fetchEvents, knownPublicKey } from '@stufftr/signer';
import { MANIFEST_LIST_FILTER } from './manifestListing';

/** The start of an author's key, so two manifests of the same name can be told apart */
const author = (pubkey: string): string => `${pubkey.slice(0, 8)}…`;

/** Whether a manifest's name or description has `wanted` (lower case) */
const says = (metadata: Envelope['metadata'], wanted: string): boolean =>
  `${metadata?.name ?? ''} ${metadata?.description ?? ''}`.toLowerCase().includes(wanted);

/** The drafts whose name or description has `query` */
const matchingDrafts = (
  drafts: readonly { address: string; manifest: Envelope }[],
  query: string,
  note?: string
): MenuResult[] =>
  drafts
    .filter(({ manifest }) => says(manifest.metadata, query.trim().toLowerCase()))
    .map(({ address, manifest }) => ({
      id: address,
      label: manifest.metadata?.name?.trim() || manifest.id,
      ...(note ? { note } : {}),
    }));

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
    if (says(metadata, wanted)) found.set(id, { id, label, note: author(event.pubkey) });
  }
  return [...found.values()];
}

/**
 * The reader's own published post types, e.g. to share something into one (#1005), for
 * `<str-search-box>`: listed at once. A result's id is its address (`postType` of `<str-post>`)
 */
export function ownPostTypeSearch({
  label = 'Post types',
  relays,
}: {
  label?: string;
  relays?: string[];
} = {}): Omit<MenuSearch, 'id'> & { near: MenuSearch['search'] } {
  // Read once for all that is typed; again for somebody else, or when nothing came
  let read: { pubkey: string; events: Promise<readonly UnsignedNostrEvent[]> } | undefined;
  const mine = async (pubkey: string) => {
    if (read?.pubkey !== pubkey) {
      const filter = { ...MANIFEST_TYPE_FILTER, authors: [pubkey] };
      read = { pubkey, events: fetchEvents(filter, relays ?? getDefaultRelays()) };
    }
    const events = await read.events.catch(() => []);
    if (events.length === 0) read = undefined;
    return events;
  };
  return {
    label,
    near: async (query) => {
      const pubkey = knownPublicKey();
      if (!pubkey) return [];
      return matchingManifests(await mine(pubkey), query).map(({ id, label: name }) => ({
        id,
        label: name,
      }));
    },
    search: async () => [],
  };
}

/** The search; a result's id is the manifest's address (`src` of `<str-dashboard>`) */
export function manifestMenuSearch(
  options: {
    label?: string;
    relays?: string[];
    limit?: number;
    /** The user's drafts of manifests, found first; `note` says that they are drafts */
    drafts?: {
      note: string;
      read: () => Promise<readonly { address: string; manifest: Envelope }[]>;
    };
  } = {}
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
      const drafts = matchingDrafts(
        (await options.drafts?.read()) ?? [],
        query,
        options.drafts?.note
      );
      const known = new Set(drafts.map(({ id }) => id));
      const published = matchingManifests(await newest, query);
      return [...drafts, ...published.filter(({ id }) => !known.has(id))];
    },
  };
}
