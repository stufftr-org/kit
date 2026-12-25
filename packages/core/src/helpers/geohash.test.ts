import { describe, expect, it } from 'vitest';
import { GEOHASH_PATTERN, geohashOfTags, isValidGeohash, metresBetween } from './geohash';

describe('geohash (#766)', () => {
  it('knows a geohash by its letters', () => {
    expect(isValidGeohash('u2fkbe')).toBe(true);
    expect(['', 'praha', 'U2', 'u2 ', 'u2\n', 1].some(isValidGeohash)).toBe(false);
    expect(new RegExp(GEOHASH_PATTERN).test('u2fk')).toBe(true);
  });

  it('reads the longest geohash of the tags, not text that is none', () => {
    const tags = [['g', 'u2'], ['g', 'Prague, Czechia'], ['g', 'U2FK '], ['t', 'u2fkbe'], ['g']];
    expect(geohashOfTags(tags)).toBe('u2fk');
    expect(geohashOfTags([['g', 'Prague']])).toBeUndefined();
  });

  it('measures the distance', () => {
    // Prague to Brno
    expect(metresBetween(50.0755, 14.4378, 49.1951, 16.6068) / 1000).toBeCloseTo(184, -1);
    expect(metresBetween(1, 2, 1, 2)).toBe(0);
  });
});
