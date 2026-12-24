/**
 * @stufftr/map - A place on a map, whatever source it came from
 *
 * Every source gives `MapItem`s; places that share an id (an OpenStreetMap element, a Google
 * place, a wiki page) are one item (`mergeItems`), the first source's data first.
 */

import { encodeGeohash, type GeoCoordinates } from '@stufftr/core/helpers/geohash';
import type { SignedEvent } from '@stufftr/signer';

export interface MapItem extends GeoCoordinates {
  /** Unique among a source's items; `osm:<type>:<id>` for an OpenStreetMap place */
  id: string;
  name: string;
  address?: string;
  description?: string;
  category?: string;
  website?: string;
  phone?: string;
  hours?: string;
  photo?: string;
  rating?: number;
  reviewCount?: number;
  price?: string;
  /**
   * What the place is known by elsewhere, as in `i` tags: `osm:node:1`, `gplace:<place id>`,
   * `gcid:<cid>`; its wiki page as `30818:<pubkey>:<d-tag>`
   */
  ids?: readonly string[];
  /**
   * Those of its ids known only from posts in the reader's private spaces (`nostrSource`): the page
   * around the map isn't told them, nor are the relays it names (`openPlaceIds`, `placeRelays`)
   */
  privateIds?: readonly string[];
  /** The ids of the sources it came from (set by the map) */
  sources?: readonly string[];
  /** The Nostr events about it, when it came from them */
  events?: readonly SignedEvent[];
  /** Not to be drawn on the map: Google's terms don't allow its places on other maps */
  offMap?: boolean;
  /** The app's own data of the place, kept as it is */
  data?: unknown;
}

const OSM_ID = /^osm:(node|way|relation):(\d+)$/;

export type OsmType = 'node' | 'way' | 'relation';

/** An `i` value as we write it: `osm:123` from before types were added is a node */
export const normalizePlaceId = (id: string): string =>
  /^osm:\d+$/.test(id) ? id.replace(':', ':node:') : id;

/** Every id of a place, its own included when it names an OpenStreetMap element */
export const placeIds = (item: MapItem): string[] => [
  ...new Set([
    ...(OSM_ID.test(item.id) ? [item.id] : []),
    ...(item.ids ?? []).map(normalizePlaceId),
  ]),
];

/** The place's ids a page may know: without those only the reader's private posts tell */
export const openPlaceIds = (item: MapItem): string[] =>
  placeIds(item).filter((id) => !item.privateIds?.includes(id));

/** Where to ask about the place: not the given relays (a page's) when that tells a private id */
export const placeRelays = <T extends readonly string[]>(
  item: MapItem,
  relays: T | undefined
): T | undefined => (item.privateIds?.length ? undefined : relays);

const idWith = (item: MapItem, prefix: string): string | undefined =>
  placeIds(item)
    .find((id) => id.startsWith(prefix))
    ?.slice(prefix.length);

export const osmOf = (item: MapItem): { type: OsmType; id: string } | undefined => {
  const match = placeIds(item)
    .map((id) => OSM_ID.exec(id))
    .find(Boolean);
  return match?.[1] && match[2] ? { type: match[1] as OsmType, id: match[2] } : undefined;
};

export const googlePlaceIdOf = (item: MapItem): string | undefined => idWith(item, 'gplace:');
export const googleCidOf = (item: MapItem): string | undefined => idWith(item, 'gcid:');

/** The place's wiki page (`30818:<pubkey>:<d-tag>`), when known */
export const wikiPageOf = (item: MapItem): string | undefined =>
  placeIds(item).find((id) => id.startsWith('30818:'));

/** The place on openstreetmap.org: its element, else its point */
export const osmLink = (item: MapItem): string => {
  const osm = osmOf(item);
  return osm
    ? `https://www.openstreetmap.org/${osm.type}/${osm.id}`
    : `https://www.openstreetmap.org/?mlat=${item.lat}&mlon=${item.lon}#map=17/${item.lat}/${item.lon}`;
};

