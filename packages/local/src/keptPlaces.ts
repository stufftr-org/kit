/**
 * Where a page's community values can go (Q37 on #713): the group spaces open here with a keeper
 * (`space:community:<id>`), and where they stay without one (the private space, else this device).
 * For an indicator like "Publish to" (`<str-kept-place>` of `/web/keptPlace`).
 */

import { keeperOf, keeperTargets } from './keep';

/** A group space values can be kept in */
export interface KeptPlace {
  id: string;
  /** The group's name, as its keeper gives it */
  name: string;
}

const COMMUNITY_PREFIX = 'space:community:';

/** The group spaces open here that keep values */
export const keptPlaces = (): KeptPlace[] =>
  keeperTargets()
    .filter((target) => target.startsWith(COMMUNITY_PREFIX))
    .map((target) => {
      const id = target.slice(COMMUNITY_PREFIX.length);
      return { id, name: keeperOf(target)?.group ?? id };
    });

/** Where community values stay without a group space: the user's private space, else the device */
export const keptFallback = (): 'private' | 'device' =>
  keeperOf('space:private') ? 'private' : 'device';
