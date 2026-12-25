/**
 * Relay connections, over applesauce-relay (ADR-0015): one WebSocket per relay, shared by every
 * subscription and publish. A connection opens on first use and closes after being idle for 30 s;
 * one that fails is dropped, its subscriptions told (`onError`), and the next use opens a new one. A relay learns who logs in (NIP-42), so a subscription or publish with a
 * `login` uses a connection of its own for that account: reads without a login never share a
 * connection that has logged in.
 */

import { AuthHandlerError, Relay, RelayClosedError } from 'applesauce-relay/relay';
import type { RelayAuthContext, RelayAuthOptions } from 'applesauce-relay/types';
import type { SignedEvent } from './index';
import { type RelayLogin, signRelayLogin } from './relayLogin';
import { RelaySocket } from './socket';
import { verifiedRelayEvent } from './verifyRelayEvent';

/** What a subscription hears from its relay */
export interface SubscriptionHandlers {
  /** An event whose id and signature are right; others are dropped (#757) */
  onEvent: (event: SignedEvent) => void;
  /** The stored events were sent (NIP-01 EOSE) */
  onEose: () => void;
  /** The relay ended the subscription (NIP-01 CLOSED), with its reason */
  onClosed: (reason: string) => void;
  /** The connection failed or closed */
  onError: () => void;
}

/** How long a publish waits for the relay's OK (ms) */
const PUBLISH_TIMEOUT_MS = 10_000;

// Module state: the relays in use, by URL, and by URL and account for those that log in
const relays = new Map<string, Relay>();
// Module state: the login in progress on a relay's connection, so it happens once
const loggingIn = new WeakMap<Relay, Promise<void>>();

/** The relay for `url` (and `login`'s account); throws when `url` isn't a relay URL */
const relayFor = (url: string, login?: RelayLogin): Relay => {
  const key = login ? `${url} ${login.pubkey}` : url;
  const known = relays.get(key);
  if (known) return known;
  const { protocol } = new URL(url);
  if (protocol !== 'wss:' && protocol !== 'ws:') throw new SyntaxError(`Not a relay URL: ${url}`);
  const relay = new Relay(url, { WebSocket: RelaySocket, keepAlive: 30_000 });
  relays.set(key, relay);
  return relay;
};

/** Drops a relay whose connection failed (not one that answered), so the next use opens a new one */
const dropFailed = (relay: Relay, error: unknown): void => {
  if (relayReason(error) !== undefined) return;
  for (const [key, known] of relays) if (known === relay) relays.delete(key);
  relay.close();
};

/** The relay's message from an error that ended an operation, if it was the relay's answer */
const relayReason = (error: unknown): string | undefined => {
  if (error instanceof AuthHandlerError) return error.reason;
  if (error instanceof RelayClosedError) return error.reason;
  return undefined;
};

/**
 * Logging in when the relay asks: with `login` signed by its account (once per connection), else
 * refused at once with the relay's reason
 */
const authOptions = (login?: RelayLogin): RelayAuthOptions => ({
  waitForAuth: login ? login.pubkey : true,
  authRetries: 1,
  onAuthRequired: (context: RelayAuthContext) => {
    if (!login || !context.challenge) throw new Error(context.reason);
    const { relay, url, signal } = context;
    if (relay.isAuthenticated(login.pubkey)) return;
    const pending = loggingIn.get(relay);
    if (pending) return pending;
    const done = relay
      .authenticate(
        {
          signEvent: async () => {
            const signed = await signRelayLogin(url, context.challenge ?? '', login);
            if (!signed) throw new Error(context.reason);
            return signed;
          },
        },
        { signal }
      )
      .then((response) => {
        if (!response.ok) throw new Error(response.message || 'The relay refused the login');
      })
      .finally(() => loggingIn.delete(relay));
    loggingIn.set(relay, done);
    return done;
  },
});

/**
 * Subscribes to `filters` on a relay over its shared connection; returns the unsubscribe, which
 * closes the subscription (NIP-01 CLOSE) and lets an idle connection close later. `login` logs in
 * if the relay asks (NIP-42); without it such a relay's refusal ends the subscription. Throws when
 * `url` isn't a relay URL.
 */
export function subscribe(
  url: string,
  filters: unknown[],
  handlers: SubscriptionHandlers,
  login?: RelayLogin
): () => void {
  const relay = relayFor(url, login);
  const subscription = relay
    .subscription(filters as never, {
      ...authOptions(login),
      // Once: callers ask again themselves (and fail fast offline)
      reconnect: false,
      resubscribe: false,
    })
    .subscribe({
      next: (message) => {
        if (message === 'EOSE') return handlers.onEose();
        const event = verifiedRelayEvent(message);
        if (event) handlers.onEvent(event);
      },
      error: (error: unknown) => {
        const reason = relayReason(error);
        dropFailed(relay, error);
        if (reason === undefined) handlers.onError();
        else handlers.onClosed(reason);
      },
      // The relay ended it (CLOSED)
      complete: () => handlers.onClosed(''),
    });
  return () => subscription.unsubscribe();
}

/**
 * Sends an event to a relay over its shared connection: resolves at its OK, rejects with its
 * reason when it refuses the event, or when the connection fails or the OK doesn't come in time.
 * `login` logs in if the relay asks (NIP-42).
 */
export async function sendEvent(
  event: SignedEvent,
  url: string,
  login?: RelayLogin
): Promise<true> {
  const relay = relayFor(url, login);
  try {
    const response = await relay.publish(event, {
      ...authOptions(login),
      retries: false,
      timeout: PUBLISH_TIMEOUT_MS,
    });
    if (response.ok) return true;
    throw new RelayClosedError(response.message || 'Relay rejected event');
  } catch (error) {
    dropFailed(relay, error);
    const reason = relayReason(error);
    if (reason !== undefined) throw new Error(reason);
    if ((error as Error)?.name === 'TimeoutError') throw new Error(`Timeout connecting to ${url}`);
    throw new Error(`Failed to connect to ${url}`);
  }
}

/** The relays with an open or opening connection (for tests and diagnostics) */
export const pooledRelays = (): string[] => [...relays.values()].map((relay) => relay.url);
