/**
 * The republish rule: before sending a signed copy again, read every relay (the app's and the
 * author's NIP-65 write relays) and skip anything with a newer version anywhere, so an old copy
 * never rolls back a profile, follow list, relay list or other replaceable event. Profiles,
 * follows and relay lists go only when the user asks (#469).
 *
 * Ported from nostr-shard-signer (MIT, `bunker/src/lib/republish.ts` and `backupEvents.ts`; its
 * issues #146, #157), without the signer's own kinds (vaults, counter, link pointers).
 */

import { dTagOf } from '@stufftr/core/nostr/tags';
import type { FetchFilter, SignedEvent } from '@stufftr/signer';
import { isNewerVersion, versionKey } from '../memoryStore';

/** What an event is, for the republish rule */
export type RepublishKind = 'profile' | 'follows' | 'relays' | 'other';

/** Whether a newer version is on the relays: no, yes, or couldn't check */
export type NewerState = 'none' | 'newer' | 'unknown';

export interface RepublishItem {
  event: SignedEvent;
  kind: RepublishKind;
  /** Where it goes: the app's relays, plus the author's own write relays */
  relays: string[];
}

export function republishKind(event: SignedEvent): RepublishKind {
  if (event.kind === 0) return 'profile';
  if (event.kind === 3) return 'follows';
  if (event.kind === 10002) return 'relays';
  return 'other';
}

/** The newest event per address (NIP-01: newest wins; the lower id on a tie) */
export function newestPerAddress(events: readonly SignedEvent[]): SignedEvent[] {
  const best = new Map<string, SignedEvent>();
  for (const event of events) {
    const key = versionKey(event);
    const had = best.get(key);
    if (!had || isNewerVersion(event, had)) best.set(key, event);
  }
  return [...best.values()];
}

/** The relays each author writes to, from their NIP-65 lists (kind 10002): wss only, at most 10 */
export function writeRelaysOf(events: readonly SignedEvent[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const event of newestPerAddress(events.filter((e) => e.kind === 10002))) {
    const urls = event.tags
      .filter(
        (t) => t[0] === 'r' && typeof t[1] === 'string' && (t[2] === undefined || t[2] === 'write')
      )
      .map((t) => (t[1] as string).trim())
      .filter((u) => /^wss:\/\/[^\s]+$/.test(u) && u.length <= 200);
    out.set(event.pubkey, [...new Set(urls)].slice(0, 10));
  }
  return out;
}

/** The address an event replaces: kind and author, plus `d` for addressable kinds; else its id */
export function addressFilter(event: SignedEvent): FetchFilter {
  const replaceable =
    event.kind === 0 || event.kind === 3 || (event.kind >= 10000 && event.kind < 20000);
  const addressable = event.kind >= 30000 && event.kind < 40000;
  if (!replaceable && !addressable) return { ids: [event.id] };
  const filter: FetchFilter = { kinds: [event.kind], authors: [event.pubkey] };
  if (!addressable) return filter;
  return { ...filter, '#d': [dTagOf(event) ?? ''] };
}

/** Whether `found` (everything at the event's address, from every relay) holds a newer version */
export function newerState(event: SignedEvent, found: readonly SignedEvent[] | null): NewerState {
  if (found === null) return 'unknown';
  return found.some((x) => x.id !== event.id && isNewerVersion(x, event)) ? 'newer' : 'none';
}

/** Each event, newest per address, with its kind and relays */
export function republishItems(
  events: readonly SignedEvent[],
  appRelays: readonly string[],
  relayLists: readonly SignedEvent[] = events
): RepublishItem[] {
  const own = writeRelaysOf(relayLists);
  return newestPerAddress(events).map((event) => ({
    event,
    kind: republishKind(event),
    relays: [...new Set([...appRelays, ...(own.get(event.pubkey) ?? [])])],
  }));
}

/**
 * Ticked by default: only when nothing newer exists, and never profiles, follows and relay lists
 * (the user ticks those)
 */
export function tickedByDefault(kind: RepublishKind, state: NewerState): boolean {
  return state === 'none' && kind === 'other';
}

/** Reads each item's address from its relays (`query` waits for every relay), a few at a time */
export async function checkItems(
  items: readonly RepublishItem[],
  query: (filter: FetchFilter, relays: readonly string[]) => Promise<SignedEvent[] | null>,
  parallel = 4
): Promise<NewerState[]> {
  const states: NewerState[] = items.map(() => 'unknown');
  let next = 0;
  const worker = async () => {
    for (let i = next++; i < items.length; i = next++) {
      const item = items[i];
      if (!item) continue;
      const found = await query(addressFilter(item.event), item.relays).catch(() => null);
      states[i] = newerState(item.event, found);
    }
  };
  await Promise.all(Array.from({ length: Math.min(parallel, items.length) }, worker));
  return states;
}
