/**
 * An event store in memory: for tests, and the rules every local store follows (a newer version
 * of a replaceable or addressable event replaces the older one, an older one is ignored).
 */

import { newestFirst } from '@stufftr/core/helpers/compare';
import { ok } from '@stufftr/core/helpers/result';
import { addressOfEvent, isEphemeralKind, isReplaceableKind } from '@stufftr/core/nostr/address';
import type { FetchFilter, SignedEvent } from '@stufftr/signer';
import { type EventStore, selectEvents } from './store';

/**
 * The key two versions of one event share: `kind:pubkey` (replaceable), `kind:pubkey:d`
 * (addressable), else the event id
 */
export const versionKey = (event: SignedEvent): string =>
  // Not the address `<kind>:<pubkey>:` of a replaceable event: databases hold rows under this key
  isReplaceableKind(event.kind)
    ? `${event.kind}:${event.pubkey}`
    : (addressOfEvent(event) ?? event.id);

/**
 * Whether `next` should replace `current` (same version key): newer wins; at the same second
 * the lower id (NIP-01)
 */
export const isNewerVersion = (next: SignedEvent, current: SignedEvent): boolean =>
  newestFirst(next, current) < 0;

/** Ephemeral kinds (NIP-01) aren't meant to be kept */
export const isEphemeral: (kind: number) => boolean = isEphemeralKind;

export interface MemoryStore extends EventStore {
  /** Removes events by id */
  remove: (ids: string[]) => void;
}

/** An event store in memory */
export function memoryStore(name = 'memory'): MemoryStore {
  // Module-local state: the events by version key, and the open subscriptions
  const byKey = new Map<string, SignedEvent>();
  const listeners = new Set<{ filters: FetchFilter[]; onEvent: (e: SignedEvent) => void }>();

  return {
    name,
    capabilities: { deletion: true, private: true, offline: true },
    query: async (filters, options) => {
      const events = selectEvents(byKey.values(), filters);
      options?.onUpdate?.(events);
      return ok(events);
    },
    subscribe: (filters, onEvent) => {
      const listener = { filters, onEvent };
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    publish: async (event) => {
      if (isEphemeral(event.kind)) return ok({ store: name });
      const key = versionKey(event);
      const current = byKey.get(key);
      if (current && (current.id === event.id || !isNewerVersion(event, current))) {
        return ok({ store: name });
      }
      byKey.set(key, event);
      for (const { filters, onEvent } of listeners) {
        if (selectEvents([event], filters).length > 0) onEvent(event);
      }
      return ok({ store: name });
    },
    remove: (ids) => {
      for (const [key, event] of byKey) if (ids.includes(event.id)) byKey.delete(key);
    },
  };
}
