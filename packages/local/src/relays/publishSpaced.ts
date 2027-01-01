/**
 * Spaced publishing with retries: relays in parallel, events to one relay one at a time and
 * spaced out, retried with backoff after a rate limit; "a newer version is there" counts as done
 * (#469).
 *
 * Ported from nostr-shard-signer (MIT, `bunker/src/lib/relayPublish.ts`; its issues #75, #82,
 * #156): relay.damus.io refused the third event of a quick burst.
 */

import { publishToRelay, type SignedEvent } from '@stufftr/signer';

/** How a relay answered. `newer`: it holds a newer version, so this one isn't needed */
export type SpacedStatus = 'ok' | 'newer' | 'failed';

export interface SpacedResult {
  relay: string;
  eventId: string;
  status: SpacedStatus;
  error?: string;
}

export interface SpacedOptions {
  /** Sends one event to one relay; rejects with the relay's message. Default `publishToRelay` */
  publishOne?: (relay: string, event: SignedEvent) => Promise<unknown>;
  /** Pause between two events to the same relay, and the first backoff after a rate limit (ms) */
  spacingMs?: number;
  /** Retries per event and relay after a rate limit */
  retries?: number;
  sleep?: (ms: number) => Promise<void>;
}

const isRateLimit = (message: string) => /rate-?limit|too much|too many|slow down/i.test(message);
/** Already there (NIP-01 `duplicate:`) */
const isDuplicate = (message: string) => /^duplicate:/i.test(message);
/**
 * The relay holds a newer version at this address: strfry's `replaced: have newer event` and others'
 * wordings, not any refusal with "newer" in it, like "please use a newer client" (#792)
 */
const isNewer = (message: string) =>
  /^replaced:/i.test(message) ||
  /\b(have|has|holds?|is|exists)\b.{0,20}\bnewer (event|version|one)\b/i.test(message) ||
  /\bnewer (event|version|one)\b.{0,20}\b(exists|stored|found|already)\b/i.test(message);

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const sendOne = async (
  relay: string,
  event: SignedEvent,
  o: Required<SpacedOptions>
): Promise<SpacedResult> => {
  const result = (status: SpacedStatus, error?: string): SpacedResult =>
    error === undefined
      ? { relay, eventId: event.id, status }
      : { relay, eventId: event.id, status, error };
  for (let attempt = 0; ; attempt++) {
    try {
      await o.publishOne(relay, event);
      return result('ok');
    } catch (e) {
      const message = (e as Error)?.message ?? String(e);
      if (isDuplicate(message)) return result('ok');
      if (isNewer(message)) return result('newer', message);
      if (!isRateLimit(message) || attempt >= o.retries) return result('failed', message);
      await o.sleep(o.spacingMs * 2 ** (attempt + 1));
    }
  }
};

/** Publishes `events` to every relay, spaced out; never throws, one result per event and relay */
export async function publishSpaced(
  events: readonly SignedEvent[],
  relays: readonly string[],
  options: SpacedOptions = {}
): Promise<SpacedResult[]> {
  const o: Required<SpacedOptions> = {
    publishOne: (relay, event) => publishToRelay(event, relay),
    spacingMs: 1500,
    retries: 2,
    sleep: defaultSleep,
    ...options,
  };
  const perRelay = await Promise.all(
    relays.map(async (relay) => {
      const results: SpacedResult[] = [];
      for (const [i, event] of events.entries()) {
        if (i > 0) await o.sleep(o.spacingMs);
        results.push(await sendOne(relay, event, o));
      }
      return results;
    })
  );
  return perRelay.flat();
}

/** Whether enough relays hold `eventId` (or a newer version) to count as published */
export const publishedEnough = (
  results: readonly SpacedResult[],
  eventId: string,
  atLeast = 2
): boolean => {
  const mine = results.filter((r) => r.eventId === eventId);
  return (
    mine.length > 0 &&
    mine.filter((r) => r.status !== 'failed').length >= Math.min(atLeast, mine.length)
  );
};
