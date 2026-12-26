/**
 * @stufftr/local - Where a target's values go here (#713): the target itself when it has a keeper,
 * else its fallback, and who can read them there. The user's say over it: `keepConsent`.
 */

import { DEVICE_KEEPER, type KeepReach, keeperOf } from './keep';

/**
 * A community's values: kept in the group space the page runs in (`communityTarget`), else they
 * fall back (`KEEP_FALLBACKS`)
 */
export const COMMUNITY_KEEPER = 'community';

/**
 * The target of one group space, by its id: `community:<id>` (`@stufftr/local/browser`
 * registers one for each space the page opens with its keys)
 */
export const communityTarget = (spaceId: string): string => `${COMMUNITY_KEEPER}:${spaceId}`;

/** Whether values kept there are a group's: `community` or `community:<id>` */
export const isCommunityTarget = (target: string): boolean =>
  target.split(':')[0] === COMMUNITY_KEEPER;

/** `community` for any community's target (`community:<id>`), else the target */
const familyOf = (target: string): string =>
  isCommunityTarget(target) ? COMMUNITY_KEEPER : target;

/**
 * Where a target nothing keeps in here falls back to, tried in turn until one has a keeper; any
 * target not listed falls back to this device (`device`, always kept). A community's target
 * (`community:<id>`) falls back as `community`
 */
export const KEEP_FALLBACKS: Readonly<Record<string, string>> = {
  [COMMUNITY_KEEPER]: 'private',
};

/**
 * The target a value asked for `target` is kept in here: the target when it has a keeper, else its
 * fallback's (`KEEP_FALLBACKS`), else this device. E.g. `community` without a community
 * (no `community:<id>` the page runs in, or its space isn't open here): the private space
 * while sync runs (`startEvolustrSync` registers it), else this device
 */
export function availableKeepTarget(target: string): string {
  let at = target;
  const seen = new Set<string>();
  while (!keeperOf(at) && !seen.has(at)) {
    seen.add(at);
    at = KEEP_FALLBACKS[familyOf(at)] ?? DEVICE_KEEPER;
  }
  return keeperOf(at) ? at : DEVICE_KEEPER;
}

const REACH: Readonly<Record<string, KeepReach>> = {
  device: 'device',
  private: 'devices',
  community: 'community',
  nostr: 'apps',
};

/** Who can read what `target` keeps: its keeper's `reach`, else by name; an app's own: `app` */
export const keepReach = (target: string): KeepReach =>
  keeperOf(target)?.reach ?? REACH[familyOf(target)] ?? 'app';
