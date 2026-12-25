/**
 * Sending dropped events again (#454): the republish rule decides what goes (read every relay
 * first, skip what is newer anywhere; profiles, follow lists and relay lists only when ticked),
 * and spaced publishing sends it.
 */

import type { FetchFilter, SignedEvent } from '@stufftr/signer';
import { deletionFilters, withoutDeleted } from './deletions';
import type { HealthReport } from './relayHealth';
import { publishSpaced, type SpacedOptions, type SpacedResult } from './relays/publishSpaced';
import { queryRelays } from './relays/quorum';
import {
  checkItems,
  type NewerState,
  type RepublishItem,
  republishItems,
  tickedByDefault,
} from './relays/republish';

/** A planned re-upload: each item with whether a newer version exists and whether it's ticked */
export interface ReuploadPlan {
  items: RepublishItem[];
  states: NewerState[];
  ticked: boolean[];
}

/**
 * What to send again: the events relays dropped, to `relays` (the user's choice, e.g. another
 * relay) or else back to the relays that dropped them. Every relay is read first (republish
 * rule): anything with a newer version anywhere is left out, and profiles, follow lists and
 * relay lists are not ticked unless the user ticks them. So is what the user asked to delete
 * (their deletion request on any of the relays, NIP-09): a relay honouring it dropped it.
 */
export async function planReupload(
  report: HealthReport,
  options: {
    relays?: string[];
    /** Reads an address from relays, every relay answering; default `queryRelays(…, { all })` */
    query?: (filter: FetchFilter, relays: readonly string[]) => Promise<SignedEvent[] | null>;
  } = {}
): Promise<ReuploadPlan> {
  const droppedBy = new Map<string, string[]>();
  const events = new Map<string, SignedEvent>();
  for (const r of report.relays) {
    for (const e of r.missing) {
      events.set(e.id, e);
      droppedBy.set(e.id, [...(droppedBy.get(e.id) ?? []), r.relay]);
    }
  }
  // Read every relay the report checked too: a newer version anywhere means don't send
  const everywhere = report.relays.map((r) => r.relay);
  const query =
    options.query ??
    ((filter, relays) =>
      queryRelays([filter], [...new Set([...relays, ...everywhere])], { all: true }));
  const dropped = [...events.values()];
  const asked = [...new Set([...everywhere, ...(options.relays ?? [])])];
  const deletions = await Promise.all(deletionFilters(dropped).map((f) => query(f, asked)));
  const kept = withoutDeleted(
    dropped,
    deletions.flatMap((found) => found ?? [])
  );
  const items = republishItems(kept, options.relays ?? []).map((item) =>
    options.relays ? item : { ...item, relays: droppedBy.get(item.event.id) ?? [] }
  );
  const states = await checkItems(items, query);
  return {
    items,
    states,
    ticked: items.map((item, i) => tickedByDefault(item.kind, states[i] ?? 'unknown')),
  };
}

/** Sends the ticked items to their relays, spaced out; one result per event and relay */
export async function reupload(
  plan: ReuploadPlan,
  options: SpacedOptions = {}
): Promise<SpacedResult[]> {
  const byRelays = new Map<string, SignedEvent[]>();
  plan.items.forEach((item, i) => {
    if (!plan.ticked[i] || item.relays.length === 0) return;
    const key = item.relays.join(' ');
    byRelays.set(key, [...(byRelays.get(key) ?? []), item.event]);
  });
  const results = await Promise.all(
    [...byRelays].map(([relays, events]) => publishSpaced(events, relays.split(' '), options))
  );
  return results.flat();
}
