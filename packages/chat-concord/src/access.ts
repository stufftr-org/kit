/** Who may read and write in a channel (CORD-04 §8). Only in communities on Roles v2 */

import { type CommunityState, PERM } from '@applesauce/concord';
import type { ConcordCommunity } from '@applesauce/concord/client';
import type { ChannelAccess, ChannelAccessChange, ChannelGuest } from './managers';
import { canSign, NO_RANK, rankOf, readyOf, rolesOf } from './roles';

type Overwrite = NonNullable<ReturnType<NonNullable<CommunityState['channelOverwrites']>['get']>>;
type Target = Overwrite[number]['target'];

const { VIEW_CHANNEL: READ, SEND_MESSAGES: WRITE } = PERM;

/** The library (0.4.0) fails before it sends anything there, whoever writes */
export const UNSUPPORTED =
  "This app can't write yet in a private channel in which only some may write";

const channelIn = (state: CommunityState, channel: string) =>
  state.channels.find((c) => c.channel_id === channel);

const rulesOf = (state: CommunityState, channel: string): Overwrite =>
  state.channelOverwrites?.get(state.channelSync?.get(channel) ?? channel) ?? [];

const ruleFor = (rules: Overwrite, { kind, id }: { kind: string; id?: string }) =>
  rules.find(
    ({ target }) => target.kind === kind && (target.kind === 'everyone' || target.id === id)
  );

/** Whether only some may write in it, whatever their roles allow elsewhere */
export const isRestricted = (state: CommunityState, channel: string): boolean => {
  const own = ruleFor(rulesOf(state, channel), { kind: 'everyone' });
  const all = BigInt(state.everyone?.permissions ?? 0);
  return (((all & ~(own?.deny ?? 0n)) | (own?.allow ?? 0n)) & WRITE) === 0n;
};

/** `undefined`: the community is on Concord's older roles, which know none of this */
export function accessTo(community: ConcordCommunity, channel: string): ChannelAccess | undefined {
  const { admin, pubkey, material } = community;
  const state = community.state$.value;
  const found = channelIn(state, channel);
  if (!state.everyone || !found) return undefined;
  const { isOwner } = admin.standingOf(pubkey);
  const rules = rulesOf(state, channel);
  const hasKey = !found.private || material.channels.some((c) => c.id === channel);
  // One that follows a category's rules is changed where the category is
  const isOwn = !state.channelSync?.get(channel);
  const restricted = isRestricted(state, channel);
  const mayChange =
    canSign(community) &&
    hasKey &&
    isOwn &&
    // Made in another app: the library can't write there (`UNSUPPORTED`)
    !(found.private && restricted) &&
    admin.canDo(PERM.MANAGE_CHANNELS) &&
    admin.canDo(PERM.MANAGE_ROLES);

  const guest = (
    target: Pick<ChannelGuest, 'kind' | 'id'>,
    rank: number | string | undefined
  ): ChannelGuest => {
    const allow = ruleFor(rules, target)?.allow ?? 0n;
    return {
      ...target,
      reads: (allow & READ) !== 0n,
      writes: (allow & WRITE) !== 0n,
      canChange:
        mayChange && (isOwner || admin.canDo(PERM.MANAGE_ROLES | READ | WRITE, rank ?? NO_RANK)),
    };
  };
  const roles = rolesOf(state).map((role) => {
    const ready = readyOf(role);
    return {
      ...guest({ kind: 'role', id: role.role_id }, rankOf(role)),
      ...(ready ? { ready } : { name: role.name }),
    };
  });
  const people = [...state.members]
    .filter((who) => who !== state.material.owner && !state.banlist.has(who))
    .map((who) => guest({ kind: 'member', id: who }, admin.standingOf(who).rank));
  return {
    isPrivate: found.private,
    isRestricted: restricted,
    mayChange,
    guests: [...roles, ...people],
  };
}

