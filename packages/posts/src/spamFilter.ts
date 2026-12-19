/**
 * @stufftr/posts - The spam filter of widened lists (#700): when the reader removes a community's
 * filters, posts from anyone come in, so a list filters them through this hook (on by default; the
 * reader can turn it off). It lets everything through until one is registered: the web of trust of
 * #571 provides it. Sync: it filters by what it has already loaded.
 */

type Filter = <T extends { pubkey: string }>(events: readonly T[]) => T[];

const everything: Filter = (events) => [...events];
let current: Filter = everything;

/** Makes `filter` the spam filter of widened lists; returns its removal */
export function registerSpamFilter(filter: Filter): () => void {
  current = filter;
  return () => {
    if (current === filter) current = everything;
  };
}

/** A widened list's events without spam (all of them while no filter is registered) */
export const filterSpam = <T extends { pubkey: string }>(events: readonly T[]): T[] =>
  current(events);
