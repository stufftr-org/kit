import { describe, expect, it } from 'vitest';
import {
  areaFilter,
  boundsAround,
  boundsContain,
  geohashesForBounds,
  isInBounds,
  normalizeBounds,
  padBounds,
} from './geoArea';
import { encodeGeohash } from './geohash';

const prague = { north: 50.12, south: 50.03, east: 14.52, west: 14.35 };

/** Points all over the bounds, their edges included */
const grid = (b: typeof prague, steps = 25) =>
  Array.from({ length: (steps + 1) ** 2 }, (_, i) => ({
    lat: b.south + ((b.north - b.south) * (i % (steps + 1))) / steps,
    lon: b.west + ((b.east - b.west) * Math.floor(i / (steps + 1))) / steps,
  }));

describe('geohashesForBounds', () => {
  it.each([
    ['a city', prague],
    ['a street', { north: 50.0801, south: 50.0788, east: 14.4232, west: 14.4201 }],
    ['a country', { north: 51.06, south: 48.55, east: 18.86, west: 12.09 }],
    ['the world', { north: 90, south: -90, east: 180, west: -180 }],
  ])('covers every point of %s, the north and east edges too', (_name, bounds) => {
    const cells = geohashesForBounds(bounds);
    const precision = cells[0]?.length ?? 0;
    expect(cells.length).toBeLessThanOrEqual(120);
    expect(new Set(cells.map((c) => c.length)).size).toBe(1);
    const missing = grid(bounds).filter(
      (p) => !cells.includes(encodeGeohash(p.lat, p.lon, precision))
    );
    expect(missing).toEqual([]);
  });

  it('uses finer cells for a smaller area and keeps to maxCells', () => {
    expect(geohashesForBounds(prague)[0]?.length).toBe(5);
    expect(geohashesForBounds(prague, { maxCells: 4 }).length).toBeLessThanOrEqual(4);
    expect(geohashesForBounds(prague, { maxPrecision: 4 })[0]?.length).toBe(4);
    expect(geohashesForBounds(prague, { lengths: [4, 6] })[0]?.length).toBe(4);
    expect(geohashesForBounds(prague, { lengths: [6] })).toEqual([]);
  });

  it('covers both sides of the antimeridian', () => {
    const fiji = { north: -16, south: -19, east: -179, west: 177 };
    const cells = geohashesForBounds(fiji);
    const precision = cells[0]?.length ?? 0;
    expect(cells).toContain(encodeGeohash(-17.8, 178, precision));
    expect(cells).toContain(encodeGeohash(-17.8, -179.5, precision));
    expect(cells).not.toContain(encodeGeohash(-17.8, 0, precision));
  });
});

describe('bounds', () => {
  it('wraps longitudes of a map scrolled around the world', () => {
    expect(normalizeBounds({ north: 10, south: 0, west: 175, east: 190 })).toMatchObject({
      west: 175,
      east: -170,
    });
    expect(normalizeBounds({ north: 99, south: -99, west: -400, east: 400 })).toEqual({
      north: 90,
      south: -90,
      west: -180,
      east: 180,
    });
  });

  it('knows what is inside, across the antimeridian too', () => {
    const fiji = { north: -16, south: -19, east: -179, west: 177 };
    expect(isInBounds({ lat: -17, lon: 179 }, fiji)).toBe(true);
    expect(isInBounds({ lat: -17, lon: -179.5 }, fiji)).toBe(true);
    expect(isInBounds({ lat: -17, lon: 0 }, fiji)).toBe(false);
    expect(boundsContain(padBounds(prague), prague)).toBe(true);
    expect(boundsContain(prague, padBounds(prague))).toBe(false);
    expect(boundsContain(padBounds(fiji), fiji)).toBe(true);
  });

  it('gives a radius in km around a point', () => {
    const b = boundsAround({ lat: 60, lon: 10 }, 111.32);
    expect(b.north - b.south).toBeCloseTo(2);
    expect(b.east - b.west).toBeCloseTo(4, 0);
  });

  it('makes a relay filter', () => {
    const filter = areaFilter(prague, { kinds: [1], limit: 200 });
    expect(filter).toMatchObject({ kinds: [1], limit: 200 });
    expect(filter['#g']).toEqual(geohashesForBounds(prague));
  });
});
