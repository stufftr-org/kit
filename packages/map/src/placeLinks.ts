/**
 * @stufftr/map - Places' ids as `i` tags hold them, and their pages on openstreetmap.org and
 * Google Maps
 */

import { decodeGeohash, encodeGeohash } from '@stufftr/core/helpers/geohash';
import { normalizeExternalId } from '@stufftr/core/nostr/nip73';

export type OsmType = 'node' | 'way' | 'relation';

/** An `i` value as we write it: `osm:123` from before types were added is a node */
export const normalizePlaceId = normalizeExternalId;

/** The OpenStreetMap element an `i` value names (`osm:node:1`, and the older `osm:1`) */
export const osmElementOf = (id: string): { type: OsmType; id: string } | undefined => {
  const match = /^osm:(node|way|relation):(\d+)$/.exec(normalizePlaceId(id));
  return match?.[1] && match[2] ? { type: match[1] as OsmType, id: match[2] } : undefined;
};

/** The `i` value of an OpenStreetMap element (NOSTR_CONVENTIONS.md) */
export const osmIdentifier = (type: string, id: string | number): string => `osm:${type}:${id}`;

/** The `i` value of a Google place, by its Places id */
export const googlePlaceIdentifier = (placeId: string): string => `gplace:${placeId}`;

/** The `i` value of a Google place, by its CID */
export const googleCidIdentifier = (cid: string): string => `gcid:${cid}`;

/** An element's page on openstreetmap.org */
export const osmUrl = (type: string, id: string | number): string =>
  `https://www.openstreetmap.org/${type}/${id}`;

/** A point on openstreetmap.org, marked */
export const osmPointUrl = (lat: number, lon: number, zoom = 17): string =>
  `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=${zoom}/${lat}/${lon}`;

const googleSearch = (params: Record<string, string>): string =>
  `https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', ...params })}`;

/**
 * A place on Google Maps by its Places id. `name` is what Google searches when it no longer knows
 * the id
 */
export const googleMapsPlaceUrl = (placeId: string, name = placeId): string =>
  googleSearch({ query: name || placeId, query_place_id: placeId });

/** A point on Google Maps */
export const googleMapsUrl = (lat: number, lon: number): string =>
  googleSearch({ query: `${lat},${lon}` });

/** A place on Google Maps by its CID */
export const googleMapsCidUrl = (cid: string): string =>
  `https://maps.google.com/?cid=${encodeURIComponent(cid)}`;

/** Characters of a geohash that says which place it is (±2.4 m); shorter ones are areas */
const POINT_LENGTH = 9;

export interface PlaceIdOptions {
  /** What Google searches when it no longer knows the place id */
  name?: string;
}

/** The page of a place's id (`osm:`, `gplace:`, `gcid:`, `geo:`) on its map; none for others */
export function placeIdUrl(id: string, { name }: PlaceIdOptions = {}): string | undefined {
  const osm = osmElementOf(id);
  if (osm) return osmUrl(osm.type, osm.id);
  const [, scheme, value = ''] = /^(gplace|gcid|geo):(.+)$/.exec(id) ?? [];
  if (scheme === 'gplace') return googleMapsPlaceUrl(value, name);
  if (scheme === 'gcid') return googleMapsCidUrl(value);
  const point = pointOfPlaceId(id);
  return point && osmPointUrl(point.lat, point.lon);
}

/** Where a `geo:<geohash>` id is */
export function pointOfPlaceId(id: string): { lat: number; lon: number } | undefined {
  const geohash = /^geo:([0-9b-hjkmnp-z]+)$/.exec(id)?.[1];
  if (!geohash) return undefined;
  const { lat, lon } = decodeGeohash(geohash);
  const round = (n: number) => Number(n.toFixed(5));
  return { lat: round(lat), lon: round(lon) };
}

/** A venue field's value, as far as its ids go (`VenueData` of `@stufftr/plugin-venue`) */
export interface IdentifiedPlace {
  osmType?: string;
  osmId?: string;
  googlePlaceId?: string;
  googleCid?: string;
  geohash?: string;
  lat?: number;
  lon?: number;
  name?: string;
}

/** The id of a place only known by its point; none when that is an area, not a point */
function pointId({ lat, lon, geohash = '' }: IdentifiedPlace): string | undefined {
  if (typeof lat !== 'number' || typeof lon !== 'number' || !geohash) return undefined;
  const point = encodeGeohash(lat, lon, POINT_LENGTH);
  // Read back from a post, the point is the middle of a short geohash's area
  const middle = decodeGeohash(geohash);
  const isMiddle = point === encodeGeohash(middle.lat, middle.lon, POINT_LENGTH);
  return isMiddle && geohash.length < POINT_LENGTH - 1 ? undefined : `geo:${point}`;
}

/** The ids OpenStreetMap and Google know a place by, in that order; none for only a point */
export function placeIdsOf(place: IdentifiedPlace): string[] {
  const { osmType, osmId, googlePlaceId, googleCid } = place;
  // Some values hold the type in the id too (`node:1`)
  const osm = String(osmId ?? '').replace(/^(node|way|relation):/, '');
  return [
    ...(osmType && osm ? [osmIdentifier(osmType, osm)] : []),
    ...(googlePlaceId ? [googlePlaceIdentifier(googlePlaceId)] : []),
    ...(googleCid ? [googleCidIdentifier(googleCid)] : []),
  ];
}

/**
 * The one id a place is named by where only one fits (an item of a list): OpenStreetMap's, else
 * Google's, else its exact point as NIP-73's `geo:<geohash>`; none for an area
 */
export const placeIdOf = (place: IdentifiedPlace): string | undefined =>
  placeIdsOf(place)[0] ?? pointId(place);
