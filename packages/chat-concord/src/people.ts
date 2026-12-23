/** What moderators do about people: roles, removing and banning them (CORD-04, CORD-06) */

import { ADMIN_PERMS, type CommunityState, PERM } from '@applesauce/concord';
import type { ConcordCommunity } from '@applesauce/concord/client';
import { compareRanks, parsePermissions, rankKeyBetween } from '@applesauce/concord/helpers';
import type { CommunityPerson, CommunityRole, PeopleManager, ReadyRole } from './managers';
import { attempt, NOT_ALLOWED } from './results';

type Rank = number | string;
type Role = CommunityState['roles'][number];

/**
 * Ordinary roles, found again by what they allow, so also after a new name, and when another app
 * made them. Banning takes the person's roles, so it needs the right to manage roles
 */
const READY: Record<ReadyRole, bigint> = {
  admin: ADMIN_PERMS,
  moderator: PERM.MANAGE_MESSAGES | PERM.KICK | PERM.BAN | PERM.MANAGE_ROLES,
};
const READY_ROLES = Object.keys(READY) as ReadyRole[];
/** Of a legacy role: room for others above and below */
const RANK_STEP = 100;
/** The rank of somebody without a role */
const NO_RANK = 0xffffffff;

const rankOf = ({ rank, position }: Pick<Role, 'rank' | 'position'>): Rank =>
  rank ?? position ?? NO_RANK;

/** The community's roles, the highest first; those of a single channel aside */
const rolesOf = ({ roles }: CommunityState): Role[] =>
  roles
    .filter((r) => !r.deleted && (!r.scope || r.scope.kind === 'server'))
    .sort((a, b) => compareRanks(rankOf(a), rankOf(b)));

const readyRole = (state: CommunityState, ready: ReadyRole): Role | undefined =>
  rolesOf(state).find((r) => parsePermissions(r.permissions) === READY[ready]);

/** Below all others; an admin above the moderators */
const newRank = (state: CommunityState, ready: ReadyRole): Rank => {
  const roles = rolesOf(state);
  const moderator = ready === 'admin' ? readyRole(state, 'moderator') : undefined;
  const at = moderator ? roles.indexOf(moderator) : roles.length;
  const [above, below] = [roles[at - 1], moderator];
  if (state.everyone) return rankKeyBetween(above?.rank, below?.rank);
  const from = above?.position ?? 0;
  if (below?.position === undefined) return from + RANK_STEP;
  const between = Math.floor((from + below.position) / 2);
  if (between <= from) throw new Error('No rank is free above the moderators');
  return between;
};

const canSign = ({ material }: ConcordCommunity): boolean =>
  !material.control_pk || !!material.control_root;

const personIn = (community: ConcordCommunity, pubkey: string): CommunityPerson => {
  const { admin } = community;
  const state = community.state$.value;
  const { isOwner, rank, position } = admin.standingOf(pubkey);
  const isOther = pubkey !== community.pubkey && !isOwner;
  const may = (perm: bigint): boolean =>
    isOther && canSign(community) && admin.canDo(perm, rank ?? position);
  const isBanned = state.banlist.has(pubkey);
  const mayManage = may(PERM.MANAGE_ROLES);
  const held = new Set(state.grants.get(pubkey));
  const canGive = (at: Rank): boolean => mayManage && admin.canDo(PERM.MANAGE_ROLES, at);
  const ready = READY_ROLES.map((id): CommunityRole => {
    const role = readyRole(state, id);
    // A role that doesn't exist yet is made below those of the user, or by the owner
    const canChange = role ? canGive(rankOf(role)) : mayManage && canMake(community, id);
    return { id, ready: id, has: !!role && held.has(role.role_id), canChange };
  });
  const own = READY_ROLES.map((id) => readyRole(state, id)?.role_id);
  const others = rolesOf(state)
    .filter((r) => held.has(r.role_id) && !own.includes(r.role_id))
    .map((r): CommunityRole => ({ id: r.role_id, name: r.name, has: true, canChange: false }));
  return {
    isBanned,
    mayRemove: !isBanned && state.members.has(pubkey) && mayManage && may(PERM.KICK),
    mayBan: isBanned ? may(PERM.BAN) : mayManage && may(PERM.BAN),
    // Someone who isn't in the community can't use a role
    roles: mayManage && !isBanned && state.members.has(pubkey) ? [...ready, ...others] : [],
  };
};

