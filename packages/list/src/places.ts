/**
 * Where a list lives (#943), which decides who sees it: everyone (the relays), only the user (their
 * own private space, unsigned) or a group (its space). The d-tag says which, so lists of the same
 * name in two places are two lists: `stufftr:private:<name>`, `stufftr:in-<space>:<name>`
 */

import { slugify } from '@stufftr/core/helpers/textNormalize';
import { ownSpace, postSpaces, type Space, spaceOf } from '@stufftr/local/private';
import { NAMESPACE } from '@stufftr/manifest/nip78';
import type { BookmarkList, ListEvent } from './types';

const PRIVATE = `${NAMESPACE}:private:`;

/** The d-tag of a list only the user has */
export const privateDTag = (name: string): string => `${PRIVATE}${name}`;

/** Whether a list's d-tag says that only the user has it */
export const isPrivateDTag = (dTag: string): boolean => dTag.startsWith(PRIVATE);

const isMarked = (event: Pick<ListEvent, 'tags'>): boolean =>
  event.tags.some(([name]) => name === '-');

/** The places besides everyone where the user can keep a list now, their own first */
export function listPlaces(): Space[] {
  const own = ownSpace();
  return [...(own ? [own] : []), ...postSpaces()];
}

/**
 * The space a list is in; undefined: everyone sees it. Throws when it is a private one whose space
 * isn't open here, so nothing meant for it goes public
 */
export function placeOf(event: ListEvent, dTag: string): Space | undefined {
  if (isPrivateDTag(dTag)) {
    const own = ownSpace();
    if (!own) throw new Error('Private lists aren’t set up on this page');
    return own;
  }
  if (!isMarked(event)) return undefined;
  const space = listPlaces().find(
    (s) => dTag.startsWith(`${spacePrefix(s)}:`) || s === spaceOf(event.id)
  );
  if (!space) throw new Error('This list’s group isn’t open here');
  return space;
}

const spacePrefix = (space: Space): string =>
  `${NAMESPACE}:in-${slugify(space.id, { punctuation: 'separate' }).slice(0, 24)}`;

/** The d-tag a list named `slug` has in `space` */
export const dTagIn = (space: Space, slug: string): string =>
  space.own ? privateDTag(slug) : `${spacePrefix(space)}:${slug}`;

/** The name of the place a list is in, to show beside it; undefined: everyone sees it */
export function placeName(list: Pick<BookmarkList, 'event' | 'dTag'>): string | undefined {
  try {
    return placeOf(list.event, list.dTag)?.name;
  } catch {
    return undefined;
  }
}
