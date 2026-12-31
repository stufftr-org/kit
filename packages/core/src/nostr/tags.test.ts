import { describe, expect, it } from 'vitest';
import { dedupeTags, dTagOf, isCoveredBy, tagFiltersOf, tagValue } from './tags';

const addr = '30818:abc:pivovar-z';

describe('isCoveredBy', () => {
  it('a bare tag is covered by the same tag with a relay slot and a marker', () => {
    expect(isCoveredBy(['a', addr], ['a', addr, '', 'stufftr:venue'])).toBe(true);
    expect(isCoveredBy(['a', addr, ''], ['a', addr, 'wss://r', 'stufftr:venue'])).toBe(true);
  });

  it('not by another value, another name, a different relay or a shorter tag', () => {
    expect(isCoveredBy(['a', addr], ['a', '30818:abc:other', '', 'x'])).toBe(false);
    expect(isCoveredBy(['e', addr], ['a', addr, '', 'x'])).toBe(false);
    expect(isCoveredBy(['a', addr, 'wss://r'], ['a', addr, 'wss://s', 'x'])).toBe(false);
    expect(isCoveredBy(['a', addr, '', 'x'], ['a', addr])).toBe(false);
    // The third value names what else is rated: not the overall rating
    expect(isCoveredBy(['rating', '0.8'], ['rating', '0.8', 'coffee'])).toBe(false);
  });
});

describe('dedupeTags', () => {
  it('drops exact duplicates and covered tags, keeping the order', () => {
    const tags = [
      ['t', 'beer'],
      ['a', addr],
      ['a', addr, '', 'stufftr:tasting_at'],
      ['t', 'beer'],
    ];
    expect(dedupeTags(tags)).toEqual([
      ['t', 'beer'],
      ['a', addr, '', 'stufftr:tasting_at'],
    ]);
  });

  it('keeps one entity in two roles', () => {
    const tags = [
      ['a', addr, '', 'stufftr:tasting_at'],
      ['a', addr, '', 'stufftr:bought_at'],
    ];
    expect(dedupeTags(tags)).toEqual(tags);
  });
});

describe('tagFiltersOf', () => {
  it('names tags as a relay filter does and leaves out empty ones', () => {
    expect(tagFiltersOf({ t: 'punk', '#g': ['u2fk', ''], a: [], n: 3 })).toEqual({
      '#t': ['punk'],
      '#g': ['u2fk'],
    });
    expect(tagFiltersOf('x')).toEqual({});
  });
});

describe('tagValue and dTagOf', () => {
  it("give the first tag's value, or none", () => {
    const tags = [
      ['t', 'punk'],
      ['d', 'gigs'],
      ['d', 'other'],
    ];
    expect(tagValue(tags, 't')).toBe('punk');
    expect(tagValue(tags, 'p')).toBeUndefined();
    expect(dTagOf({ tags })).toBe('gigs');
    expect(dTagOf({ tags: [['d']] })).toBeUndefined();
  });
});
