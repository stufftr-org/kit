/**
 * The relays as an event store: today's behaviour, the default. Reads go through `fetchEvents`
 * (so the read sources answer too), subscriptions over the shared relay connections, publishing
 * through `publishToRelays`.
 */

import { fail, ok } from '@stufftr/core/helpers/result';
import {
  DEFAULT_RELAYS,
  type FetchFilter,
  fetchEvents,
  getPublishRelays,
  keepEvent,
  matchesFilter,
  publishToRelays,
  type SignedEvent,
  subscribeToRelay,
} from '@stufftr/signer';
import type { EventStore } from './store';

export interface RelayStoreOptions {
  /** Relays to read; default `DEFAULT_RELAYS` */
  relays?: string[];
  /** Relays to publish to; default the author's write relays (`getPublishRelays`) */
  publishRelays?: string[];
}

/** Subscribes on each relay, each event once, only events matching the filters */
const subscribeRelays = (
  relays: string[],
  filters: FetchFilter[],
  onEvent: (event: SignedEvent) => void
): (() => void) => {
  const seen = new Set<string>();
  const stops = relays.map((relay) =>
    subscribeToRelay(relay, filters, {
      onEvent: (raw) => {
        const event = raw as SignedEvent;
        if (seen.has(event.id) || !filters.some((f) => matchesFilter(event, f))) return;
        seen.add(event.id);
        keepEvent(event, relay);
        onEvent(event);
      },
      onEose: () => {},
      onClosed: () => {},
      onError: () => {},
    })
  );
  return () => {
    for (const stop of stops) stop();
  };
};

/** The relays as an event store */
export function relayStore(options: RelayStoreOptions = {}): EventStore {
  const relays = options.relays ?? DEFAULT_RELAYS;
  return {
    name: 'relays',
    capabilities: { deletion: false, private: false, offline: false },
    query: async (filters, queryOptions) => {
      try {
        return ok(await fetchEvents(filters, relays, queryOptions));
      } catch (error) {
        return fail(error as Error);
      }
    },
    subscribe: (filters, onEvent) => subscribeRelays(relays, filters, onEvent),
    publish: async (event, publishOptions) => {
      try {
        const targets =
          publishOptions?.relays ?? options.publishRelays ?? (await getPublishRelays(event.pubkey));
        const sent = await publishToRelays(event, targets);
        const accepted = sent.results.filter((r) => r.ok).map((r) => r.relay);
        if (accepted.length > 0) return ok({ store: 'relays', accepted });
        return fail(sent.results.find((r) => r.error)?.error ?? 'No relay accepted it');
      } catch (error) {
        return fail(error as Error);
      }
    },
  };
}
