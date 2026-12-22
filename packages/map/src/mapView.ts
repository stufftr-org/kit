/**
 * @stufftr/map - Where a map looks, and links to it
 *
 * The parameters are WorldTrip's: `lat`, `lng` (or `lon`), `zoom` or `radius_km`, `venue`, and
 * `osm` for a place by its id.
 */

import type { GeoCoordinates } from '@stufftr/core/helpers/geohash';
import { type MapItem, osmOf, placeIds } from './mapItem';
import { placeNameKey } from './osmNearby';

export interface MapView extends GeoCoordinates {
  zoom: number;
}

/** The world, for a map that isn't told where to look */
export const WORLD_VIEW: MapView = { lat: 25, lon: 10, zoom: 2 };

/** The zoom of a place opened from a search or link: close enough that pins stand alone */
export const PLACE_ZOOM = 16;

export interface MapLink {
  view?: MapView;
  /** The place to open: by its id, else by its name among the map's places */
  placeId?: string;
  placeName?: string;
}

const numberIn = (params: URLSearchParams, ...names: string[]): number | undefined => {
  const text = names.map((name) => params.get(name)).find((v) => v !== null && v.trim() !== '');
  const value = Number(text ?? Number.NaN);
  return Number.isFinite(value) ? value : undefined;
};

/** The zoom showing about `radiusKm` around a point */
export const zoomForRadius = (radiusKm: number): number =>
  Math.max(3, Math.min(18, Math.round(14 - Math.log2(radiusKm / 3))));

/** What a link's parameters say to show */
export function linkFromParams(params: URLSearchParams): MapLink {
  const lat = numberIn(params, 'lat');
  const lon = numberIn(params, 'lng', 'lon');
  const radius = numberIn(params, 'radius_km');
  const byRadius = radius !== undefined && radius > 0 ? zoomForRadius(radius) : PLACE_ZOOM;
  const osm = params.get('osm')?.replace(/^osm:/, '').replace('/', ':');
  const inWorld = lat !== undefined && lon !== undefined && Math.abs(lat) <= 90;
  return {
    ...(inWorld ? { view: { lat, lon, zoom: numberIn(params, 'zoom') ?? byRadius } } : {}),
    ...(osm ? { placeId: `osm:${/^\d+$/.test(osm) ? `node:${osm}` : osm}` } : {}),
    ...(params.get('venue') ? { placeName: params.get('venue') ?? undefined } : {}),
  };
}

/** The parameters of a link to a view, and the place open in it; other parameters stay */
export function paramsForView(
  view: MapView,
  item?: MapItem,
  params: URLSearchParams = new URLSearchParams()
): URLSearchParams {
  const next = new URLSearchParams(params);
  for (const name of ['lat', 'lng', 'lon', 'zoom', 'radius_km', 'venue', 'osm']) next.delete(name);
  next.set('lat', (item ?? view).lat.toFixed(5));
  next.set('lng', (item ?? view).lon.toFixed(5));
  next.set('zoom', String(Math.round(view.zoom)));
  if (item?.name) next.set('venue', item.name);
  const osm = item && osmOf(item);
  if (osm) next.set('osm', `${osm.type}:${osm.id}`);
  return next;
}

/** The place a link names among the map's: by id, by the same name, else one name in the other */
export function findLinked(items: readonly MapItem[], link: MapLink): MapItem | undefined {
  const { placeId, placeName } = link;
  const byId = placeId && items.find((item) => placeIds(item).includes(placeId));
  if (byId) return byId;
  const wanted = placeNameKey(placeName ?? '');
  if (wanted.length < 3) return undefined;
  const named = items.map((item) => ({ item, name: placeNameKey(item.name) }));
  return (
    named.find(({ name }) => name === wanted) ??
    named.find(({ name }) => name.length >= 3 && (name.includes(wanted) || wanted.includes(name)))
  )?.item;
}
