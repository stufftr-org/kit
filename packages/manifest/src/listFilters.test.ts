import { describe, expect, it } from 'vitest';
import { listManifests, listTagFilters, matchesList, postTypeId } from './listFilters';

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

  it('filters by label, links and tags', () => {
    expect(
      listTagFilters({
        postType: gig,
        manifests: ['review'],
        links: [venue, 'e1'],
        tags: { t: 'punk' },
      })
    ).toEqual({ '#t': ['punk'], '#l': ['gig', 'review'], '#a': [venue], '#e': ['e1'] });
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
  });
});