const canMake = ({ admin, state$, pubkey }: ConcordCommunity, ready: ReadyRole): boolean => {
  const { isOwner, permissions } = admin.standingOf(pubkey);
  if (isOwner) return true;
  if ((READY[ready] & ~permissions) !== 0n) return false;
  try {
    return admin.canDo(PERM.MANAGE_ROLES, newRank(state$.value, ready));
  } catch {
    return false;
  }
};

const NOBODY: CommunityPerson = { isBanned: false, mayRemove: false, mayBan: false, roles: [] };

export function managePeople(
  find: (id: string) => ConcordCommunity | undefined,
  current: (id: string) => Promise<ConcordCommunity>,
  /** The user's own invite links of the community */
  withdrawAll: (id: string) => Promise<void>
): PeopleManager {
  /** The community, if the user still may do this to the person */
  const allowed = async (
    id: string,
    pubkey: string,
    may: (person: CommunityPerson) => boolean | undefined
  ): Promise<ConcordCommunity> => {
    const community = await current(id);
    if (!may(personIn(community, pubkey))) throw new Error(NOT_ALLOWED);
    return community;
  };
  return {
    person: (id, pubkey) => {
      const community = find(id);
      return community ? personIn(community, pubkey) : NOBODY;
    },
    banned: (id) => [...(find(id)?.state$.value.banlist ?? [])],
    hasPublicLink: (id) => (find(id)?.state$.value.inviteLinks.size ?? 0) > 0,
    setRole: (id, pubkey, ready, has, name) =>
      attempt(async () => {
        const community = await allowed(
          id,
          pubkey,
          (p) => p.roles.find((r) => r.ready === ready)?.canChange
        );
        const { admin, state$ } = community;
        const role = readyRole(state$.value, ready)?.role_id;
        if (!role && !has) return;
        const given =
          role ?? (await admin.createRole(name, newRank(state$.value, ready), READY[ready]));
        // All of the person's roles go out together; one that was deleted would be refused
        const { grants, roles } = state$.value;
        const kept = (grants.get(pubkey) ?? []).filter(
          (r) => r !== given && roles.some((known) => known.role_id === r && !known.deleted)
        );
        await admin.grantRoles(pubkey, has ? [...kept, given] : kept);
      }),
    kick: (id, pubkey) =>
      attempt(async () => {
        const { admin } = await allowed(id, pubkey, (p) => p.mayRemove);
        await admin.kick(pubkey);
      }),
    ban: (id, pubkey, { newKeys }) =>
      attempt(async () => {
        // Also somebody banned: new keys that failed can be tried again
        const community = await allowed(id, pubkey, (p) => p.mayBan && (newKeys || !p.isBanned));
        const { admin } = community;
        await admin.banMembers([pubkey]);
        if (!newKeys) return;
        const { root_epoch: before } = community.material;
        try {
          // New keys retire the invite links; the library fails when that happens while it works
          await withdrawAll(id);
          await admin.discardPendingRefounding();
          await admin.banMembers([pubkey], { refound: true });
        } catch (error) {
          if (community.material.root_epoch > before) return; // what comes after the keys is optional
          throw new Error(
            'They are banned, but the community has no new keys yet, so they can still read. Try again',
            { cause: error }
          );
        }
      }),
    unban: (id, pubkey) =>
      attempt(async () => {
        const { admin } = await allowed(id, pubkey, (p) => p.isBanned && p.mayBan);
        await admin.unban(pubkey);
      }),
  };
}
