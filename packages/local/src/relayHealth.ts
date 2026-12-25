/**
 * Relay health (#454): which of the user's events their relays dropped. The relays are compared
 * with each other and with the offline cache: an event one relay or the cache has and another
 * relay lacks is missing there, so it works on a new device too. Each run checks only what is
 * new since the last check plus a small rotating sample of older events, so it stays cheap; the
 * app decides when it runs (on wifi, on request). It reports; sending again is `reupload.ts`.
 * The package never picks or pays for a relay.
 */

import { newestPerAddress } from '@stufftr/core/helpers/compare';
import { type FetchFilter, getPublishRelays, type SignedEvent } from '@stufftr/signer';
import type { CachedRecord } from './cacheBackend';
import type { CacheStore } from './cacheStore';
import { withoutDeleted } from './deletions';
import { isEphemeral } from './memoryStore';
import { isProtected } from './private/protected';
import { queryOne } from './relays/quorum';
import { addressFilter, writeRelaysOf } from './relays/republish';

/** What one relay holds of the user's events */
export interface RelayReport {
  relay: string;
  /** It answered every read; false: refused, failed or timed out (nothing is known) */
  answered: boolean;
  /** How many events were checked */
  checked: number;
  /** Events it doesn't have (nor a newer version of) */
  missing: SignedEvent[];
}

export interface HealthReport {
  /** Seconds */
  checkedAt: number;
  relays: RelayReport[];
}

/** How often relay health runs at most on its own by default (seconds): once a day */
export const HEALTH_INTERVAL_SECONDS = 86400;

/** Whether a check is due, at most once per `everySeconds` */
export const healthCheckDue = (
  lastCheckedAt: number | undefined,
  now: number,
  everySeconds = HEALTH_INTERVAL_SECONDS
): boolean => lastCheckedAt === undefined || now - lastCheckedAt >= everySeconds;

/** NIP-70 protected events: only their author may publish them, after AUTH; not re-sent */

const nowSeconds = (): number => Math.floor(Date.now() / 1000);

/**
 * Events worth checking: settled, newest version per address, no deletion requests, ephemeral or
 * protected, and none their author asked to delete in `events` (a relay that honoured the request
 * didn't drop them)
 */
export function checkable(
  events: readonly SignedEvent[],
  options: { now?: number; minAgeSeconds?: number } = {}
): SignedEvent[] {
  const settled = (options.now ?? nowSeconds()) - (options.minAgeSeconds ?? 600);
  return newestPerAddress(
    withoutDeleted(events, events).filter(
      (e) => e.created_at <= settled && e.kind !== 5 && !isEphemeral(e.kind) && !isProtected(e)
    )
  ).sort((a, b) => b.created_at - a.created_at);
}

/**
 * What one run checks: every event newer than `since` (the last check), and `sample` older ones,
 * a different slice each day, so over time every event gets checked without re-reading all
 */
export function checkWindow(
  events: readonly SignedEvent[],
  options: { since?: number; sample?: number; now?: number } = {}
): SignedEvent[] {
  const since = options.since ?? -1;
  const fresh = events.filter((e) => e.created_at > since);
  const older = events.filter((e) => e.created_at <= since);
  const sample = Math.min(options.sample ?? 20, older.length);
  if (sample === 0) return fresh;
  const day = Math.floor((options.now ?? nowSeconds()) / 86400);
  const start = (day * sample) % older.length;
  const slice = [...older.slice(start), ...older.slice(0, start)].slice(0, sample);
  return [...fresh, ...slice];
}

const chunks = <T>(items: readonly T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, i) =>
    items.slice(i * size, i * size + size)
  );

export interface CheckOptions {
  /** One relay's events for filters; rejects when it can't answer. Default `queryOne` */
  answerOf?: (relay: string, filters: FetchFilter[]) => Promise<SignedEvent[]>;
  /** Ids per read; default 100 */
  batch?: number;
  now?: number;
}

