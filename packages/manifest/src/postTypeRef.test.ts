import { describe, expect, it } from 'vitest';
import { listTagFilters } from './listFilters';
import { PART_LABEL_NAMESPACE, postTypeRefTags, splitPostTypeRef, withPartOf } from './postTypeRef';

const DASHBOARD = `30078:${'a'.repeat(64)}:stufftr:prague-gigs`;

describe('post type references (#701, Q36)', () => {
  it('splits a part off its dashboard address', () => {
    expect(splitPostTypeRef(`${DASHBOARD}#addGig`)).toEqual({ address: DASHBOARD, part: 'addGig' });
    expect(splitPostTypeRef(DASHBOARD)).toEqual({ address: DASHBOARD });
    expect(splitPostTypeRef(`${DASHBOARD}#`)).toEqual({ address: DASHBOARD });
  });

  it('names a part with the plain a tag and a NIP-32 label', () => {
    expect(postTypeRefTags(`${DASHBOARD}#addGig`)).toEqual([
      ['a', DASHBOARD],
      ['L', PART_LABEL_NAMESPACE],
      ['l', 'addGig', PART_LABEL_NAMESPACE],
    ]);
    expect(postTypeRefTags(DASHBOARD)).toEqual([['a', DASHBOARD]]);
  });

  it('reads the part back from the labels', () => {
    const tags = postTypeRefTags(`${DASHBOARD}#addGig`);
    expect(withPartOf(DASHBOARD, tags)).toBe(`${DASHBOARD}#addGig`);
    expect(withPartOf(DASHBOARD, [['a', DASHBOARD]])).toBe(DASHBOARD);
  });

  it('finds the posts of a part by its manifest label, `<dashboard id>#<element id>`', () => {
    expect(listTagFilters({ postType: `${DASHBOARD}#addGig` })['#l']).toEqual([
      'prague-gigs#addGig',
    ]);
  });
});
