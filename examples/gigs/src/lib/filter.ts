/**
 * The browse page's filter: in the page's link (`#/?city=…&g=…&genre=…&view=…&from=…`), so it
 * can be shared, and remembered for the next visit; and the cities picked before.
 */

import type { VenueData } from '@stufftr/plugin-venue';
import { store } from './store';

/** The views: the agenda's view and number of days */
export const VIEWS = {
  list: { view: 'list', label: 'Days' },
  week: { view: 'list', days: 7, label: 'Week' },
  month: { view: 'month', label: 'Month' },
} as const satisfies Record<string, { view: 'list' | 'month'; days?: number; label: string }>;

export type ViewId = keyof typeof VIEWS;

const isView = (id: string): id is ViewId => id in VIEWS;

export interface Filter {
  /** The city's name, e.g. "Bangkok, Thailand" */
  city: string;
  /** Its geohash: gigs around it show */
  g: string;
  genre: string;
  view: ViewId;
  /** The agenda's first day */
  from?: string;
}

const FILTER_KEYS = ['city', 'g', 'genre', 'view', 'from'] as const;

/** The filter from the page's link, else as last used */
export const readFilter = (query: string): Filter => {
  const params = new URLSearchParams(query);
  // Any part of a filter: two people see the same from one link, whatever they used last
  const has = FILTER_KEYS.some((key) => params.has(key));
  const get = (key: string) => (has ? params.get(key) : store.get(`gigs:${key}`)) ?? '';
  const view = get('view');
  return {
    city: get('city'),
    g: get('g'),
    genre: get('genre'),
    view: isView(view) ? view : 'list',
    from: params.get('from') ?? undefined,
  };
};

/** Remembers the filter and puts it in the page's link (without reloading the page) */
export const writeFilter = (filter: Filter): void => {
  const params = new URLSearchParams();
  for (const key of FILTER_KEYS) {
    const value = filter[key];
    if (value) params.set(key, value);
    if (key !== 'from') store.set(`gigs:${key}`, value || null);
  }
  history.replaceState(null, '', `#/?${params}`);
};

/** What the agendas' filter bar says here: this app is no community's page */
export const BAR_MESSAGES = { reset: 'Reset' };

/** Cities picked before, the latest first: name and geohash. Several can have one name */
const RECENT_CITIES = 8;
type RecentCity = readonly [name: string, g: string];
export const recentCities = (): RecentCity[] => {
  try {
    return JSON.parse(store.get('gigs:cities') ?? '[]');
  } catch {
    return [];
  }
};
/** A city without its region and country */
export const shortName = (name: string): string => name.split(',')[0] ?? '';
/** The same city: one remembered before had a shorter geohash, and no region in its name */
const isSameCity = ([a, aG]: RecentCity, [b, bG]: RecentCity): boolean =>
  shortName(a) === shortName(b) && (aG.startsWith(bG) || bG.startsWith(aG));
export const rememberCity = (name: string, g: string): void => {
  const recent = recentCities().filter((city) => !isSameCity(city, [name, g]));
  store.set('gigs:cities', JSON.stringify([[name, g], ...recent].slice(0, RECENT_CITIES)));
};

/** A city as the agenda's place; none without one */
export const placeOf = ({ name, g }: { name: string; g: string }) =>
  g ? { near: g, names: [shortName(name)] } : undefined;

/** A city's name in a search result, e.g. "Springfield, Illinois, United States" */
export const cityName = ({ name, address }: VenueData): string => {
  const parts = [address?.city ?? shortName(name ?? ''), address?.state, address?.country];
  return [...new Set(parts.filter(Boolean))].join(', ');
};
