/**
 * Who took a message away. The client leaves such messages out without saying so, but the device
 * may have them from before.
 *
 * `canModerate` is ported from @applesauce/concord (`moderationAuthority`, MIT, Copyright (c)
 * 2024-2026 hzrd149), which doesn't export it.
 */

import type { CommunityState } from '@applesauce/concord';
import { PERM } from '@applesauce/concord';
import {
  canActOn,
  communityChannelPermissions,
  resolveStanding,
  vacVerifier,
} from '@applesauce/concord/helpers';
import type { ChatMessage, Rumor } from '@stufftr/chat';
import { DELETION_KIND } from '@stufftr/core/nostr/event';

type Citation = [string, string, string];

/** A deletion, maybe by a moderator: then it names the grant that allows it (`vac`), if not the owner's */
export interface Removal {
  by: string;
  ids: readonly string[];
  grant?: Citation;
}

export const removalOf = ({ kind, pubkey, tags }: Rumor): Removal | undefined => {
  if (kind !== DELETION_KIND) return undefined;
  const ids = tags.flatMap(([name, target]) => (name === 'e' && target ? [target] : []));
  const [, id, version, hash] = tags.find(([name]) => name === 'vac') ?? [];
  return { by: pubkey, ids, ...(id && version && hash ? { grant: [id, version, hash] } : {}) };
};

/** Whether `moderator` may delete what `author` wrote in the channel */
function canModerate(state: CommunityState, channel: string) {
  const { owner } = state.material;
  const roles = new Map(state.roles.map((role) => [role.role_id, role]));
  const standing = (member: string) => resolveStanding(member, owner, roles, state.grants);
  const verify = vacVerifier(state, state.everyone ? 0n : PERM.MANAGE_MESSAGES);
  return (moderator: string, author: string, grant?: Citation): boolean => {
    const target = standing(author);
    const actor = standing(moderator);
    const here = state.everyone
      ? communityChannelPermissions(state, channel, moderator)
      : actor.permissions;
    return (
      here !== undefined &&
      canActOn({ ...actor, permissions: here }, target, PERM.MANAGE_MESSAGES) &&
      (moderator === owner || verify(moderator, grant, author))
    );
  };
}

/** Which of a channel's messages its moderators removed, by what the community says now */
export const removedIn = (
  state: CommunityState,
  channel: string,
  removals: readonly Removal[]
): ((message: ChatMessage) => boolean) => {
  const may = canModerate(state, channel);
  return ({ id, pubkey }) =>
    removals.some((r) => r.by !== pubkey && r.ids.includes(id) && may(r.by, pubkey, r.grant));
};
