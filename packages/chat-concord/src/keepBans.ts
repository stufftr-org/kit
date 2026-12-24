/**
 * Bans outlive the moderator who made them (#539 Q18). On Roles v2 the library sees to that: who takes
 * the role seals what was decided with it (CORD-04 §9). On the older roles a ban counts only while its
 * signer ranks high enough, so the whole list is signed again first, in one change: nobody is unbanned
 * for a moment, and if it fails, the role isn't taken.
 */

import { type CommunityState, PERM, VSK } from '@applesauce/concord';
import type { ConcordCommunity } from '@applesauce/concord/client';
import { banlistLocator } from '@applesauce/concord/helpers';
import { hexToBytes } from 'nostr-tools/utils';

const headOf = ({ controlVerification, material }: CommunityState) => {
  const eid = banlistLocator(hexToBytes(material.community_id));
  return { eid, head: controlVerification?.heads.get(eid) };
};

/** The bans that hang on somebody's role, maybe on that of who gave it to them: all by one signature */
const borrowed = (community: ConcordCommunity): string[] => {
  const state = community.state$.value;
  const { head } = headOf(state);
  const signer = head?.edition.author;
  const isSafe = !signer || signer === community.pubkey || signer === state.material.owner;
  return state.everyone || isSafe ? [] : [...state.banlist];
};

/** Those the user can't sign: they end if `who` loses their role */
export const endingBans = (community: ConcordCommunity, who: string): string[] => {
  const { admin, state$ } = community;
  if (!state$.value.grants.get(who)?.length) return [];
  return borrowed(community).filter((banned) => {
    const { isOwner, rank, position } = admin.standingOf(banned);
    return isOwner || !admin.canDo(PERM.BAN, rank ?? position);
  });
};

export async function keepBans(community: ConcordCommunity, who: string): Promise<void> {
  const lost = new Set(endingBans(community, who));
  const kept = borrowed(community).filter((banned) => !lost.has(banned));
  if (kept.length === 0 || !community.state$.value.grants.get(who)?.length) return;
  const { eid, head } = headOf(community.state$.value);
  try {
    await community.admin.publishEdition(VSK.BANLIST, eid, JSON.stringify(kept), 'banlist', {
      expectedHead: head?.hash ?? null,
    });
  } catch (cause) {
    throw new Error(
      `${kept.length} bans would have ended with this role and couldn't be signed again, so they keep the role for now. Try again`,
      { cause }
    );
  }
}
