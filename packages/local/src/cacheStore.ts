/**
 * The offline cache (#453): an event store keeping the events its keep plan names, only verified
 * signed ones, in a backend (`/idb`: IndexedDB; `memoryCacheBackend` for tests). It keeps what
 * the user reads anyway (`readThrough`), so it costs no extra download; loading the user's own
 * events ahead (`precacheOwnEvents`) is the app's choice. Each record notes its category, size,
 * last use and the relays known to hold it, for the storage budget (#455) and relay health (#454).
 */

import { fail, ok } from '@stufftr/core/helpers/result';
import { canonicalRelayUrl } from '@stufftr/core/nostr/relays';
import type { FetchFilter, SignedEvent } from '@stufftr/signer';
import type { CacheBackend, CachedRecord } from './cacheBackend';
import { followsIn, type KeepPlan, keepCategory, type References, referencesIn } from './keepPlan';
import { isEphemeral, isNewerVersion, versionKey } from './memoryStore';
import { type EventStore, selectEvents } from './store';

export interface CacheStoreOptions {
  /** Which events to keep; a function, so it follows the signed-in user */
  plan: KeepPlan | (() => KeepPlan);
  /** Checks an event's id and signature; default nostr-tools' `verifyEvent`, loaded when first needed */
  verify?: (event: SignedEvent) => boolean | Promise<boolean>;
  /** Seconds now (tests) */
  now?: () => number;
}

export interface CacheStore extends EventStore {
  /** Removes events by id */
  remove: (ids: string[]) => Promise<void>;
  /** Notes which relays hold (`has`) or lack an event (relay health) */
  noteRelay: (ids: string[], relay: string, has: boolean) => Promise<void>;
  backend: CacheBackend;
}

/** Categories whose records note the relays holding them */
const TRACKED = ['own', 'referenced'];

const isRelay = (from: string | undefined): from is string =>
  !!from && canonicalRelayUrl(from, { own: true }) !== undefined;

const nowSeconds = (): number => Math.floor(Date.now() / 1000);

/** nostr-tools' check, loaded on first use so pages that never cache don't load it */
const verifySignature = async (event: SignedEvent): Promise<boolean> =>
  (await import('nostr-tools/pure')).verifyEvent(event);

/** What the user's cached own events point to, kept up to date as own events are stored */
const referenceIndex = (backend: CacheBackend) => {
  const byPubkey = new Map<string, Promise<{ ids: Set<string>; addresses: Set<string> }>>();
  const add = (refs: { ids: Set<string>; addresses: Set<string> }, event: SignedEvent) => {
    const found = referencesIn(event);
    for (const id of found.ids) refs.ids.add(id);
    for (const address of found.addresses) refs.addresses.add(address);
  };
  return {
    of: (pubkey: string): Promise<References> => {
      let refs = byPubkey.get(pubkey);
      if (!refs) {
        refs = backend
          .candidates({ authors: [pubkey] })
          .then((records) => {
            const found = { ids: new Set<string>(), addresses: new Set<string>() };
            for (const r of records) if (r.event.pubkey === pubkey) add(found, r.event);
            return found;
          })
          .catch(() => ({ ids: new Set<string>(), addresses: new Set<string>() }));
        byPubkey.set(pubkey, refs);
      }
      return refs;
    },
    added: async (event: SignedEvent) => {
      const refs = byPubkey.get(event.pubkey);
      if (refs) add(await refs, event);
    },
  };
};

