/**
 * Quorum reads: ask several relays, answer once enough have, and say "nothing there" only when
 * enough relays answered with nothing (#469).
 *
 * Ported from nostr-shard-signer (MIT, `bunker/src/lib/quorum.ts` and `relayPublish.ts`; its
 * issues #111, #139, #153), so both projects share one copy.
 */

import {
  type FetchFilter,
  matchesFilter,
  type SignedEvent,
  subscribeToRelay,
} from '@stufftr/signer';

/** How long a quorum read waits at most (ms) */
export const QUERY_WAIT_MS = 4000;
/** Relays that must answer before a read stops waiting for the others */
export const QUERY_QUORUM = 3;
/** Relays that must answer before "nothing there" is believed */
export const MIN_EMPTY_ANSWERS = 2;

/**
 * Waits for enough answers, not all of them: resolves with the answers in hand once `quorum`
 * tasks succeeded, once every task finished, or after `maxMs`, whichever comes first. Failed
 * tasks don't count. With `found`, the quorum ends the wait only once some answer satisfies it:
 * when the fastest answers hold nothing, a slower one may hold it.
 */
export function firstAnswers<T>(
  tasks: readonly (() => Promise<T>)[],
  quorum: number,
  maxMs: number,
  found?: (answer: T) => boolean
): Promise<T[]> {
  return new Promise((resolve) => {
    const answers: T[] = [];
    let finished = 0;
    let done = false;
    const end = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve([...answers]);
    };
    const timer = setTimeout(end, maxMs);
    if (tasks.length === 0) return end();
    for (const task of tasks) {
      task().then(
        (answer) => {
          if (done) return;
          answers.push(answer);
          finished++;
          const enough = answers.length >= quorum && (!found || answers.some(found));
          if (enough || finished === tasks.length) end();
        },
        () => {
          if (done) return;
          finished++;
          if (finished === tasks.length) end();
        }
      );
    }
  });
}

/**
 * What relays' answers say: their events (each once), [] when at least MIN_EMPTY_ANSWERS relays
 * (or all, if fewer) answered with none, and null otherwise: a relay may lag or have dropped it,
 * so the caller mustn't assume there are none
 */
export function readAnswers(
  answers: readonly (readonly SignedEvent[])[],
  relayCount: number
): SignedEvent[] | null {
  const byId = new Map(answers.flat().map((e) => [e.id, e]));
  if (byId.size > 0) return [...byId.values()];
  return answers.length > 0 && answers.length >= Math.min(MIN_EMPTY_ANSWERS, relayCount)
    ? []
    : null;
}

/**
 * One relay's events for the filters: resolves at its EOSE, rejects when it closes the
 * subscription or the connection fails first. A relay that refuses or stays silent never
 * counts as "nothing there".
 */
export function queryOne(relay: string, filters: FetchFilter[]): Promise<SignedEvent[]> {
  return new Promise((resolve, reject) => {
    const events: SignedEvent[] = [];
    let stop = () => {};
    let settled = false;
    const settle = (end: () => void) => {
      if (settled) return;
      settled = true;
      stop();
      end();
    };
    stop = subscribeToRelay(relay, filters, {
      onEvent: (event) => {
        if (filters.some((f) => matchesFilter(event, f))) events.push(event);
      },
      onEose: () => settle(() => resolve(events)),
      onClosed: (reason) => settle(() => reject(new Error(reason || `${relay} closed`))),
      onError: () => settle(() => reject(new Error(`Failed to connect to ${relay}`))),
    });
    if (settled) stop();
  });
}

/** The quorum rule over each relay's answer from `answerOf` (tests give their own) */
export async function queryEach(
  relays: readonly string[],
  answerOf: (relay: string) => Promise<SignedEvent[]>,
  options: { all?: boolean; maxMs?: number } = {}
): Promise<SignedEvent[] | null> {
  const answers = await firstAnswers(
    relays.map((relay) => () => answerOf(relay)),
    options.all ? relays.length : Math.min(QUERY_QUORUM, relays.length),
    options.maxMs ?? QUERY_WAIT_MS,
    (events) => events.length > 0
  );
  return readAnswers(answers, relays.length);
}

/**
 * Events matching the filters, once QUERY_QUORUM relays answered and one holds an event, or what
 * answered within QUERY_WAIT_MS; "nothing there" waits for every relay. With `all`, every relay
 * up to the time limit (a read a write builds on). Null when it can't say.
 */
export const queryRelays = (
  filters: FetchFilter[],
  relays: readonly string[],
  options: { all?: boolean; maxMs?: number } = {}
): Promise<SignedEvent[] | null> => queryEach(relays, (relay) => queryOne(relay, filters), options);
