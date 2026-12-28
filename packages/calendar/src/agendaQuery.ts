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
import { slugify, textWords } from '@stufftr/core/helpers/textNormalize';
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
  /**
   * The place's name, e.g. "Berlin": also finds events that say no coordinates, only the city as a
   * topic (`t`) or in their `location`, as many bridges and calendars write them
   */
  nearName?: string | undefined;
}

/** The geohash cells the area touches; none without a place */
const areaCells = ({ near, radius = NEAR_RADIUS_KM }: AgendaArea): string[] =>
  isValidGeohash(near)
    ? geohashesForBounds(boundsAround(decodeGeohash(near), radius), {
        maxPrecision: NEAR_PRECISION,
      })
    : [];

/** Whether an event without coordinates names the place: as a topic, or in its location's words */
const namesPlace = (tags: readonly (readonly string[])[], name: string): boolean => {
  const words = ` ${textWords(name).join(' ')} `;
  return (
    words.trim() !== '' &&
    tags.some(
      ([tag, value = '']) =>
        (tag === 't' && ` ${textWords(value).join(' ')} ` === words) ||
        (tag === 'location' && ` ${textWords(value).join(' ')} `.includes(words))
    )
  );
};

/**
 * Whether an event is in the area. The cells asked for reach over its edge, so what relays answer
 * is checked by distance. One placed no closer than a cell (only its city is known) is in when the
 * area touches its cell; one without coordinates only when it names the place
 * (`nearName`). Without `near` every event is
 */
export const isInArea = (event: { tags: readonly (readonly string[])[] }, area: AgendaArea) => {
  if (!isValidGeohash(area.near)) return true;
  const hash = geohashOfTags(event.tags);
  if (!hash) return !!area.nearName && namesPlace(event.tags, area.nearName);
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

/** How the place may be written as a topic: "são paulo", "sao-paulo", "saopaulo" */
const placeTopics = (name: string): string[] => {
  const lower = name.trim().toLowerCase();
  const slug = slugify(lower, { foldAccents: true });
  return [...new Set([lower, slugify(lower), slug, slug.replaceAll('-', '')])].filter(Boolean);
};

/**
 * The filters of an area: its cells; with its name also the events that name it as a topic, and
 * the whole window's (up to the limit), as relays can't search a `location`: `isInArea` picks those
 */
const areaFilters = (filter: FetchFilter, query: AgendaQuery): FetchFilter[] => {
  const cells = areaCells(query);
  if (cells.length === 0) return [filter];
  const { '#g': _, ...anywhere } = filter;
  const near = { ...filter, '#g': cells };
  if (!query.nearName) return [near];
  // Relays take one `#t`: with a topic asked for, the window's events have it
  const named = anywhere['#t'] ? [] : [{ ...anywhere, '#t': placeTopics(query.nearName) }];
  return [near, ...named, anywhere];
};

/** The relay filters of an agenda (per area and link filter); none for an empty calendar */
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
  filter['#D'] = agendaDayTags(query.window);
  const links = query.linkFilters ?? [];
  const filters = areaFilters(filter, query);
  return links.length > 0
    ? filters.flatMap((area) => links.map((link) => ({ ...area, ...link })))
    : filters;
};
