/**
 * @stufftr/map - Places from a list: given in the page, loaded from a URL (JSON, GeoJSON), or by
 * the app's own function
 */

import type { Result } from '@stufftr/core/helpers/result';
import { fail } from '@stufftr/core/helpers/result';
import { type MapItem, webLink } from './mapItem';
import type { MapSource } from './mapSource';

type Data = Record<string, unknown>;

const isData = (value: unknown): value is Data =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const textOf = (...values: unknown[]): string | undefined => {
  const found = values.find((v) => (typeof v === 'string' && v.trim()) || typeof v === 'number');
  return found === undefined ? undefined : String(found).trim();
};

const numberOf = (...values: unknown[]): number | undefined => {
  const found = values.find((v) => v !== null && v !== '' && Number.isFinite(Number(v)));
  return found === undefined ? undefined : Number(found);
};

/** Ids by the names lists give them */
const idsOf = (from: Data): string[] => {
  const ids = Array.isArray(from.ids) ? from.ids.filter((id) => typeof id === 'string') : [];
  const placeId = textOf(from.googlePlaceId, from.google_place_id, from.placeId, from.place_id);
  const cid = textOf(from.googleCid, from.cid);
  const osmId = textOf(from.osmId, from.osm_id);
  const osmType = textOf(from.osmType, from.osm_type) ?? 'node';
  return [
    ...ids,
    ...(osmId ? [osmId.startsWith('osm:') ? osmId : `osm:${osmType}:${osmId}`] : []),
    ...(placeId?.startsWith('ChIJ') ? [`gplace:${placeId}`] : []),
    ...(cid && /^\d+$/.test(cid) ? [`gcid:${cid}`] : []),
  ];
};

/**
 * A list's entry as a place, by the usual names of its keys: `lat` and `lon`, `lng` or
 * `coordinates`, `name` or `title`, …; those in `properties` (GeoJSON) or `extensions` too. None
 * without a position
 */
export function recordToItem(record: unknown, index = 0): MapItem | undefined {
  if (!isData(record)) return undefined;
  const from: Data = {
    ...(isData(record.extensions) ? record.extensions : {}),
    ...(isData(record.properties) ? record.properties : {}),
    ...Object.fromEntries(Object.entries(record).filter(([, v]) => v !== undefined && v !== '')),
  };
  const geometry = isData(record.geometry) ? record.geometry : undefined;
  const pair = geometry?.type === 'Point' ? geometry.coordinates : undefined;
  const at = isData(from.coordinates) ? from.coordinates : from;
  const [pointLon, pointLat] = Array.isArray(pair) ? pair : [];
  const lat = numberOf(pointLat, at.lat, at.latitude);
  const lon = numberOf(pointLon, at.lon, at.lng, at.longitude);
  if (lat === undefined || lon === undefined || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return undefined;
  }
  return {
    id: textOf(from.id) ?? `${index}`,
    name: textOf(from.name, from.title) ?? '',
    lat,
    lon,
    address: textOf(from.address),
    description: textOf(from.description),
    category: textOf(
      from.category,
      from.specialty,
      from.type === 'Feature' ? undefined : from.type
    ),
    website: webLink(textOf(from.website, from.url)),
    phone: textOf(from.phone),
    hours: textOf(from.hours, from.openingHours, from.opening_hours),
    photo: webLink(textOf(from.photo, from.imageUrl, from.image)),
    rating: numberOf(from.rating),
    reviewCount: numberOf(from.reviewCount, from.reviews),
    price: textOf(from.priceRange, from.price),
    ids: idsOf(from),
    data: record,
  };
}

/** The entries of a list's JSON: an array, or the one in GeoJSON's or a list's object */
export const recordsOf = (data: unknown): unknown[] => {
  if (Array.isArray(data)) return data;
  if (!isData(data)) return [];
  const list = [data.features, data.locations, data.items, data.places].find(Array.isArray);
  return (list as unknown[] | undefined) ?? [];
};

export interface ListSourceOptions extends Partial<Omit<MapSource, 'query' | 'whole'>> {
  /** The places themselves */
  items?: readonly MapItem[];
  /** JSON or GeoJSON to load; a service worker or the browser may keep it for offline use */
  url?: string;
  /** Or a function loading it */
  load?: () => Promise<unknown>;
  /** An entry's place, instead of `recordToItem`; none to leave it out */
  toItem?: (entry: never, index: number) => MapItem | undefined;
  fetchFn?: typeof fetch;
}

export function listSource(options: ListSourceOptions): MapSource {
  const { items, url, load, toItem = recordToItem, fetchFn, ...rest } = options;
  const read = async (): Promise<unknown> => {
    if (load) return load();
    if (!url) return [];
    const response = await (fetchFn ?? fetch)(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  };
  return {
    id: 'list',
    ...rest,
    whole: true,
    query: async (): Promise<Result<MapItem[]>> => {
      if (items) return { success: true, data: [...items] };
      try {
        const entries = recordsOf(await read());
        const places = entries.flatMap((entry, i) => toItem(entry as never, i) ?? []);
        return { success: true, data: places };
      } catch (error) {
        return fail(error);
      }
    },
  };
}
