/**
 * Event stores: where events are read from and published to. Relays are the default
 * (`relayStore`); an offline cache and, later, private stores implement the same interface, so
 * views, composers and the outbox work with any of them (#459).
 *
 * Every read in stufftr goes through `fetchEvents` (`@stufftr/signer`). `readThrough`
 * makes a store one of its read sources, so feeds, views and domains read from it beside the
 * relays without changes of their own.
 */

import { newestFirst } from '@stufftr/core/helpers/compare';
import type { Result } from '@stufftr/core/helpers/result';
import {
  addReadSource,
  type FetchFilter,
  matchesFilter,
  type SignedEntry,
  type SignedEvent,
  type SignedPublishResult,
} from '@stufftr/signer';

/** What a store can do, so a UI can say it and pick one */
export interface StoreCapabilities {
  /** Events can be removed from it */
  deletion: boolean;
  /** Only the user (or their group) can read it: never repost from it to a public store */
  private: boolean;
  /** It answers without a network */
  offline: boolean;
}

export interface StoreQueryOptions {
  /** All events so far, newest first, each time more arrive */
  onUpdate?: (events: SignedEvent[]) => void;
  /** Every source's answer, not only the first (relays: `fetchEvents`' `waitForAll`) */
  waitForAll?: boolean;
}

export interface StorePublishOptions {
  /** Relays meant for this event (a relay store sends there; others ignore it) */
  relays?: string[];
  /** Where the event came from: a relay URL, or `publish` (a local store notes the relay) */
  from?: string;
}

/** Where a published event went */
export interface StorePublished {
  /** The store's name */
  store: string;
  /** The relays that accepted it (relay stores) */
  accepted?: string[];
}

/** Where events are read from and published to */
export interface EventStore {
  /** Shown where an event came from, e.g. `relays`, `cache` */
  name: string;
  capabilities: StoreCapabilities;
  /** Its events matching any of the filters, newest first */
  query: (filters: FetchFilter[], options?: StoreQueryOptions) => Promise<Result<SignedEvent[]>>;
  /** Whether it has returned or kept the event in this session */
  has?: (id: string) => boolean;
  /** Calls `onEvent` with each new matching event until the returned function is called */
  subscribe: (filters: FetchFilter[], onEvent: (event: SignedEvent) => void) => () => void;
  /** Calls `listener` when anything in it may have changed, also what was removed */
  onChange?: (listener: () => void) => () => void;
  /** Keeps or sends a signed event */
  publish: (event: SignedEvent, options?: StorePublishOptions) => Promise<Result<StorePublished>>;
}

/** Events newest first, each filter's `limit` applied, without duplicates */
export function selectEvents(events: Iterable<SignedEvent>, filters: FetchFilter[]): SignedEvent[] {
  const all = [...events].sort(newestFirst);
  const found = new Map<string, SignedEvent>();
  for (const filter of filters) {
    const matching = all.filter((event) => matchesFilter(event, filter));
    for (const event of filter.limit ? matching.slice(0, filter.limit) : matching) {
      found.set(event.id, event);
    }
  }
  return [...found.values()].sort(newestFirst);
}

export interface ReadThroughOptions {
  /**
   * Which events the store keeps: events relays returned (`from` is the relay URL) and events
   * the user published (`from` is `publish`). Default: all.
   */
  keep?: (event: SignedEvent, from: string) => boolean;
}

/**
 * Makes `store` a read source of every `fetchEvents`: its events answer reads beside the relays
 * (offline, alone), and it keeps what relays return and what the user publishes. Returns the
 * function that stops it.
 */
export function readThrough(store: EventStore, options: ReadThroughOptions = {}): () => void {
  return addReadSource({
    name: store.name,
    query: async (filters) => {
      const found = await store.query(filters);
      return found.success ? found.data : [];
    },
    keep: (event, from) => {
      if (options.keep && !options.keep(event, from)) return;
      void store.publish(event, { from });
    },
  });
}

/**
 * The outbox's `publish` job sending to `store` instead of the relays (`createOutbox(storage,
 * { publish: publishTo(store) })`): linked events first, as `publishSignedEvents` does, each
 * with the relays its entry names
 */
export const publishTo =
  (store: EventStore) =>
  async (entries: SignedEntry[]): Promise<SignedPublishResult[]> => {
    const results: SignedPublishResult[] = [];
    for (const { event, relays } of [...entries].reverse()) {
      const sent = await store.publish(event, { relays: relays.length ? relays : undefined });
      results.push(
        sent.success
          ? { id: event.id, ok: true }
          : { id: event.id, ok: false, error: sent.error.message }
      );
    }
    return results.reverse();
  };
