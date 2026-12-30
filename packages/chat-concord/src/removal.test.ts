import type { ConcordCommunity } from '@applesauce/concord/client';
import { KICK_KIND } from '@applesauce/concord/helpers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { watchRemoval } from './removal';

const [me, owner, stranger] = ['a', 'b', 'c'].map((c) => c.repeat(64)) as [string, string, string];

/** A community that counts the user as removed, since a kick by `by` at 100.5 s */
const watched = (options: { joinedAt?: number; by?: string; bannedAt?: number }) => {
  const { joinedAt = 0, by = owner, bannedAt } = options;
  const members = new Set<string>();
  const state = {
    banlist: new Set(bannedAt ? [me] : []),
    bannedAt: new Map(bannedAt ? [[me, bannedAt]] : []),
    everyone: {},
    members,
    material: { owner },
    channels: [{ channel_id: 'x' }],
  };
  const kick = {
    kind: KICK_KIND,
    pubkey: by,
    created_at: 100,
    tags: [
      ['p', me],
      ['ms', '500'],
    ],
  };
  const community = {
    pubkey: me,
    state$: { value: state },
    admin: { hasPerm: () => false },
    readGuestbookTimeline: async () => [kick],
    getChannel: () => ({
      writeReadiness$: () => ({
        subscribe: (next: (v: unknown) => void) => {
          next({ ready: false, reason: 'denied' });
          return { unsubscribe: () => {} };
        },
      }),
    }),
  } as unknown as ConcordCommunity;
  const removed = vi.fn();
  const is = { certain: true };
  const watch = watchRemoval({
    community,
    isCertain: () => is.certain,
    joinedAt: () => joinedAt,
    removed,
  });
  return { watch, removed, members, is };
};
const later = () => vi.advanceTimersByTimeAsync(10_000);

describe('a removal by a moderator', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('counts when it still stands after a moment', async () => {
    const { watch, removed } = watched({});
    watch.look();
    expect(removed).not.toHaveBeenCalled();
    await later();
    expect(removed.mock.calls).toEqual([[false]]);
  });

  it('doesn’t count anymore when the user is a member at the second look', async () => {
    const { watch, removed, members } = watched({});
    watch.look();
    members.add(me);
    await later();
    expect(removed).not.toHaveBeenCalled();
  });

  it('doesn’t count when the user joined after it', async () => {
    const after = watched({ joinedAt: 100_501 });
    after.watch.look();
    const before = watched({ joinedAt: 100_499 });
    before.watch.look();
    await later();
    expect(after.removed).not.toHaveBeenCalled();
    expect(before.removed).toHaveBeenCalled();
  });

  it('doesn’t count while the relays didn’t confirm it, nor from who may not remove people', async () => {
    const unsure = watched({});
    unsure.is.certain = false;
    unsure.watch.look();
    const other = watched({ by: stranger });
    other.watch.look();
    await later();
    expect(unsure.removed).not.toHaveBeenCalled();
    expect(other.removed).not.toHaveBeenCalled();
  });

  it('says that it is a ban, which counts by its own time', async () => {
    const banned = watched({ bannedAt: 200, joinedAt: 150_000 });
    banned.watch.look();
    const joinedLater = watched({ bannedAt: 200, joinedAt: 300_000 });
    joinedLater.watch.look();
    await later();
    expect(banned.removed.mock.calls).toEqual([[true]]);
    expect(joinedLater.removed).not.toHaveBeenCalled();
  });
});
