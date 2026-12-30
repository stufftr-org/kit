/**
 * When a moderator removed the user, their community goes from the device, with its messages (Jan on
 * #733; CORD-04 asks for it too). That can't be undone, so it takes a removal that is newer than the
 * membership and that still stands at a second look: who joined again sees the old one for a moment.
 */

import { type CommunityState, PERM } from '@applesauce/concord';
import type { ConcordCommunity } from '@applesauce/concord/client';
import { KICK_KIND } from '@applesauce/concord/helpers';
import { currentOf } from './streams';

/** Between the two looks */
const AGAIN_MS = 3_000;

/** Whether the community counts the user as removed: banned, or (on Roles v2) no longer a member */
export const isRemovedFrom = (
  community: ConcordCommunity,
  channel: string,
  { banlist, everyone, members, material }: CommunityState = community.state$.value
): boolean => {
  const { pubkey } = community;
  if (banlist.has(pubkey)) return true;
  // Who was removed can't write anymore, until they join again. Certain only once the library says
  // so: before that, not everybody who joined is known
  if (!everyone || pubkey === material.owner || members.has(pubkey)) return false;
  const readiness = community.getChannel(channel)?.writeReadiness$('send');
  const now = readiness && currentOf(readiness);
  return !!now && !now.ready && now.reason === 'denied';
};

interface RemovedAt {
  /** ms */
  at: number;
  isBanned: boolean;
}

async function lastRemoval(community: ConcordCommunity): Promise<RemovedAt | undefined> {
  const { pubkey, admin } = community;
  const { banlist, bannedAt, material } = community.state$.value;
  if (banlist.has(pubkey)) {
    const seconds = bannedAt?.get(pubkey);
    // It is known to the second: a ban within the one the user joined in counts
    return seconds === undefined ? undefined : { at: seconds * 1000 + 999, isBanned: true };
  }
  const kicks = await community.readGuestbookTimeline([{ kinds: [KICK_KIND], '#p': [pubkey] }]);
  const times = kicks
    .filter((k) => k.pubkey === material.owner || admin.hasPerm(k.pubkey, PERM.KICK))
    .map((k) => k.created_at * 1000 + Number(k.tags.find(([name]) => name === 'ms')?.[1] ?? 0));
  return times.length > 0 ? { at: Math.max(...times), isBanned: false } : undefined;
}

export interface RemovalWatch {
  /** Looks now, and again after a moment when the user seems removed */
  look: () => void;
  stop: () => void;
}

export function watchRemoval(options: {
  community: ConcordCommunity;
  /** The relays confirmed what the community says, and the user isn't joining just now */
  isCertain: () => boolean;
  /** When the user joined, by their list (ms) */
  joinedAt: () => number;
  removed: (isBanned: boolean) => void;
}): RemovalWatch {
  const { community, isCertain, joinedAt, removed } = options;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let isStopped = false;
  const isOut = (): boolean =>
    !isStopped &&
    isCertain() &&
    community.state$.value.channels.some((c) => isRemovedFrom(community, c.channel_id));

  const again = async (): Promise<void> => {
    timer = undefined;
    if (!isOut()) return;
    const last = await lastRemoval(community);
    if (last && last.at > joinedAt() && isOut()) removed(last.isBanned);
  };
  return {
    look: () => {
      if (!timer && isOut()) timer = setTimeout(() => void again().catch(() => {}), AGAIN_MS);
    },
    stop: () => {
      isStopped = true;
      clearTimeout(timer);
    },
  };
}