/** Changes a channel's rules */
function overwritesOf(community: ConcordCommunity, channel: string) {
  const { admin } = community;
  const rule = (target: Target) => ruleFor(rulesOf(community.state$.value, channel), target);
  /** Changes the rights in `mask`; what else is allowed or denied stays, so do other apps' denials */
  const set = async (target: Target, mask: bigint, allow: bigint, deny = 0n): Promise<void> => {
    const { allow: hasAllow = 0n, deny: hasDeny = 0n } = rule(target) ?? {};
    const nextAllow = (hasAllow & ~mask) | allow;
    const nextDeny = (hasDeny | deny) & ~allow;
    if (nextAllow === hasAllow && nextDeny === hasDeny) return;
    await admin.setChannelOverwrite(channel, target, nextAllow, nextDeny);
  };
  /** Everyone's own denial is ours to lift */
  const openToAll = async (): Promise<void> => {
    const own = rule({ kind: 'everyone' });
    await admin.setChannelOverwrite(
      channel,
      { kind: 'everyone' },
      own?.allow ?? 0n,
      (own?.deny ?? 0n) & ~WRITE
    );
  };
  /** What gives more access, before the guests' rights change */
  const loosen = async (before: ChannelAccess, change: ChannelAccessChange): Promise<void> => {
    if (before.isPrivate && !change.isPrivate) await admin.setChannelPrivacy(channel, false);
    if (before.isRestricted && !change.isRestricted) await openToAll();
  };
  /** What takes access away, once the guests have theirs */
  const tighten = async (before: ChannelAccess, change: ChannelAccessChange): Promise<void> => {
    if (!before.isPrivate && change.isPrivate) await admin.setChannelPrivacy(channel, true);
    if (!before.isRestricted && change.isRestricted)
      await set({ kind: 'everyone' }, WRITE, 0n, WRITE);
  };
  return { set, loosen, tighten };
}

/** What a guest may do after the change */
const nextOf = (change: ChannelAccessChange, { kind, id }: Target & { id?: string }) => {
  const next = change.guests.find((g) => g.kind === kind && g.id === id);
  return {
    mayRead: change.isPrivate && !!next?.reads,
    mayWrite: change.isRestricted && !!next?.writes,
  };
};

/** Whether something changed, and whether somebody may write who couldn't */
async function changeGuests(
  before: ChannelAccess,
  change: ChannelAccessChange,
  mask: bigint,
  set: ReturnType<typeof overwritesOf>['set']
): Promise<{ isChanged: boolean; isAdded: boolean }> {
  let isChanged = false;
  let isAdded = false;
  for (const { kind, id, writes } of before.guests.filter((g) => g.canChange)) {
    const { mayRead, mayWrite } = nextOf(change, { kind, id });
    if (mayWrite && !writes) isAdded = true;
    if (mayWrite !== writes) isChanged = true;
    await set({ kind, id }, mask, (mayRead ? READ : 0n) | (mayWrite ? WRITE : 0n));
  }
  return { isChanged, isAdded };
}

/**
 * Several changes, one after another; what fails leaves the ones before. In an order in which nobody
 * has more access meanwhile than before or after, and nobody new to a list is locked out for long.
 */
export async function changeAccess(
  community: ConcordCommunity,
  channel: string,
  change: ChannelAccessChange
): Promise<void> {
  const before = accessTo(community, channel);
  if (!before) return;
  if (change.isPrivate && change.isRestricted) throw new Error(UNSUPPORTED);
  const { set, loosen, tighten } = overwritesOf(community, channel);
  await loosen(before, change);
  // In an open channel another app's rules for reading mean nothing to us
  const mask = before.isPrivate || change.isPrivate ? READ | WRITE : WRITE;
  const { isChanged, isAdded } = await changeGuests(before, change, mask, set);
  await tighten(before, change);
  // The library (0.4.0) sends somebody new the key to write, but their app takes it only after a new
  // start. New keys for all who write reach them right away. Saved without a change, it is a second
  // try: the keys may not have got out the first time
  const mayNeedKeys = before.isRestricted && change.isRestricted;
  if (mayNeedKeys && (isAdded || !isChanged)) await community.mintChannelWriters(channel);
}
