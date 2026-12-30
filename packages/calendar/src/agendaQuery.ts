/**
 * @stufftr/calendar - What an agenda asks relays for: the days' events (by their `D` tags) that
 * match its filters (`PostFilter`, as every list's), and those the filters name by address (a
 * calendar's, what somebody is going to), so also all-day events of clients that write no `D` tags.
 * No DOM dependencies.
 */

import {
  type ListPlace,
  matchesFilters,
  type PostFilter,
  type ResolvedFilter,
  type ResolveOptions,
  relayFilters,
  resolveFilters,
} from '@stufftr/manifest/listFilters';
import { ALL_DAY_EVENT_KIND, TIMED_EVENT_KIND } from '@stufftr/plugin-date';
import type { FetchFilter } from '@stufftr/signer';
import { type AgendaWindow, agendaDayTags } from './agenda';
import { type RsvpFilter, readRsvpFilter } from './rsvpFilter';

/** Events asked for at most: enough for a whole window */
export const AGENDA_LIMIT = 500;

/** A list's filter, and which events somebody answered */
export type AgendaFilter = PostFilter & {
  /** `{ "authors": …, "status": ["accepted", "tentative"] }`: whom, and what they answered */
  rsvp?: RsvpFilter;
};

export interface AgendaQuery {
  /** Any of these; without them all events */
  filters?: readonly AgendaFilter[] | undefined;
  /** What holds for all of them */
  within?: PostFilter | undefined;
  place?: ListPlace | undefined;
  /** Default 31922 and 31923 */
  kinds?: number[] | undefined;
}

/** An agenda's query with its lists and answers read */
export interface ResolvedAgenda {
  filters: readonly ResolvedFilter[];
  within: ResolvedFilter;
}

/** Reads the lists and answers a query names; `onChange`: one changed, so resolve it again */
export async function resolveAgenda(
  { filters = [{}], within, place, kinds }: AgendaQuery,
  options: Omit<ResolveOptions, 'readers'> = {}
): Promise<ResolvedAgenda> {
  const all = {
    ...within,
    ...(place ? { place } : {}),
    kinds: kinds?.length ? kinds : [ALL_DAY_EVENT_KIND, TIMED_EVENT_KIND],
  };
  const [found, [shared]] = await Promise.all([
    resolveFilters(filters, {
      ...options,
      readers: { rsvp: readRsvpFilter },
    }),
    resolveFilters([all], options),
  ]);
  return { filters: shared ? found : [], within: shared ?? {} };
}

/** The relay filters of an agenda's days; none when nothing can match (an empty calendar) */
export const agendaFilters = (
  { filters, within }: ResolvedAgenda,
  window: AgendaWindow,
  limit = AGENDA_LIMIT
): FetchFilter[] =>
  relayFilters(filters, within, { '#D': agendaDayTags(window), limit }).map((filter) => ({
    limit,
    ...filter,
  }));

/** Whether an event is one of an agenda's, on whichever day: relays can't check everything */
export const isInAgenda = (
  event: Parameters<typeof matchesFilters>[0],
  { filters, within }: ResolvedAgenda
): boolean => matchesFilters(event, filters, within);