/** The place on Google Maps: by its place id, its CID, else its name at its point */
export const googleLink = (item: MapItem): string => {
  const placeId = googlePlaceIdOf(item);
  const cid = googleCidOf(item);
  if (!placeId && cid) return `https://maps.google.com/?cid=${encodeURIComponent(cid)}`;
  const url = new URL('https://www.google.com/maps/search/');
  url.searchParams.set('api', '1');
  url.searchParams.set('query', placeId ? item.name : `${item.lat},${item.lon}`);
  if (placeId) url.searchParams.set('query_place_id', placeId);
  return url.toString();
};

/** A link safe to put in `href` or `src`: only http(s), others come from strangers' data */
export const webLink = (value: string | undefined): string | undefined => {
  if (!value) return undefined;
  const text = /^[\w-]+(\.[\w-]+)+([/?#]|$)/.test(value) ? `https://${value}` : value;
  return /^https?:\/\//i.test(text) && URL.canParse(text) ? text : undefined;
};

/** Two items of one place: `first`'s data, completed from `second`; both one's ids and events */
const joined = (first: MapItem, second: MapItem): MapItem => {
  const known = Object.fromEntries(
    Object.entries(first).filter(([, value]) => value !== undefined && value !== '')
  );
  const events = [...(first.events ?? []), ...(second.events ?? [])];
  // A post that doesn't name its place is named by its text: the other's name is the place's
  const named = first.events && first.description?.startsWith(first.name) ? second : first;
  const ids = [...new Set([...placeIds(first), ...placeIds(second)])];
  const open = new Set([...openPlaceIds(first), ...openPlaceIds(second)]);
  const unique = [...new Map(events.map((event) => [event.id, event])).values()];
  return {
    ...second,
    ...known,
    name: named.name,
    ids,
    privateIds: ids.filter((id) => !open.has(id)),
    sources: [...new Set([...(first.sources ?? []), ...(second.sources ?? [])])],
    ...(unique.length > 0 ? { events: unique } : {}),
    // Known from somewhere else too: it may be drawn
    offMap: first.offMap && second.offMap,
  } as MapItem;
};

/** The slots of the places these ids are known in, in order */
const slotsOf = (keys: readonly string[], byId: ReadonlyMap<string, number>): number[] =>
  [...new Set(keys.flatMap((key) => byId.get(key) ?? []))].sort((a, b) => a - b);

/** Points the ids of the slots `from` to `to` */
function moveSlots(byId: Map<string, number>, from: readonly number[], to: number): void {
  for (const [key, slot] of byId) if (from.includes(slot)) byId.set(key, to);
}

/** Items without duplicates: those sharing an id are one, in the order they were first seen */
export function mergeItems(items: Iterable<MapItem>): MapItem[] {
  const merged = new Map<number, MapItem>();
  const byId = new Map<string, number>();
  let next = 0;
  for (const item of items) {
    const keys = [`own:${item.sources?.[0] ?? ''}:${item.id}`, ...placeIds(item)];
    const found = slotsOf(keys, byId);
    const slot = found[0] ?? next++;
    // An item may join several seen before (a wiki page that knows both ids)
    const all = [...found.flatMap((n) => merged.get(n) ?? []), item];
    const place = all.reduce(joined, all[0] as MapItem);
    for (const n of found) merged.delete(n);
    merged.set(slot, found.length > 0 ? place : item);
    if (found.length > 1) moveSlots(byId, found, slot);
    for (const key of keys) byId.set(key, slot);
  }
  return [...merged.entries()].sort(([a], [b]) => a - b).map(([, item]) => item);
}

/**
 * The place as a venue field's value (`VenueData` of `@stufftr/plugin-venue`), e.g. to fill in a
 * review or its wiki page. For a place only Google has, its id and name: its position isn't ours
 */
export const venueOf = (item: MapItem) => {
  const osm = osmOf(item);
  const { lat, lon, name, address } = item;
  return {
    ...(item.offMap ? {} : { geohash: encodeGeohash(lat, lon, 9), lat, lon }),
    name: [name, address?.startsWith(name) ? address.slice(name.length + 1).trim() : address]
      .filter(Boolean)
      .join(', '),
    osmType: osm?.type,
    osmId: osm?.id,
    googlePlaceId: googlePlaceIdOf(item),
    googleCid: googleCidOf(item),
  };
};
