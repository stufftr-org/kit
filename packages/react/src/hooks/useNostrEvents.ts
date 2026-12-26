/**
 * @stufftr/react - useNostrEvents hook
 *
 * Fetches and manages Nostr events
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { DEFAULT_RELAYS, fetchEvents, type SignedEvent } from '../signer';

/**
 * Returns the list with the identity of its content: a new array with the same
 * items on each render (defaults, inline literals) gives the same array back,
 * so effects depending on it don't re-run every render.
 */
function useStableList<T>(list: T[]): T[] {
  const key = JSON.stringify(list);
  return useMemo(() => JSON.parse(key) as T[], [key]);
}

export interface UseNostrEventsOptions {
  kinds?: number[];
  authors?: string[];
  limit?: number;
  relays?: string[];
  enabled?: boolean;
  waitForAll?: boolean;
  progressive?: boolean; // if true, update events as they arrive
}

export interface UseNostrEventsReturn {
  events: SignedEvent[];
  isLoading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
  addEvent: (event: SignedEvent) => void;
}

/**
 * Hook for fetching Nostr events
 *
 * @example
 * ```tsx
 * function Feed() {
 *   const { events, isLoading, refetch } = useNostrEvents({
 *     kinds: [1],
 *     authors: [pubkey],
 *     limit: 20,
 *   });
 *
 *   if (isLoading) return <div>Loading...</div>;
 *
 *   return events.map(e => <PostView key={e.id} event={e} />);
 * }
 * ```
 */
export function useNostrEvents(options: UseNostrEventsOptions = {}): UseNostrEventsReturn {
  const { limit = 20, enabled = true } = options;
  const kinds = useStableList(options.kinds ?? [1]);
  const authors = useStableList(options.authors ?? []);
  const relays = useStableList(options.relays ?? DEFAULT_RELAYS);

  const [events, setEvents] = useState<SignedEvent[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    if (!enabled) return;

    setIsLoading(true);
    setError(null);

    try {
      const filter: { kinds?: number[]; authors?: string[]; limit?: number } = {
        kinds,
        limit,
      };

      if (authors && authors.length > 0) {
        filter.authors = authors;
      }

      if (options.progressive) {
        await fetchEvents(filter, relays, {
          onUpdate: (arr) => setEvents(arr),
          waitForAll: options.waitForAll,
        });
      } else {
        const fetchedEvents = await fetchEvents(filter, relays, {
          waitForAll: options.waitForAll,
        });
        setEvents(fetchedEvents);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch events');
    } finally {
      setIsLoading(false);
    }
  }, [kinds, authors, limit, relays, enabled, options.progressive, options.waitForAll]);
  const addEvent = useCallback((event: SignedEvent) => {
    setEvents((prev) => {
      // Don't add duplicates
      if (prev.some((e) => e.id === event.id)) {
        return prev;
      }
      // Add to beginning and sort by created_at
      return [event, ...prev].sort((a, b) => b.created_at - a.created_at);
    });
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return {
    events,
    isLoading,
    error,
    refetch,
    addEvent,
  };
}