/** What `relay` holds of `events`: by id, then by address for the ones not found */
const checkRelay = async (
  relay: string,
  events: readonly SignedEvent[],
  options: CheckOptions
): Promise<RelayReport & { found: string[] }> => {
  const answerOf = options.answerOf ?? queryOne;
  try {
    const found = new Set<string>();
    // One read at a time per relay, so a check never floods it
    for (const ids of chunks(
      events.map((e) => e.id),
      options.batch ?? 100
    )) {
      for (const e of await answerOf(relay, [{ ids }])) found.add(e.id);
    }
    const notFound = events.filter((e) => !found.has(e.id));
    const versioned = notFound.filter((e) => !addressFilter(e).ids);
    const newer = versioned.length ? await answerOf(relay, versioned.map(addressFilter)) : [];
    const superseded = (e: SignedEvent) =>
      newer.some((n) => n.kind === e.kind && n.pubkey === e.pubkey && n.created_at >= e.created_at);
    const missing = notFound.filter((e) => !superseded(e));
    return { relay, answered: true, checked: events.length, missing, found: [...found] };
  } catch {
    return { relay, answered: false, checked: events.length, missing: [], found: [] };
  }
};

/** Checks each relay for `events` (relays in parallel, reads per relay one at a time) */
export async function checkRelayHealth(
  events: readonly SignedEvent[],
  relays: readonly string[],
  options: CheckOptions = {}
): Promise<HealthReport> {
  const reports = await Promise.all(relays.map((relay) => checkRelay(relay, events, options)));
  return {
    checkedAt: options.now ?? nowSeconds(),
    relays: reports.map(({ found: _, ...report }) => report),
  };
}

/** The user's write relays: from their cached relay list (NIP-65), else `getPublishRelays` */
export async function ownWriteRelays(store: CacheStore, pubkey: string): Promise<string[]> {
  const lists = await store.backend.candidates({ kinds: [10002], authors: [pubkey] });
  const fromList = writeRelaysOf(
    lists.map((r) => r.event),
    { own: true }
  ).get(pubkey);
  if (fromList?.length) return fromList;
  return getPublishRelays(pubkey).catch(() => []);
}

export interface RunHealthOptions extends CheckOptions {
  /** Relays to check; default the user's write relays */
  relays?: string[];
  /** The last check (seconds): events newer than it are all checked, and looked for on every relay */
  since?: number;
  /** Older events checked per run, a different slice each day; default 20 */
  sample?: number;
  /** Also check the events the user's events point to (an event they answered), opt-in */
  referenced?: boolean;
  /** Skip events newer than this (seconds): they may still be on their way; default 10 min */
  minAgeSeconds?: number;
}

/** The user's events found on any relay since `since` that the cache doesn't have yet (kept) */
const discover = async (
  store: CacheStore,
  pubkey: string,
  relays: readonly string[],
  options: RunHealthOptions
): Promise<void> => {
  const answerOf = options.answerOf ?? queryOne;
  // First check: a month back, at most 200 per relay
  const since = options.since ?? (options.now ?? nowSeconds()) - 30 * 86400;
  await Promise.all(
    relays.map(async (relay) => {
      const events = await answerOf(relay, [{ authors: [pubkey], since, limit: 200 }]).catch(
        () => []
      );
      for (const event of events) await store.publish(event, { from: relay });
    })
  );
};

/**
 * Checks the user's events against their write relays: first looks on every relay for the user's
 * events since the last check that the cache lacks, then checks what is new plus a sample of
 * older events on each relay, and notes in the cache which relays hold what
 */
export async function runRelayHealth(
  store: CacheStore,
  pubkey: string,
  options: RunHealthOptions = {}
): Promise<HealthReport> {
  const relays = options.relays ?? (await ownWriteRelays(store, pubkey));
  await discover(store, pubkey, relays, options);
  const records: CachedRecord[] = await store.backend.candidates({ authors: [pubkey] });
  const own = records.filter((r) => r.event.pubkey === pubkey && r.category === 'own');
  const referenced = options.referenced ? await store.backend.leastRecentlyUsed('referenced') : [];
  const events = checkWindow(
    checkable(
      [...own, ...referenced].map((r) => r.event),
      options
    ),
    options
  );
  const report = await checkRelayHealth(events, relays, options);
  for (const r of report.relays.filter((x) => x.answered)) {
    const missing = new Set(r.missing.map((e) => e.id));
    const held = events.filter((e) => !missing.has(e.id)).map((e) => e.id);
    await store.noteRelay(held, r.relay, true);
    await store.noteRelay([...missing], r.relay, false);
  }
  return report;
}