/** The offline cache over `backend` */
export function cacheStore(backend: CacheBackend, options: CacheStoreOptions): CacheStore {
  const verify = options.verify ?? verifySignature;
  const now = options.now ?? nowSeconds;
  const listeners = new Set<{ filters: FetchFilter[]; onEvent: (e: SignedEvent) => void }>();
  // Module-local state: the user's follows from their cached follow list, by pubkey
  const follows = new Map<string, Promise<string[]>>();
  const references = referenceIndex(backend);

  const cachedFollows = (pubkey: string): Promise<string[]> => {
    let found = follows.get(pubkey);
    if (!found) {
      found = backend
        .get(`3:${pubkey}`)
        .then((record) => (record ? followsIn(record.event) : []))
        .catch(() => []);
      follows.set(pubkey, found);
    }
    return found;
  };

  const planNow = async (): Promise<KeepPlan> => {
    const plan = typeof options.plan === 'function' ? options.plan() : options.plan;
    if (plan.follows || !plan.pubkey) return plan;
    return { ...plan, follows: await cachedFollows(plan.pubkey) };
  };

  const query = async (filters: FetchFilter[]): Promise<SignedEvent[]> => {
    const records = (await Promise.all(filters.map((f) => backend.candidates(f)))).flat();
    const events = selectEvents(
      records.map((r) => r.event),
      filters
    );
    const used = new Set(events.map((e) => e.id));
    await backend.touch(
      records.filter((r) => used.has(r.event.id)).map((r) => r.key),
      now()
    );
    return events;
  };

  /** Adds or removes `relay` in a record's `seenOn` */
  const withRelay = (record: CachedRecord, relay: string, has: boolean): CachedRecord => {
    const seenOn = (record.seenOn ?? []).filter((r) => r !== relay);
    return { ...record, seenOn: has ? [...seenOn, relay] : seenOn };
  };

  /** The same event, seen on another relay: notes the relay (own and referenced events) */
  const relayNoted = (current: CachedRecord, from?: string): CachedRecord | undefined =>
    TRACKED.includes(current.category) && isRelay(from) && !current.seenOn?.includes(from)
      ? withRelay(current, from, true)
      : undefined;

  /** A new record for `event`, or undefined when the plan doesn't keep it */
  const newRecord = async (
    event: SignedEvent,
    from?: string
  ): Promise<CachedRecord | 'invalid' | undefined> => {
    const plan = await planNow();
    const refs = plan.pubkey ? await references.of(plan.pubkey) : undefined;
    const category = keepCategory(event, plan, refs);
    if (!category) return undefined;
    if (!(await verify(event))) return 'invalid';
    const at = now();
    const record: CachedRecord = {
      key: versionKey(event),
      event,
      category,
      storedAt: at,
      usedAt: at,
      size: JSON.stringify(event).length,
    };
    return TRACKED.includes(category) && isRelay(from) ? { ...record, seenOn: [from] } : record;
  };

  /**
   * The record to store for `event`; undefined when nothing changes (ephemeral, not in the plan,
   * older), `invalid` when its signature doesn't check
   */
  const recordFor = async (
    event: SignedEvent,
    current: CachedRecord | undefined,
    from?: string
  ): Promise<CachedRecord | 'invalid' | undefined> => {
    if (isEphemeral(event.kind)) return undefined;
    if (current?.event.id === event.id) return relayNoted(current, from);
    if (current && !isNewerVersion(event, current.event)) return undefined;
    return newRecord(event, from);
  };

  const stored = async (event: SignedEvent, record: CachedRecord) => {
    if (record.category === 'own') await references.added(event);
    if (event.kind === 3) follows.delete(event.pubkey);
    for (const { filters, onEvent } of listeners) {
      if (selectEvents([event], filters).length > 0) onEvent(event);
    }
  };

  return {
    name: 'cache',
    capabilities: { deletion: true, private: false, offline: true },
    backend,
    query: async (filters, queryOptions) => {
      try {
        const events = await query(filters.filter((f) => !f.search));
        queryOptions?.onUpdate?.(events);
        return ok(events);
      } catch (error) {
        return fail(error as Error);
      }
    },
    subscribe: (filters, onEvent) => {
      const listener = { filters, onEvent };
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    publish: async (event, publishOptions) => {
      try {
        const current = await backend.get(versionKey(event));
        const record = await recordFor(event, current, publishOptions?.from);
        if (record === 'invalid') return fail('Invalid signature');
        if (!record) return ok({ store: 'cache' });
        await backend.put(record);
        if (current?.event.id !== event.id) await stored(event, record);
        return ok({ store: 'cache' });
      } catch (error) {
        return fail(error as Error);
      }
    },
    remove: async (ids) => {
      const records = await backend.candidates({ ids });
      await backend.remove(records.filter((r) => ids.includes(r.event.id)).map((r) => r.key));
    },
    noteRelay: async (ids, relay, has) => {
      for (const record of await backend.candidates({ ids })) {
        if (!ids.includes(record.event.id)) continue;
        if ((record.seenOn ?? []).includes(relay) === has) continue;
        await backend.put(withRelay(record, relay, has));
      }
    },
  };
}
