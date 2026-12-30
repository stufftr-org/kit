/**
 * @stufftr/map - Places and addresses from Nominatim (OpenStreetMap's search), on the configured
 * server (`mapConfig().nominatimUrl`). The public one allows one request per second and no search
 * while typing.
 */

import { getLocale } from '@stufftr/ui';
import { mapConfig } from './mapConfig';
import type { MapItem } from './mapItem';
import { type OsmType, osmIdentifier } from './placeLinks';

/** A place as Nominatim gives it */
export interface NominatimResult {
  lat: string;
  lon: string;
  /** The place's own name, when it has one */
  name?: string;
  display_name: string;
  osm_type: OsmType;
  osm_id: number;
  place_id: number;
  licence: string;
  class: string;
  type: string;
  /** Present with `addressdetails=1` */
  address?: Record<string, string>;
  /** What the result is: `country`, `city`, `town`, `amenity`, … */
  addresstype?: string;
  /** Present with `extratags=1`, e.g. `wikidata` */
  extratags?: Record<string, string> | null;
  /** Its names by language, with `namedetails=1`: `name` (the local one), `name:en`, … */
  namedetails?: Record<string, string> | null;
  /** South, north, west, east */
  boundingbox?: [string, string, string, string];
}

export interface NominatimOptions {
  /** Default: the app's locale, else the browser's */
  language?: string;
  signal?: AbortSignal;
  fetchFn?: typeof fetch;
}

async function ask<T>(
  path: string,
  params: Record<string, string>,
  { language = getLocale(), signal, fetchFn = fetch }: NominatimOptions
): Promise<T> {
  const url = new URL(`${mapConfig().nominatimUrl.replace(/\/+$/, '')}/${path}`);
  const all = { format: 'json', addressdetails: '1', namedetails: '1', ...params };
  for (const [name, value] of Object.entries(all)) url.searchParams.set(name, value);
  if (language) url.searchParams.set('accept-language', language);
  const response = await fetchFn(url.toString(), signal ? { signal } : undefined);
  if (!response.ok) throw new Error(`Nominatim ${path} failed: ${response.status}`);
  return (await response.json()) as T;
}

/** Places matching a text; `params` are Nominatim's (`featureType`, `viewbox`, `bounded`, …) */
export const nominatimSearch = (
  query: string,
  params: Record<string, string> = {},
  options: NominatimOptions = {}
): Promise<NominatimResult[]> =>
  ask('search', { extratags: '1', limit: '8', ...params, q: query }, options);

/** Nominatim's most elements per lookup */
const LOOKUP_MAX = 50;

/** OpenStreetMap elements with their addresses, the first 50 in one request; none for unknown ones */
export const nominatimLookupAll = async (
  elements: readonly { type: OsmType; id: string | number }[],
  options: NominatimOptions = {}
): Promise<NominatimResult[]> => {
  if (elements.length === 0) return [];
  const osmIds = elements
    .slice(0, LOOKUP_MAX)
    .map(({ type, id }) => `${type.charAt(0).toUpperCase()}${id}`)
    .join(',');
  return ask<NominatimResult[]>('lookup', { extratags: '1', osm_ids: osmIds }, options);
};

/** An OpenStreetMap element with its address; null when there's none */
export const nominatimLookup = async (
  type: OsmType,
  id: string | number,
  options: NominatimOptions = {}
): Promise<NominatimResult | null> =>
  (await nominatimLookupAll([{ type, id }], options))[0] ?? null;

/** The address at a point */
export const nominatimReverse = (
  lat: number,
  lon: number,
  options: NominatimOptions = {}
): Promise<NominatimResult | null> =>
  ask('reverse', { lat: String(lat), lon: String(lon), zoom: '18' }, options);

/**
 * What a place is called where it is, in English and in the reader's language, each once: posts
 * may name it either way ("Praha", "Prague"). Not every language it has: "Praga" is Prague in
 * Polish and a district of Warsaw
 */
export const nominatimNames = ({ name, namedetails }: NominatimResult): string[] =>
  [...new Set([namedetails?.name, namedetails?.['name:en'], name].filter((n) => !!n))] as string[];

/** A Nominatim result as a place on the map */
export function nominatimToItem(result: NominatimResult): MapItem {
  const id = osmIdentifier(result.osm_type, result.osm_id);
  const all = result.display_name;
  const name = result.name || all.split(',')[0]?.trim() || all;
  const names = nominatimNames(result);
  return {
    id,
    lat: Number(result.lat),
    lon: Number(result.lon),
    name,
    ...(names.length > 0 ? { names } : {}),
    // The name comes first in it
    address: (all.startsWith(`${name}, `) ? all.slice(name.length + 2) : all) || undefined,
    category: result.type?.replace(/_/g, ' '),
    website: result.extratags?.website,
    phone: result.extratags?.phone,
    hours: result.extratags?.opening_hours,
    ids: [id],
  };
}
