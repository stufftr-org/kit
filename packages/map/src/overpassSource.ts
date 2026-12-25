/**
 * @stufftr/map - Places from OpenStreetMap by their tags, in the visible area (e.g. every place
 * taking Bitcoin)
 */

import type { GeoBounds } from '@stufftr/core/helpers/geoArea';
import type { Result } from '@stufftr/core/helpers/result';
import { fail } from '@stufftr/core/helpers/result';
import { getLocale } from '@stufftr/ui';
import { createAreaCache } from './areaCache';
import { OSM_ATTRIBUTION } from './mapConfig';
import { type MapItem, webLink } from './mapItem';
import type { MapSource } from './mapSource';
import {
  type OverpassElement,
  type OverpassOptions,
  overpassElements,
  queryOverpass,
} from './overpass';

const areaOf = ({ south, west, north, east }: GeoBounds): string =>
  [south, west, north, east].join(',');

/** An area across the antimeridian as the two Overpass can take */
const boxes = (bounds: GeoBounds): GeoBounds[] =>
  bounds.west <= bounds.east
    ? [bounds]
    : [
        { ...bounds, east: 180 },
        { ...bounds, west: -180 },
      ];

/**
 * The query for elements having any of `filters` in an area, each a filter as Overpass writes it:
 * `["amenity"="cafe"]`, `["payment:lightning"]["payment:lightning"!="no"]`
 */
export const overpassQuery = (
  filters: readonly string[],
  bounds: GeoBounds,
  limit = 2000
): string =>
  `[out:json][timeout:25];(${filters
    .flatMap((filter) => boxes(bounds).map((box) => `nwr${filter}(${areaOf(box)});`))
    .join('')});out center tags ${limit};`;

/** An OpenStreetMap element as a place; `locale` picks its name; none without a position */
export function osmToItem(element: OverpassElement, locale?: string): MapItem | undefined {
  const point = element.center ?? element;
  if (typeof point.lat !== 'number' || typeof point.lon !== 'number') return undefined;
  const tags = element.tags ?? {};
  const language = locale?.split('-')[0];
  const category = tags.amenity ?? tags.shop ?? tags.tourism ?? tags.leisure ?? tags.craft;
  const id = `osm:${element.type}:${element.id}`;
  const street = [tags['addr:street'], tags['addr:housenumber']].filter(Boolean).join(' ');
  return {
    id,
    lat: point.lat,
    lon: point.lon,
    name:
      (language && tags[`name:${language}`]) ||
      tags.name ||
      tags['name:en'] ||
      tags.int_name ||
      tags.brand ||
      category?.replace(/_/g, ' ') ||
      id,
    address: [street, tags['addr:city']].filter(Boolean).join(', ') || undefined,
    category: category?.replace(/_/g, ' '),
    description: tags.description,
    website: webLink(tags.website ?? tags['contact:website']),
    phone: tags.phone ?? tags['contact:phone'],
    hours: tags.opening_hours,
    ids: [id],
    data: tags,
  };
}

export interface OverpassSourceOptions extends Partial<Omit<MapSource, 'query' | 'whole'>> {
  /** Overpass filters, any of which an element matches: `['["amenity"="cafe"]']` */
  filters: readonly string[];
  /** The place of an element, instead of `osmToItem`; none to leave it out */
  toItem?: (element: OverpassElement) => MapItem | undefined;
  /** Default 2000 */
  limit?: number;
  /** Which language's names to show; default the app's (`setLocale` of `@stufftr/ui`) */
  locale?: () => string | undefined;
  /**
   * The app's own server instead of Overpass: asked with `north`, `south`, `east` and `west`,
   * answering as Overpass does (`{ elements }`). It can cache for all users, name itself to
   * Overpass, and uses `queryOverpass` and `overpassQuery`
   */
  proxyUrl?: string;
  overpass?: Omit<OverpassOptions, 'signal'>;
}

async function askProxy(
  proxyUrl: string,
  bounds: GeoBounds,
  fetchFn: typeof fetch = fetch
): Promise<Result<OverpassElement[]>> {
  const { north, south, east, west } = bounds;
  const params = new URLSearchParams(
    Object.entries({ north, south, east, west }).map(([k, v]) => [k, String(v)])
  );
  try {
    const response = await fetchFn(`${proxyUrl}${proxyUrl.includes('?') ? '&' : '?'}${params}`);
    if (!response.ok) return fail(`HTTP ${response.status}`);
    const elements = overpassElements(await response.json());
    return elements ? { success: true, data: elements } : fail('Not an Overpass answer');
  } catch (error) {
    return fail(error);
  }
}

export function overpassSource(options: OverpassSourceOptions): MapSource {
  const { filters, toItem, limit, locale = getLocale, proxyUrl, overpass, ...rest } = options;
  const cached = createAreaCache<OverpassElement[]>();
  return {
    id: 'osm',
    minZoom: 10,
    attribution: OSM_ATTRIBUTION,
    ...rest,
    // Not aborted with the view: the answer is cached, and other views may wait for it
    query: async ({ bounds }) => {
      const answer = await cached(bounds, (area) =>
        proxyUrl
          ? askProxy(proxyUrl, area, overpass?.fetchFn)
          : queryOverpass(overpassQuery(filters, area, limit), overpass)
      );
      if (!answer.success) return answer;
      const language = locale();
      const items = answer.data.flatMap(
        (element) => (toItem ? toItem(element) : osmToItem(element, language)) ?? []
      );
      return { success: true, data: items };
    },
  };
}
