/**
 * @stufftr/map - Places' ids as `i` tags hold them, and their pages on openstreetmap.org and
 * Google Maps
 */

export type OsmType = 'node' | 'way' | 'relation';

/** An `i` value as we write it: `osm:123` from before types were added is a node */
export const normalizePlaceId = (id: string): string =>
  /^osm:\d+$/.test(id) ? id.replace(':', ':node:') : id;

/** The OpenStreetMap element an `i` value names (`osm:node:1`, and the older `osm:1`) */
export const osmElementOf = (id: string): { type: OsmType; id: string } | undefined => {
  const match = /^osm:(node|way|relation):(\d+)$/.exec(normalizePlaceId(id));
  return match?.[1] && match[2] ? { type: match[1] as OsmType, id: match[2] } : undefined;
};

/** The `i` value of an OpenStreetMap element (docs/reference/nostr-conventions.md) */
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
