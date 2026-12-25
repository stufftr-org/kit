/** A community's roles, and the two ready-made ones, on Concord's older roles and on Roles v2 */

import { ADMIN_PERMS, type CommunityState, PERM } from '@applesauce/concord';
import type { ConcordCommunity } from '@applesauce/concord/client';
import { compareRanks, parsePermissions } from '@applesauce/concord/helpers';
import type { ReadyRole } from './managers';

export type Rank = number | string;
export type Role = CommunityState['roles'][number];

/**
 * Ordinary roles, found again by what they allow, so also after a new name, and when another app
 * made them. Banning takes the person's roles, so it needs the right to manage roles
 */
const READY: Record<ReadyRole, bigint> = {
  admin: ADMIN_PERMS,
  moderator: PERM.MANAGE_MESSAGES | PERM.KICK | PERM.BAN | PERM.MANAGE_ROLES,
};
export const READY_ROLES = Object.keys(READY) as ReadyRole[];

/** What everyone may do on Roles v2. Who gives others a right in a channel needs it by a role */
const DEFAULTS =
  PERM.VIEW_CHANNEL |
  PERM.SEND_MESSAGES |
  PERM.SEND_IN_THREADS |
  PERM.ATTACH_FILES |
  PERM.ADD_REACTIONS |
  PERM.READ_MESSAGE_HISTORY |
  PERM.CONNECT |
  PERM.SPEAK |
  PERM.VIDEO |
  PERM.CHANGE_NICKNAME;

/** The rank of somebody without a role */
export const NO_RANK = 0xffffffff;

export const rankOf = ({ rank, position }: Pick<Role, 'rank' | 'position'>): Rank =>
  rank ?? position ?? NO_RANK;

/** The community's roles, the highest first; those of a single channel aside */
export const rolesOf = ({ roles }: CommunityState): Role[] =>
  roles
    .filter((r) => !r.deleted && (!r.scope || r.scope.kind === 'server'))
    .sort((a, b) => compareRanks(rankOf(a), rankOf(b)));

export const readyOf = ({ permissions }: Role): ReadyRole | undefined =>
  READY_ROLES.find((id) => (parsePermissions(permissions) & ~DEFAULTS) === READY[id]);

export const readyRole = (state: CommunityState, ready: ReadyRole): Role | undefined =>
  rolesOf(state).find((r) => readyOf(r) === ready);

/** Of a new ready-made role */
export const permissionsOf = (state: CommunityState, ready: ReadyRole): bigint =>
  state.everyone ? READY[ready] | DEFAULTS : READY[ready];

/** Changes are signed with a key of the community that comes with somebody's first role */
export const canSign = ({ material }: ConcordCommunity): boolean =>
  !material.control_pk || !!material.control_root;
