/** Test helper: every relay URL is one Nostr relay in memory, behind the global WebSocket */

import { dTagOf } from '@stufftr/core/nostr/tags';
import { type FetchFilter, matchesFilter, type SignedEvent } from '@stufftr/signer';

const isReplaceable = (kind: number) =>
  kind === 0 || kind === 3 || (kind >= 10000 && kind < 20000) || (kind >= 30000 && kind < 40000);

const addressOf = (event: SignedEvent) => `${event.kind}:${event.pubkey}:${dTagOf(event) ?? ''}`;

/** Installs the relay; returns the events it holds */
export function installTestRelay(): SignedEvent[] {
  const events: SignedEvent[] = [];
  const subscriptions = new Set<{ send: (event: SignedEvent) => void; filters: FetchFilter[] }>();
  const matches = (event: SignedEvent, filters: FetchFilter[]) =>
    filters.some((f) => matchesFilter(event, f));
  const store = (event: SignedEvent) => {
    const same = isReplaceable(event.kind)
      ? events.findIndex((e) => addressOf(e) === addressOf(event))
      : -1;
    if (same >= 0) events.splice(same, 1);
    events.push(event);
    for (const s of subscriptions) if (matches(event, s.filters)) s.send(event);
  };

  // biome-ignore lint/complexity/useArrowFunction: called with `new`
  const FakeSocket = function (url: string | URL) {
    const own = new Map<string, { send: (event: SignedEvent) => void; filters: FetchFilter[] }>();
    const answer = (data: unknown) =>
      queueMicrotask(() => socket.onmessage?.({ data: JSON.stringify(data) }));
    const publish = (event: SignedEvent) => {
      store(event);
      answer(['OK', event.id, true, '']);
    };
    const request = (id: string, filters: FetchFilter[]) => {
      const subscription = { filters, send: (e: SignedEvent) => answer(['EVENT', id, e]) };
      // As relays do: the newest first, no more than the filter asks for
      const newest = [...events].sort((a, b) => b.created_at - a.created_at);
      const found = filters.flatMap((f) =>
        newest.filter((event) => matchesFilter(event, f)).slice(0, f.limit)
      );
      for (const event of new Set(found)) subscription.send(event);
      answer(['EOSE', id]);
      subscriptions.add(subscription);
      own.set(id, subscription);
    };
    const end = (id: string) => {
      const subscription = own.get(id);
      if (subscription) subscriptions.delete(subscription);
    };
    const socket = {
      /** rxjs sends only while it's 1 (open) */
      readyState: 0,
      onopen: undefined as (() => void) | undefined,
      onmessage: undefined as ((message: { data: string }) => void) | undefined,
      onclose: undefined as ((event: { wasClean: boolean; code: number }) => void) | undefined,
      send: (raw: string) => {
        const [type, id, ...rest] = JSON.parse(raw) as [string, unknown, ...unknown[]];
        if (type === 'EVENT') publish(id as SignedEvent);
        if (type === 'REQ') request(String(id), rest as FetchFilter[]);
        if (type === 'CLOSE') end(String(id));
      },
      close: () => {
        for (const s of own.values()) subscriptions.delete(s);
        socket.readyState = 3;
        setTimeout(() => socket.onclose?.({ wasClean: true, code: 1000 }), 0);
      },
    };
    // A relay that never answers
    if (String(url).includes('silent')) return socket;
    setTimeout(() => {
      socket.readyState = 1;
      socket.onopen?.();
    }, 0);
    return socket;
  };
  (globalThis as Record<string, unknown>).WebSocket = FakeSocket;
  return events;
}
