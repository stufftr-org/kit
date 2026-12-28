/**
 * @stufftr/calendar - What an agenda asks relays for
 *
 * A date window's events by their `D` day tags, or a calendar's events by address (so also
 * all-day events of clients that write no `D` tags). No DOM dependencies.
 */

import { boundsAround, geohashesForBounds } from '@stufftr/core/helpers/geoArea';
import {
  decodeGeohash,
  geohashOfTags,
  isValidGeohash,
  metresBetween,
} from '@stufftr/core/helpers/geohash';
import { ALL_DAY_EVENT_KIND, TIMED_EVENT_KIND } from '@stufftr/plugin-date';
import type { FetchFilter } from '@stufftr/signer';
import { type AgendaWindow, agendaDayTags } from './agenda';
import { calendarEventFilters } from './calendars';

/** Events asked for at most: enough for a whole window */
export const AGENDA_LIMIT = 500;

/** How far from `near` events are listed unless said otherwise: a city and the towns around it */
export const NEAR_RADIUS_KM = 25;

/** Cells of ~40 × 20 km: what events placed only in a city carry too */
const NEAR_PRECISION = 4;

/** Around a place: its geohash, and how far in km (default `NEAR_RADIUS_KM`) */
export interface AgendaArea {
  near?: string | undefined;
  radius?: number | undefined;
}

/** The geohash cells the area touches; none without a place */
const areaCells = ({ near, radius = NEAR_RADIUS_KM }: AgendaArea): string[] =>
  isValidGeohash(near)
    ? geohashesForBounds(boundsAround(decodeGeohash(near), radius), {
        maxPrecision: NEAR_PRECISION,
      })
    : [];

/**
 * Whether an event is in the area. The cells asked for reach over its edge, so what relays answer
 * is checked by distance. One placed no closer than a cell (only its city is known) is in when the
 * area touches its cell; one without a place isn't. Without `near` every event is
 */
export const isInArea = (event: { tags: readonly (readonly string[])[] }, area: AgendaArea) => {
  if (!isValidGeohash(area.near)) return true;
  const hash = geohashOfTags(event.tags);
  if (!hash) return false;
  if (hash.length <= NEAR_PRECISION)
    return areaCells(area).some((cell) => cell.startsWith(hash) || hash.startsWith(cell));
  const [from, to] = [decodeGeohash(area.near), decodeGeohash(hash)];
  const metres = metresBetween(from.lat, from.lon, to.lat, to.lon);
  return metres <= (area.radius ?? NEAR_RADIUS_KM) * 1000;
};

export interface AgendaQuery extends AgendaArea {
  window: AgendaWindow;
  /** Default 31922 and 31923 */
  kinds?: number[];
  authors?: string[];
  /** e.g. `{ '#g': ['u09t'], '#t': ['punk'] }`: an area, a genre */
  tagFilters?: Record<string, string[]>;
  /** Alternatives, any of which an event matches: a list's links (`listLinkFilters`, #698) */
  linkFilters?: Record<string, string[]>[];
  /** A calendar's event addresses (`fetchCalendarItems`): asked for by address instead */
  calendarItems?: string[];
  limit?: number;
}

/** The relay filters of an agenda (one per link filter); none for an empty calendar */
export const agendaFilters = (query: AgendaQuery): FetchFilter[] => {
  if (query.calendarItems) return calendarEventFilters(query.calendarItems);
  const filter: FetchFilter = {
    kinds: query.kinds?.length ? query.kinds : [ALL_DAY_EVENT_KIND, TIMED_EVENT_KIND],
    limit: query.limit ?? AGENDA_LIMIT,
    ...(query.authors?.length ? { authors: query.authors } : {}),
  };
  for (const [tag, values] of Object.entries(query.tagFilters ?? {})) {
    if (tag.startsWith('#') && values.length > 0) filter[tag as `#${string}`] = values;
  }
  // Before the area of `tagFilters`: relays take one `#g`
  const cells = areaCells(query);
  if (cells.length > 0) filter['#g'] = cells;
  filter['#D'] = agendaDayTags(query.window);
  const links = query.linkFilters ?? [];
  return links.length > 0 ? links.map((link) => ({ ...filter, ...link })) : [filter];
};
