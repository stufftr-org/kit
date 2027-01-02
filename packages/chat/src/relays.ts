/** Relays of chats: live subscriptions that reconnect, and people's inbox relays (kind 10050) */

import { newestOf } from '@stufftr/core/helpers/compare';
import { ownRelayUrls, publicRelayUrls } from '@stufftr/core/nostr/relays';
import {
  DEFAULT_RELAYS,
  type FetchFilter,
  fetchEvents,
  fetchUserRelays,
  getPublishRelays,
  isDryRun,
  publishToRelay,
  type RelayLogin,
  readSources,
  type SignedEvent,
  subscribeToRelay,
} from '@stufftr/signer';
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure';
import { now } from './rumor';
import type { ChatSigner } from './types';

export const INBOX_RELAYS_KIND = 10050;

/**
 * Where people's relay lists, inboxes and chat keys are looked up too: White Noise keeps those of
 * an account made in it only on its own relays (#1175). Nothing is published there for that
 */
export const CHAT_LOOKUP_RELAYS: readonly string[] = [
  'wss://relay.eu.whitenoise.chat',
  'wss://relay.us.whitenoise.chat',
];

/** Logs the account in to relays that ask for it (NIP-42), to read what's only for it */
export const accountLogin = (pubkey: string, signer: ChatSigner): RelayLogin => ({
  pubkey,
  sign: (event) => signer.signEvent(event),
});

/**
 * Logs in with a key made for it: enough for many relays to take an event, without a question from
 * the signer and without telling them who writes to whom
 */
const anonymousLogin = (): RelayLogin => {
  const key = generateSecretKey();
  return {
    pubkey: getPublicKey(key),
    sign: async (event) => finalizeEvent(event, key) as unknown as SignedEvent,
  };
};

const RETRY_MS = [1_000, 5_000, 15_000, 60_000];

/**
 * Calls `onEvent` with every valid event of the relays, each once, until the returned function
 * is called. A relay that drops the connection is asked again, less and less often. `login` logs
 * in to relays that ask for it. The read sources (`addReadSource`: an offline cache, a page's
 * sample events) are asked once at the start, as `fetchEvents` asks them; `relay` is then the
 * source's name.
 */
export function followRelays(
  relays: readonly string[],
  filters: () => FetchFilter[],
  onEvent: (event: SignedEvent, relay: string) => void,
  login?: RelayLogin
): () => void {
  const seen = new Set<string>();
  const stops = new Map<string, () => void>();
  let stopped = false;
  const deliver = (event: SignedEvent, from: string): void => {
    if (stopped || seen.has(event.id)) return;
    seen.add(event.id);
    onEvent(event, from);
  };
  for (const source of readSources()) {
    source.query(filters()).then(
      (events) => {
        for (const event of events) deliver(event, source.name);
      },
      () => {} // a failing source doesn't stop the relays
    );
  }
  const follow = (relay: string, attempt: number): void => {
    if (stopped) return;
    const again = () => {
      const wait = RETRY_MS[Math.min(attempt, RETRY_MS.length - 1)] as number;
      const timer = setTimeout(() => follow(relay, attempt + 1), wait);
      stops.set(relay, () => clearTimeout(timer));
    };
    try {
      const handlers = {
        onEvent: (event: SignedEvent) => deliver(event, relay),
        onEose: () => {},
        onClosed: again,
        onError: again,
      };
      const unsubscribe = subscribeToRelay(relay, filters(), handlers, login);
      stops.set(relay, unsubscribe);
    } catch {
      again(); // not a relay URL, or the browser refused the connection
    }
  };
  for (const relay of new Set(relays)) follow(relay, 0);
  return () => {
    stopped = true;
    for (const stop of stops.values()) stop();
  };
}

const relayTags = (event: SignedEvent | undefined): string[] =>
  (event?.tags ?? []).flatMap((t) => (t[0] === 'relay' && t[1] ? [t[1]] : []));

/**
 * Where the person reads private messages; empty when they didn't say. Of others' lists only public
 * `wss://` relays (#758); `own`: the account's, whose relays may be on its device or network
 */
export async function inboxRelays(
  pubkey: string,
  relays: readonly string[] = DEFAULT_RELAYS,
  { own = false }: { own?: boolean } = {}
): Promise<string[]> {
  const from = await fetchUserRelays(pubkey, [...relays, ...CHAT_LOOKUP_RELAYS]);
  const events = await fetchEvents({ kinds: [INBOX_RELAYS_KIND], authors: [pubkey] }, from, {
    waitForAll: true,
  });
  const urls = relayTags(newestOf(events));
  return own ? ownRelayUrls(urls) : publicRelayUrls(urls);
}

/** Whether the relay answers, and has no inbox list of the person */
const hasNoList = (relay: string, pubkey: string): Promise<boolean> =>
  new Promise((resolve) => {
    const answer = (empty: boolean) => {
      clearTimeout(timer);
      stop();
      resolve(empty);
    };
    const timer = setTimeout(() => answer(false), 8_000);
    const stop = subscribeToRelay(
      relay,
      [{ kinds: [INBOX_RELAYS_KIND], authors: [pubkey], limit: 1 }],
      {
        onEvent: () => answer(false),
        onEose: () => answer(true),
        onClosed: () => answer(false),
        onError: () => answer(false),
      }
    );
  });

/**
 * Publishes the person's inbox relays when they have none. The list is replaced as a whole, so
 * it's left alone unless most of their relays answered that there is none.
 */
export async function announceInbox(
  pubkey: string,
  relays: readonly string[],
  sign: ChatSigner['signEvent']
): Promise<void> {
  const from = await fetchUserRelays(pubkey, [...relays]);
  const empty = await Promise.all(from.map((relay) => hasNoList(relay, pubkey)));
  if (empty.filter(Boolean).length * 2 <= from.length) return;
  if ((await inboxRelays(pubkey, relays, { own: true })).length > 0) return;
  const event = await sign({
    kind: INBOX_RELAYS_KIND,
    created_at: now(),
    tags: relays.map((relay) => ['relay', relay]),
    content: '',
  });
  // Where other apps look for it: the person's own relays too
  await sendTo(event, await getPublishRelays(pubkey, [...relays]));
}

/**
 * Sends to every relay; whether at least one took it (known as soon as the first did). Unlike
 * posts, messages don't show up in the page's publishing progress, and a post being queued
 * meanwhile doesn't take them along. Relays that ask for a login get a one-time key's, unless
 * `login` says who writes. In test mode (`setDryRun`) nothing is sent and no relay took it,
 * so a message shows as not sent.
 */
export const sendTo = (
  event: SignedEvent,
  relays: readonly string[],
  login: RelayLogin = anonymousLogin()
): Promise<boolean> =>
  isDryRun()
    ? Promise.resolve(false)
    : Promise.any(
        [...new Set(relays)].map((relay) =>
          publishToRelay(event, relay, { ignoreCapture: true, login })
        )
      ).catch(() => false);
