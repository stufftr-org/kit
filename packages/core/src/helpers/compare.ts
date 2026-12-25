/**
 * @stufftr/core/helpers/compare - Comparing for `sort` (#705: one tie-break, where several copies
 * differed on equal values)
 */

import { type AddressedEvent, addressOfEvent } from '../nostr/address';

/** Text in code-unit order, as a tie-break: below 0, 0 or above 0, and 0 only for equal text */
export const compareText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** What tells the versions of an event apart; an event not signed yet has no id */
export interface Versioned {
  created_at: number;
  id?: string;
}

/**
 * Events newest first; of the same second, the lower id first (NIP-01's rule for which version of
 * a replaceable event stands)
 */
export const newestFirst = (a: Versioned, b: Versioned): number =>
  b.created_at - a.created_at || compareText(a.id ?? '', b.id ?? '');

/** The newest event, by `newestFirst`'s rule; undefined without events */
export function newestOf<T extends Versioned>(events: Iterable<T>): T | undefined {
  let newest: T | undefined;
  for (const event of events) {
    if (newest === undefined || newestFirst(event, newest) < 0) newest = event;
  }
  return newest;
}

/**
 * The newest event of each group `key` gives, by `newestFirst`'s rule, in the order the groups
 * come; events without a group each once
 */
export function newestBy<T extends Versioned>(
  events: Iterable<T>,
  key: (event: T) => string | undefined
): T[] {
  const newest = new Map<unknown, T>();
  for (const event of events) {
    const group = key(event) ?? event.id ?? event;
    const known = newest.get(group);
    if (known === undefined || newestFirst(event, known) < 0) newest.set(group, event);
  }
  return [...newest.values()];
}

/** The newest version of each event: per address (`addressOfEvent`), and events without one */
export const newestPerAddress = <T extends Versioned & AddressedEvent>(events: Iterable<T>): T[] =>
  newestBy(events, addressOfEvent);
