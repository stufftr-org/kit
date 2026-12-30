import { describe, expect, it } from 'vitest';
import { encodeGeohash } from './geohash';
import { isAtPlace, placeCells, placeTopics } from './placeArea';

const event = (...tags: string[][]) => ({ tags });
const at = (lat: number, lon: number) => event(['g', encodeGeohash(lat, lon, 6)]);
// Prague, near the edge of its cell
const near = encodeGeohash(50.0875, 14.4213, 6);

describe('around a place', () => {
  it('covers every cell around it, not only the one it is in (#675, #118)', () => {
    const cells = placeCells({ near });
    expect(cells).toContain(near.slice(0, 4));
    expect(cells.length).toBeGreaterThan(1);
    expect(cells.every((cell) => cell.length === 4)).toBe(true);
    expect(placeCells({ names: 'Prague' })).toEqual([]);
  });

  it('takes events by distance', () => {
    // Říčany is 20 km away, Mělník 33 km
    expect(isAtPlace(at(49.9917, 14.6543), { near })).toBe(true);
    expect(isAtPlace(at(50.3505, 14.4741), { near })).toBe(false);
    expect(isAtPlace(at(50.3505, 14.4741), { near, radius: 40 })).toBe(true);
    // Only its city is known; no place; no area asked for
    expect(isAtPlace(event(['g', near.slice(0, 4)]), { near })).toBe(true);
    expect(isAtPlace(event(['g', 'w4rq']), { near })).toBe(false);
    expect(isAtPlace(event(), { near })).toBe(false);
    expect(isAtPlace(event(), undefined)).toBe(true);
  });

  it('takes events that only name it, in any of its names (#675, #1028)', () => {
    const berlin = { near: encodeGeohash(52.517, 13.389, 6), names: 'Berlin' };
    const bridged = event(['location', 'OGH - ask a punk'], ['t', 'berlin']);
    expect(isAtPlace(bridged, berlin)).toBe(true);
    expect(isAtPlace(bridged, { near: berlin.near })).toBe(false);
    expect(isAtPlace(event(['location', 'Køpi, 10179 Berlin']), berlin)).toBe(true);
    expect(isAtPlace(event(['location', 'Berliner Str. 1, Hamburg']), berlin)).toBe(false);
    // Coordinates say more than a name
    expect(isAtPlace(event(['location', 'Berlin Bar'], ['g', 'u2fkbn']), berlin)).toBe(false);
    const club = event(['location', 'Cross Club, Praha 7']);
    expect(isAtPlace(club, { near, names: ['Prague'] })).toBe(false);
    expect(isAtPlace(club, { near, names: ['Prague', 'Praha'] })).toBe(true);
    // A country has no point
    expect(isAtPlace(club, { names: ['Praha'] })).toBe(true);
  });

  it('finds a venue by name only with its place, as many share one', () => {
    const club = event(['location', 'Cross Club, Praha']);
    const venues = 'Cross Club';
    expect(isAtPlace(club, { names: 'Praha', venues })).toBe(true);
    expect(isAtPlace(club, { names: 'Berlin', venues })).toBe(false);
    expect(isAtPlace(event(['location', 'Klub 007, Praha']), { names: 'Praha', venues })).toBe(
      false
    );
    expect(isAtPlace(club, { venues })).toBe(false);
  });

  it('writes its names as topics', () => {
    expect(placeTopics({ names: ['São Paulo'] })).toEqual(
      expect.arrayContaining(['são paulo', 'sao-paulo', 'saopaulo'])
    );
  });
});
