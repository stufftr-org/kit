/**
 * @stufftr/core/helpers - An area on a map (#508)
 *
 * Map bounds as the geohash cells covering them, so relays find what is in view by its `g` tags
 * (`areaFilter`), and what clients need around it: whether a point is inside, bounds around a
 * point, padding. Bounds across the antimeridian have `west` greater than `east`.
 */

import { encodeGeohash, type GeoCoordinates } from './geohash';

export interface GeoBounds {
  north: number;
  south: number;
  east: number;
  west: number;
}

/** Kilometres of a degree of latitude */
const DEGREE_KM = 111.32;
/** Cells asked for at most: relays refuse filters with very many values */
const MAX_CELLS = 120;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

const wrapLon = (lon: number): number => {
  const wrapped = ((((lon + 180) % 360) + 360) % 360) - 180;
  return wrapped === -180 && lon > 0 ? 180 : wrapped;
};

/** Bounds within ±90 and ±180: a map scrolled around the world gives longitudes beyond them */
export const normalizeBounds = ({ north, south, east, west }: GeoBounds): GeoBounds => {
  const lat = { north: clamp(north, -90, 90), south: clamp(south, -90, 90) };
  if (east - west >= 360) return { ...lat, west: -180, east: 180 };
  if (west >= -180 && east <= 180) return { ...lat, west, east };
  return { ...lat, west: wrapLon(west), east: wrapLon(east) };
};

/** The bounds as spans of longitude: two when they cross the antimeridian */
const lonSpans = ({ east, west }: GeoBounds): [number, number][] =>
  west <= east
    ? [[west, east]]
    : [
        [west, 180],
        [-180, east],
      ];

/** Whether a point is inside bounds (their edges count) */
export const isInBounds = ({ lat, lon }: GeoCoordinates, bounds: GeoBounds): boolean =>
  lat >= bounds.south &&
  lat <= bounds.north &&
  lonSpans(bounds).some(([west, east]) => lon >= west && lon <= east);

/** Whether `inner` lies wholly in `outer`, e.g. a view in an area already loaded */
export const boundsContain = (outer: GeoBounds, inner: GeoBounds): boolean =>
  inner.south >= outer.south &&
  inner.north <= outer.north &&
  lonSpans(inner).every(([west, east]) =>
    lonSpans(outer).some(([from, to]) => west >= from && east <= to)
  );

/** The bounds of a circle of `radiusKm` around a point */
export const boundsAround = ({ lat, lon }: GeoCoordinates, radiusKm: number): GeoBounds => {
  const latDelta = radiusKm / DEGREE_KM;
  const lonDelta = latDelta / Math.max(0.01, Math.cos((lat * Math.PI) / 180));
  return normalizeBounds({
    north: lat + latDelta,
    south: lat - latDelta,
    east: lon + lonDelta,
    west: lon - lonDelta,
  });
};

/** The bounds' width in degrees, also across the antimeridian */
const lonWidth = ({ east, west }: GeoBounds): number =>
  west <= east ? east - west : east - west + 360;

/**
 * Bounds grown by `ratio` on each side and rounded outward to `step` degrees, so views near each
 * other share one request
 */
export const padBounds = (bounds: GeoBounds, ratio = 0.25, step = 0.01): GeoBounds => {
  const lat = (bounds.north - bounds.south) * ratio;
  const lon = lonWidth(bounds) * ratio;
  if (lonWidth(bounds) + 2 * lon >= 360) {
    return normalizeBounds({
      north: bounds.north + lat,
      south: bounds.south - lat,
      west: -180,
      east: 180,
    });
  }
  const up = (value: number) => Number((Math.ceil(value / step) * step).toFixed(6));
  const down = (value: number) => Number((Math.floor(value / step) * step).toFixed(6));
  return normalizeBounds({
    north: up(bounds.north + lat),
    south: down(bounds.south - lat),
    east: up(bounds.east + lon),
    west: down(bounds.west - lon),
  });
};

/** A cell's size in degrees: each character has 5 bits, longitude first */
const cellSize = (precision: number): { lat: number; lon: number } => {
  const bits = precision * 5;
  return { lat: 180 / 2 ** Math.floor(bits / 2), lon: 360 / 2 ** Math.ceil(bits / 2) };
};

/** The centres of the cells from the one holding `from` to the one holding `to` */
const centres = (from: number, to: number, size: number, origin: number): number[] => {
  const last = Math.round((-2 * origin) / size) - 1;
  const first = clamp(Math.floor((from - origin) / size), 0, last);
  const end = clamp(Math.floor((to - origin) / size), first, last);
  return Array.from({ length: end - first + 1 }, (_, i) => origin + (first + i + 0.5) * size);
};

export interface AreaCellOptions {
  /** Default 120 */
  maxCells?: number;
  /** The finest cells to use; default 6 (~1 km), what posts here carry at least */
  maxPrecision?: number;
  /**
   * The only lengths the events carry, e.g. `[4, 6]` of another app's; an area too large for the
   * shortest gives no cells
   */
  lengths?: readonly number[];
}

/**
 * The geohash cells covering the bounds, all of one length: the finest that needs at most
 * `maxCells`. Cells reach over the edges, so check results with `isInBounds`
 */
export const geohashesForBounds = (
  bounds: GeoBounds,
  { maxCells = MAX_CELLS, maxPrecision = 6, lengths }: AreaCellOptions = {}
): string[] => {
  const area = normalizeBounds(bounds);
  for (let precision = maxPrecision; precision >= 1; precision--) {
    if (lengths && !lengths.includes(precision)) continue;
    const size = cellSize(precision);
    const count =
      (Math.floor((area.north - area.south) / size.lat) + 1) *
      (Math.floor(lonWidth(area) / size.lon) + 1);
    if (count > maxCells) continue;
    const lats = centres(area.south, area.north, size.lat, -90);
    const lons = lonSpans(area).flatMap(([west, east]) => centres(west, east, size.lon, -180));
    const cells = new Set(
      lats.flatMap((lat) => lons.map((lon) => encodeGeohash(lat, lon, precision)))
    );
    if (cells.size <= maxCells || precision === 1) return [...cells];
  }
  return [];
};

/**
 * A relay filter for what is in the bounds: `filter` with the covering cells as `#g`. It finds
 * events that carry the cells' geohash length: ours carry every prefix (`geohashPrefixTags`),
 * other clients' often one length only
 */
export const areaFilter = <T extends object>(
  bounds: GeoBounds,
  filter: T,
  options?: AreaCellOptions
): T & { '#g': string[] } => ({ ...filter, '#g': geohashesForBounds(bounds, options) });
