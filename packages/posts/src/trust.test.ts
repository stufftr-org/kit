import { describe, expect, it, vi } from 'vitest';
import { type TrustGraph, trustOf } from './trust';

const graph: TrustGraph = {
  getRoot: () => 'reader',
  isFollowing: (root, author) => root === 'reader' && ['alice', 'bob'].includes(author),
  getFollowDistance: (author) => (author === 'neighbor' ? 2 : 1000),
  mutedByFriendsCount: () => 3,
  getUserActivelyReportedBy: () => ['alice', 'alice', 'unrelated', 'bob'],
};

describe('trustOf', () => {
  const show = { level: 'show', reasons: [] };

  it('does not judge a missing graph or an explicitly opened post', () => {
    expect(trustOf('unknown', {})).toEqual(show);
    expect(trustOf('unknown', { graph, mode: 'off' })).toEqual(show);
  });

  it('keeps the root, post author and direct follows visible', () => {
    for (const author of ['reader', 'writer', 'alice']) {
      expect(
        trustOf(author, { graph, postAuthor: 'writer', mode: 'hide', muteThreshold: 1 })
      ).toEqual(show);
    }
  });

  it('collapses beyond two hops by default and can use a tighter network', () => {
    expect(trustOf('neighbor', { graph })).toEqual(show);
    expect(trustOf('unknown', { graph })).toEqual({
      level: 'collapse',
      reasons: [{ kind: 'outside-network', maxDistance: 2 }],
    });
    expect(trustOf('neighbor', { graph, maxDistance: 1 }).level).toBe('collapse');
  });

  it('counts each followed reporter once and explains independent thresholds', () => {
    const context = { graph, maxDistance: false, mode: 'hide' } as const;
    expect(trustOf('unknown', { ...context, muteThreshold: 4, reportThreshold: 3 })).toEqual(show);
    expect(trustOf('unknown', { ...context, muteThreshold: 3, reportThreshold: 2 })).toEqual({
      level: 'hide',
      reasons: [
        { kind: 'muted-by-follows', count: 3 },
        { kind: 'reported-by-follows', count: 2 },
      ],
    });
  });

  it('skips disabled lookups', () => {
    const lookup = vi.fn();
    const local = {
      ...graph,
      getFollowDistance: lookup,
      mutedByFriendsCount: lookup,
      getUserActivelyReportedBy: lookup,
    };
    expect(trustOf('unknown', { graph: local, maxDistance: false })).toEqual(show);
    expect(lookup).not.toHaveBeenCalled();
  });
});
