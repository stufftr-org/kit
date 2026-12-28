import { describe, expect, it } from 'vitest';
import {
  linkTag,
  listLinkFilters,
  listManifests,
  listTagFilters,
  matchesList,
  postTypeId,
} from './listFilters';

const author = 'a'.repeat(64);
const gig = `30078:${author}:stufftr:gig`;
const venue = `30818:${author}:the-garage`;

describe('a list’s filters (#696)', () => {
  it('reads a post type’s id from its address', () => {
    expect(postTypeId(gig)).toBe('gig');
    expect(postTypeId('gig')).toBeUndefined();
    // Not an address: kept, so it finds nothing rather than everything
    expect(listManifests({ postType: 'not an address' })).toEqual(['not an address']);
  });

  it('filters by label and tags, and by any of its links (#698)', () => {
    const id = 'e'.repeat(64);
    const source = {
      postType: gig,
      manifests: ['review'],
      links: [venue, id, 'osm:node/42'],
      tags: { t: 'punk' },
    };
    expect(listTagFilters(source)).toEqual({ '#t': ['punk'], '#l': ['gig', 'review'] });
    expect(listLinkFilters(source)).toEqual([
      { '#a': [venue] },
      { '#e': [id] },
      { '#i': ['osm:node/42'] },
    ]);
    expect([venue, id, 'isbn:9780141036144'].map(linkTag)).toEqual(['a', 'e', 'i']);
    const many = Array.from({ length: 60 }, (_, i) => `osm:node/${i}`);
    expect(listLinkFilters({ links: many }).map((f) => f['#i']?.length)).toEqual([50, 10]);
    expect(listLinkFilters({})).toEqual([]);
    // A web link is an `i` or an `r` tag
    const web = 'https://band.example';
    expect(listLinkFilters({ links: web })).toEqual([{ '#i': [web] }, { '#r': [web] }]);
    expect(matchesList({ tags: [['r', web]] }, { links: web })).toBe(true);
    expect(listTagFilters({})).toEqual({});
    // Values from state that aren't what the prop takes are left out
    expect(listTagFilters({ manifests: 3, links: { a: 1 }, tags: { t: null } })).toEqual({});
  });

  it('matches events on the client too', () => {
    const post = {
      tags: [
        ['l', 'gig', 'stufftr'],
        ['a', venue],
        ['t', 'punk'],
      ],
    };
    expect(matchesList(post, { postType: gig, links: venue, tags: { t: 'punk' } })).toBe(true);
    expect(matchesList(post, { postType: gig, tags: { t: 'metal' } })).toBe(false);
    expect(matchesList(post, { manifests: ['review'] })).toBe(false);
    expect(matchesList(post, { links: [`30818:${author}:other`] })).toBe(false);
    // Any of the links: the page's address or one of its `i` values
    const linked = { tags: [['i', 'osm:node/42']] };
    expect(matchesList(linked, { links: [venue, 'osm:node/42'] })).toBe(true);
  });
});
