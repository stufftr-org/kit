import { describe, expect, it } from 'vitest';
import { entityListMatches, linkedPageTags } from './entityList';

const author = 'a'.repeat(64);
const brewery = `30818:${author}:pivovar-x`;
const page = (dTag: string, content: string) => ({
  kind: 30818,
  content,
  tags: [['d', dTag]],
});

describe('a list of wiki entities (StrEntities, #698)', () => {
  it('takes pages of one type whose role row links the viewed page', () => {
    const matches = entityListMatches({
      dTagSuffix: '-beer',
      role: 'breweries',
      links: [brewery, 'osm:node/1'],
    });
    const linked = '| breweries | [Pivovar X][pivovar-x] |';
    const other = '| breweries | [Pivovar Y][pivovar-y] |';
    expect(matches(page('ipa-beer', linked))).toBe(true);
    expect(matches(page('ipa-beer', other))).toBe(false);
    expect(matches(page('ipa-cider', linked))).toBe(false);
    expect(matches({ ...page('ipa-beer', linked), kind: 1 })).toBe(false);
    expect(linkedPageTags([brewery, 'osm:node/1'])).toEqual(['pivovar-x']);
  });
});
