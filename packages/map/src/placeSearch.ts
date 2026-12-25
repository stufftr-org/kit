/**
 * @stufftr/map - Searching a map: its own places, then the outside searches (OpenStreetMap, Google)
 *
 * Each is a provider, asked on its own and shown as its own group, in the page's order: scores of
 * different searches can't be compared. Ones that forbid searching while typing (the public
 * Nominatim) are asked on Enter.
 */

import type { GeoBounds } from '@stufftr/core/helpers/geoArea';
import type { GeoCoordinates } from '@stufftr/core/helpers/geohash';
import { searchGooglePlaces } from './google';
import { googlePlacesKey, mapConfig } from './mapConfig';
import { type MapItem, webLink } from './mapItem';
import { type NominatimResult, nominatimSearch, nominatimToItem } from './nominatim';
import { osmPlaceNear, placeNameKey } from './osmNearby';

/** A result: a place to open, or an area (a city, a country) to look at */
export interface SearchHit {
  kind: 'place' | 'area';
  item: MapItem;
  /** An area's bounds, to fit in the view */
  bounds?: GeoBounds;
  /** The place to open when picked, when finding it takes another request (a Google result) */
  resolve?: () => Promise<MapItem>;
}

export interface SearchRequest {
  text: string;
  /** The middle of the map: nearer results are preferred */
  near?: GeoCoordinates;
  /** The places on the map now */
  items: readonly MapItem[];
  signal: AbortSignal;
}

export interface SearchProvider {
  /** `own`, `osm`, `google` name the built-in ones (their labels are in the messages) */
  id: string;
  label?: string;
  /** Whether to ask it while typing; else on Enter */
  asYouType: () => boolean;
  /** Whether to ask it at all now; default yes */
  enabled?: () => boolean;
  search: (request: SearchRequest) => Promise<SearchHit[]>;
}

/** The map's places having every word of the text, those with it in the name first */
export function searchItems(items: readonly MapItem[], text: string, limit = 5): MapItem[] {
  const words = text.split(/\s+/).map(placeNameKey).filter(Boolean);
  if (words.length === 0) return [];
  const found = items.flatMap((item) => {
    const name = placeNameKey(item.name);
    const all = `${name} ${placeNameKey([item.address, item.description, item.category].filter(Boolean).join(' '))}`;
    if (!words.every((word) => all.includes(word))) return [];
    return [{ item, inName: words.every((word) => name.includes(word)) }];
  });
  return [...found.filter((f) => f.inName), ...found.filter((f) => !f.inName)]
    .slice(0, limit)
    .map((f) => f.item);
}

export const ownProvider = (limit = 5): SearchProvider => ({
  id: 'own',
  asYouType: () => true,
  search: async ({ items, text }) =>
    searchItems(items, text, limit).map((item) => ({ kind: 'place', item })),
});

/** What Nominatim calls an area to look at, rather than a place to open */
const isArea = (r: NominatimResult): boolean => r.class === 'boundary' || r.class === 'place';

const boundsOf = (r: NominatimResult): GeoBounds | undefined => {
  const [south, north, west, east] = (r.boundingbox ?? []).map(Number);
  return [south, north, west, east].every((n) => Number.isFinite(n))
    ? ({ south, north, west, east } as GeoBounds)
    : undefined;
};

export const osmHit = (result: NominatimResult): SearchHit => {
  const found = nominatimToItem(result);
  const item = { ...found, website: webLink(found.website) };
  return isArea(result)
    ? { kind: 'area', item, bounds: boundsOf(result) }
    : { kind: 'place', item };
};

/** Nominatim's `viewbox` around a point: nearer results first, others not left out */
const nearBox = ({ lat, lon }: GeoCoordinates, degrees = 0.5): string =>
  [lon - degrees, lat + degrees, lon + degrees, lat - degrees].join(',');

export const osmProvider = (limit = 8): SearchProvider => ({
  id: 'osm',
  asYouType: () => mapConfig().nominatimAsYouType,
  search: async ({ text, near, signal }) => {
    const params = { limit: String(limit), ...(near ? { viewbox: nearBox(near) } : {}) };
    return (await nominatimSearch(text, params, { signal })).map(osmHit);
  },
});

/** A Google result's place on OpenStreetMap, with both ids; else only Google's, not to be drawn */
export async function resolveGoogleItem(item: MapItem): Promise<MapItem> {
  const near = await osmPlaceNear(item.name, item).catch(() => undefined);
  if (!near) return item;
  const place = osmHit(near).item;
  return { ...place, ids: [...(place.ids ?? []), ...(item.ids ?? [])] };
}

export const googleProvider = (): SearchProvider => ({
  id: 'google',
  asYouType: () => false,
  enabled: () => mapConfig().googleSearch,
  search: async ({ text, near }) => {
    const key = await googlePlacesKey();
    if (!key) return [];
    const found = await searchGooglePlaces(text, key, { near });
    if (!found.success) throw found.error;
    return found.data.flatMap(({ id, name, address, lat, lon }): SearchHit[] => {
      if (!name || lat === undefined || lon === undefined) return [];
      const ids = [`gplace:${id}`];
      const item: MapItem = { id: `gplace:${id}`, name, address, lat, lon, ids, offMap: true };
      return [{ kind: 'place', item, resolve: () => resolveGoogleItem(item) }];
    });
  },
});

/** Our places, then OpenStreetMap, then Google when it's on */
export const defaultProviders = (): SearchProvider[] => [
  ownProvider(),
  osmProvider(),
  googleProvider(),
];
