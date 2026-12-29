/**
 * The tests' relay: every WebSocket a page opens ends here, in the test process (#729).
 *
 * `routeWebSocket` answers each socket without connecting to the server it names, so no event
 * ever leaves the machine, whichever relay a page, a manifest or a profile names. Each relay URL
 * keeps its own events (a test can check which relay got what); all browsers of one test share
 * them, so account A's post reaches account B's window.
 */
import type { BrowserContext, WebSocketRoute } from '@playwright/test';

export interface RelayEvent {
  id: string;
  pubkey: string;
  created_at: number;
  kind: number;
  tags: string[][];
  content: string;
  sig: string;
}

type Filter = Record<string, unknown> & {
  ids?: string[];
  authors?: string[];
  kinds?: number[];
  since?: number;
  until?: number;
  limit?: number;
};

interface Subscription {
  socket: WebSocketRoute;
  id: string;
  filters: Filter[];
}

export interface LocalRelay {
  /** Events kept by one relay URL, or by all of them */
  events: (url?: string) => RelayEvent[];
  /** Relay URLs a page opened a socket to, canonical (`wss://host/`) */
  opened: () => string[];
  /** Relay URLs that got an EVENT */
  publishedTo: () => string[];
  /** Puts a signed event on every relay, as if published before the test */
  seed: (event: RelayEvent) => void;
  /** Answers every socket of a context from here */
  attach: (context: BrowserContext) => Promise<void>;
}

const canonical = (url: string): string => {
  const parsed = new URL(url);
  return `${parsed.protocol}//${parsed.host}${parsed.pathname === '' ? '/' : parsed.pathname}`;
};

const tagValue = (event: RelayEvent, name: string): string | undefined =>
  event.tags.find((tag) => tag[0] === name)?.[1];

const inList = <T>(list: T[] | undefined, value: T): boolean => !list || list.includes(value);

const matchesTags = (event: RelayEvent, filter: Filter): boolean =>
  Object.entries(filter).every(([key, wanted]) => {
    if (!key.startsWith('#') || !Array.isArray(wanted)) return true;
    const values = event.tags.filter((tag) => tag[0] === key.slice(1)).map((tag) => tag[1]);
    return wanted.some((value) => values.includes(String(value)));
  });

const matches = (event: RelayEvent, filter: Filter): boolean =>
  inList(filter.ids, event.id) &&
  inList(filter.authors, event.pubkey) &&
  inList(filter.kinds, event.kind) &&
  event.created_at >= (filter.since ?? 0) &&
  event.created_at <= (filter.until ?? Number.POSITIVE_INFINITY) &&
  matchesTags(event, filter);

/** Removes the events a deletion (kind 5) names, by the same author */
const applyDeletion = (events: RelayEvent[], deletion: RelayEvent): void => {
  const deleted = new Set(deletion.tags.filter((tag) => tag[0] === 'e').map((tag) => tag[1]));
  for (let i = events.length - 1; i >= 0; i--) {
    const kept = events[i];
    if (kept && deleted.has(kept.id) && kept.pubkey === deletion.pubkey) events.splice(i, 1);
  }
};

/** The events a REQ's filters find, newest first, each once */
const found = (events: RelayEvent[], filters: Filter[]): RelayEvent[] => {
  const all = filters.flatMap((filter) =>
    events
      .filter((event) => matches(event, filter))
      .sort((a, b) => b.created_at - a.created_at)
      .slice(0, filter.limit ?? Number.POSITIVE_INFINITY)
  );
  return all.filter((event, i) => all.findIndex((other) => other.id === event.id) === i);
};

const replaceKey = (event: RelayEvent): string | undefined => {
  const { kind } = event;
  if (kind === 0 || kind === 3 || (kind >= 10000 && kind < 20000)) return `${kind}:${event.pubkey}`;
  if (kind >= 30000 && kind < 40000) return `${kind}:${event.pubkey}:${tagValue(event, 'd') ?? ''}`;
  return undefined;
};

export function createLocalRelay(): LocalRelay {
  const stores = new Map<string, RelayEvent[]>();
  const opened = new Set<string>();
  const publishedTo = new Set<string>();
  let subscriptions: Subscription[] = [];

  const seeded: RelayEvent[] = [];

  const store = (url: string): RelayEvent[] => {
    const existing = stores.get(url);
    if (existing) return existing;
    const created: RelayEvent[] = [...seeded];
    stores.set(url, created);
    return created;
  };

  const send = (socket: WebSocketRoute, message: unknown[]): void => {
    try {
      socket.send(JSON.stringify(message));
    } catch {
      // The page closed the socket meanwhile
    }
  };

  /** Keeps an event as a relay does; false for one it already has or a replaced one */
  const keep = (url: string, event: RelayEvent): boolean => {
    const events = store(url);
    if (events.some((kept) => kept.id === event.id)) return false;
    const key = replaceKey(event);
    const older = key ? events.findIndex((kept) => replaceKey(kept) === key) : -1;
    const existing = events[older];
    if (existing && existing.created_at > event.created_at) return false;
    if (older >= 0) events.splice(older, 1);
    if (event.kind === 5) applyDeletion(events, event);
    // Ephemeral events are passed on, not kept
    if (!(event.kind >= 20000 && event.kind < 30000)) events.push(event);
    return true;
  };

  const onEvent = (url: string, socket: WebSocketRoute, event: RelayEvent): void => {
    publishedTo.add(url);
    const added = keep(url, event);
    send(socket, ['OK', event.id, true, added ? '' : 'duplicate: already have it']);
    if (!added) return;
    for (const sub of subscriptions) {
      if (canonical(sub.socket.url()) !== url) continue;
      if (sub.filters.some((filter) => matches(event, filter)))
        send(sub.socket, ['EVENT', sub.id, event]);
    }
  };

  const onReq = (url: string, socket: WebSocketRoute, id: string, filters: Filter[]): void => {
    subscriptions = subscriptions.filter((sub) => !(sub.socket === socket && sub.id === id));
    subscriptions.push({ socket, id, filters });
    for (const event of found(store(url), filters)) send(socket, ['EVENT', id, event]);
    send(socket, ['EOSE', id]);
  };

  const onMessage = (url: string, socket: WebSocketRoute, raw: string): void => {
    let message: unknown;
    try {
      message = JSON.parse(raw);
    } catch {
      send(socket, ['NOTICE', 'invalid JSON']);
      return;
    }
    if (!Array.isArray(message)) return;
    const [type, first, ...filters] = message as [string, unknown, ...Filter[]];
    if (type === 'EVENT') onEvent(url, socket, first as RelayEvent);
    else if (type === 'REQ') onReq(url, socket, String(first), filters);
    else if (type === 'COUNT') {
      send(socket, ['COUNT', first, { count: found(store(url), filters).length }]);
    } else if (type === 'CLOSE') {
      subscriptions = subscriptions.filter((sub) => !(sub.socket === socket && sub.id === first));
    }
  };

  return {
    events: (url) => (url ? [...store(canonical(url))] : [...stores.values()].flat()),
    opened: () => [...opened],
    publishedTo: () => [...publishedTo],
    seed: (event) => {
      seeded.push(event);
      for (const url of stores.keys()) keep(url, event);
    },
    attach: async (context) => {
      await context.routeWebSocket(/.*/, (socket) => {
        // Never connectToServer(): the socket is answered here only
        const url = canonical(socket.url());
        opened.add(url);
        socket.onMessage((raw) => onMessage(url, socket, String(raw)));
        socket.onClose(() => {
          subscriptions = subscriptions.filter((sub) => sub.socket !== socket);
        });
      });
    },
  };
}
