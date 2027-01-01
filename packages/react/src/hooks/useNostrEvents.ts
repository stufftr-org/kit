/**
 * @stufftr/react - useNostrEvents hook
 *
 * Fetches and manages Nostr events
 */

import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_RELAYS, fetchEvents, type SignedEvent } from '../signer';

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

type Lists = Pick<UseNostrEventsOptions, 'authors'> &
  Required<Pick<UseNostrEventsOptions, 'kinds' | 'relays'>>;

/**
 * Hook for fetching Nostr events; loads again when an option changes (lists by their content)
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
  const { kinds = [1], authors, limit = 20, relays = DEFAULT_RELAYS, enabled = true } = options;

  // By content: lists written inline are new ones on each render and would load without end (#804)
  const lists = JSON.stringify({ kinds, authors, relays });

  const [events, setEvents] = useState<SignedEvent[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    if (!enabled) return;

    setIsLoading(true);
    setError(null);

    try {
      const { kinds, authors, relays } = JSON.parse(lists) as Lists;
      const filter = { kinds, limit, ...(authors?.length ? { authors } : {}) };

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
  }, [lists, limit, enabled, options.progressive, options.waitForAll]);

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
