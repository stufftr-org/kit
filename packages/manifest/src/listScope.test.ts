import { describe, expect, it } from 'vitest';
import {
  addCondition,
  canNarrow,
  isChanged,
  type ListScope,
  lockedFilters,
  removeCondition,
  removePlace,
  scopeDetails,
  scopeLines,
  withOverride,
} from './listScope';

const members = { $list: '30000:pk:prague-members' };
const venues = { $list: '30003:pk:prague-venues' };
const community: ListScope = {
  filters: [{ authors: members, '#t': ['punk'], kinds: [1] }],
  place: { near: 'u2fkb', names: ['Prague'] },
};
const two: ListScope = { filters: [{ authors: members }, { links: venues, kinds: [1] }] };

describe('the reader’s changes to a list’s scope (#700, #1028)', () => {
  it('lists each filter’s conditions, never what the page keeps to itself', () => {
    expect(scopeLines(community)).toEqual([
      {
        index: 0,
        conditions: [
          { name: 'authors', key: 'authors', values: [members] },
          { name: 'topic', key: '#t', values: ['punk'] },
        ],
      },
    ]);
    expect(scopeLines({ filters: [{ kinds: [1] }] })).toEqual([]);
  });

  it('shows a filter by post type, and as details what the lines don’t say', () => {
    const scope: ListScope = { filters: [{ manifests: ['gig'] }, { '#t': 'punk', kinds: [1] }] };
    expect(scopeLines(scope).map((line) => line.conditions.map(({ key }) => key))).toEqual([
      ['manifests'],
      ['#t'],
    ]);
    const within = { postType: '30078:pk:stufftr:gig', kinds: [1], links: ['30818:x:garage'] };
    expect(scopeDetails(scope, within).map(({ key }) => key)).toEqual(['postType', 'kinds']);
    // Else an "or" would be missing
    const byKind = scopeLines({ filters: [{ '#t': 'punk' }, { kinds: [1] }] });
    expect(byKind[1]?.conditions[0]?.name).toBe('kind');
  });

  it('adds whose answers, and a post type by address or id', () => {
    const rsvp = { authors: '3:pk:', status: ['tentative'] };
    expect(addCondition({}, 'rsvp', rsvp).filters).toEqual([{ rsvp: [rsvp] }]);
    const both = addCondition(community, 'rsvp', rsvp, 'and').filters?.[0];
    expect(both).toEqual({ ...community.filters?.[0], rsvp: [rsvp] });
    const type = `30078:${'a'.repeat(64)}:stufftr:gig`;
    expect(addCondition({}, 'postType', type).filters).toEqual([{ postType: [type] }]);
    expect(addCondition({}, 'postType', 'gig').filters).toEqual([{ manifests: ['gig'] }]);
    expect(canNarrow({ filters: [{ manifests: ['gig'] }] }, 'postType')).toBe(false);
  });

  it('widens: the only filter without a condition, or without any', () => {
    const wider = removeCondition(community, 0, 'authors', members);
    expect(wider.filters).toEqual([{ '#t': ['punk'], kinds: [1] }]);
    expect(isChanged(wider)).toBe(true);
    expect(removeCondition(wider, 0, '#t', 'punk').filters).toEqual([{ kinds: [1] }]);
    expect(removePlace(community)).toEqual({ filters: community.filters });
  });

  it('drops one of several filters with its last condition; without the last all is shown', () => {
    const one = removeCondition(two, 1, 'links', venues);
    expect(one.filters).toEqual([{ authors: members }]);
    expect(removeCondition(one, 0, 'authors', members).filters).toEqual([{}]);
  });

  it('adds: either topic in the only filter, else a filter of its own', () => {
    const topics = addCondition(community, 'topic', 'ska');
    expect(topics.filters?.[0]?.['#t']).toEqual(['punk', 'ska']);
    expect(removeCondition(topics, 0, '#t', 'punk').filters?.[0]?.['#t']).toEqual(['ska']);
    expect(addCondition(two, 'topic', 'ska').filters?.[2]).toEqual({ '#t': ['ska'] });
    expect(addCondition({}, 'topic', 'ska').filters).toEqual([{ '#t': ['ska'] }]);
    expect(addCondition(two, 'calendar', '31924:pk:club').filters?.[2]).toEqual({
      addresses: [{ $list: '31924:pk:club' }],
    });
  });

  it('narrows every filter, where none has such a condition: no post is asked for by two', () => {
    expect(canNarrow(community, 'topic')).toBe(false);
    expect(canNarrow(two, 'topic')).toBe(true);
    expect(canNarrow({}, 'topic')).toBe(false);
    expect(addCondition(two, 'topic', 'ska', 'and').filters?.map((f) => f['#t'])).toEqual([
      ['ska'],
      ['ska'],
    ]);
  });

  it('changes the place: found by name, or typed', () => {
    const berlin = { near: 'u33db', names: ['Berlin'] };
    expect(addCondition(community, 'area', berlin).place).toEqual(berlin);
    expect(addCondition(community, 'area', 'Berlin').place).toEqual({ names: ['Berlin'] });
    expect(addCondition(community, 'area', 'u33d').place).toEqual({ near: 'u33d' });
  });

  it('resets: no override is the manifest’s scope', () => {
    expect(withOverride(community, undefined)).toBe(community);
    expect(isChanged(undefined)).toBe(false);
  });

  it('locks: the host app’s lock wins over the manifest’s', () => {
    expect([...lockedFilters(true)]).toContain('links');
    expect([...lockedFilters(['authors', 'nope'])]).toEqual(['authors']);
    expect([...lockedFilters(true, ['topic'])]).toEqual(['topic']);
    expect([...lockedFilters(undefined, false)]).toEqual([]);
    expect(lockedFilters(undefined).size).toBe(0);
  });
});
