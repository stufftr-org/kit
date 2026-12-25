import { describe, expect, it } from 'vitest';
import {
  activeFilters,
  addFilter,
  isChanged,
  lockedFilters,
  removeFilter,
  withOverride,
} from './listScope';

const community = {
  authors: '30000:pk:prague-members',
  tagFilters: { '#t': ['punk'], '#g': ['u2fk'], '#a': ['30818:pk:garage'] },
};

describe('the reader’s changes to a list’s scope (#700)', () => {
  it('lists the scope filters, never the structural ones', () => {
    expect(activeFilters(community)).toEqual([
      { name: 'authors', values: ['30000:pk:prague-members'] },
      { name: 'area', values: ['u2fk'] },
      { name: 'topic', values: ['punk'] },
    ]);
  });

  it('widens: a removed filter is gone, the link stays', () => {
    const override = removeFilter(community, undefined, 'authors');
    expect(withOverride(community, override)).toEqual({
      tagFilters: { '#t': ['punk'], '#g': ['u2fk'], '#a': ['30818:pk:garage'] },
    });
    expect(isChanged(override)).toBe(true);
  });

  it('changes: another town instead of the community’s', () => {
    const removed = removeFilter(community, undefined, 'area', 'u2fk');
    const berlin = addFilter(community, removed, 'area', 'u33d');
    expect(withOverride(community, berlin).tagFilters?.['#g']).toEqual(['u33d']);
    // One value of several
    const two = addFilter(community, undefined, 'topic', 'ska');
    expect(withOverride(community, two).tagFilters?.['#t']).toEqual(['punk', 'ska']);
    expect(
      withOverride(community, removeFilter(community, two, 'topic', 'punk')).tagFilters?.['#t']
    ).toEqual(['ska']);
  });

  it('resets: no override is the manifest’s scope', () => {
    expect(withOverride(community, undefined)).toBe(community);
    expect(isChanged(undefined)).toBe(false);
    expect(isChanged({ removed: [], set: {} })).toBe(false);
  });

  it('locks: the host app’s lock wins over the manifest’s', () => {
    expect([...lockedFilters(true)]).toEqual(['authors', 'area', 'topic', 'calendar']);
    expect([...lockedFilters(['authors', 'nope'])]).toEqual(['authors']);
    expect([...lockedFilters(true, ['topic'])]).toEqual(['topic']);
    expect([...lockedFilters(undefined, false)]).toEqual([]);
    expect(lockedFilters(undefined).size).toBe(0);
  });
});
