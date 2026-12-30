/** What the reader pinned in <str-app-nav>, as plain data: pages, their sections, and posts (#963) */

import type { MenuItem } from '@stufftr/ui/web/menu-button';
import type { TreeItem } from '@stufftr/ui/web/tree';

/** A pinned post */
export interface PinnedPost {
  /** Its address (`kind:<pubkey>:<d-tag>`), or its id when it has none */
  post: string;
  /** What the menu calls it: a post has no name of its own */
  label: string;
  /** The pin is gone after this time (Unix seconds); without it, it stays until it is unpinned */
  until?: number;
}

/** A pin of the menu: a page or a section by its `navKey`, or a post */
export type NavPin = string | PinnedPost;

/** The menu's own action, beside the app's */
export const PIN_ACTION = 'str-pin';

/** An entry's id in the tree, for a post */
export const postKey = (post: string): string => JSON.stringify({ post });

/** What `postKey` made, else undefined */
export function postOfKey(key: string): string | undefined {
  try {
    const { post } = JSON.parse(key) as { post?: unknown };
    return typeof post === 'string' ? post : undefined;
  } catch {
    return undefined;
  }
}

const keyOf = (pin: NavPin): string => (typeof pin === 'string' ? pin : postKey(pin.post));

export const isPinned = (pins: readonly NavPin[], key: string): boolean =>
  pins.some((pin) => keyOf(pin) === key);

export const pinnedPost = (pins: readonly NavPin[], post: string): PinnedPost | undefined =>
  pins.find((pin): pin is PinnedPost => typeof pin !== 'string' && pin.post === post);

const now = (): number => Math.floor(Date.now() / 1000);

/** Without the posts whose time is over */
export const livePins = (pins: readonly NavPin[], at = now()): NavPin[] =>
  pins.filter((pin) => typeof pin === 'string' || pin.until === undefined || pin.until > at);

/** When the next pin's time is over (Unix seconds) */
export const nextPinEnd = (pins: readonly NavPin[]): number | undefined => {
  const ends = livePins(pins).flatMap((pin) => (typeof pin === 'string' ? [] : (pin.until ?? [])));
  return ends.length > 0 ? Math.min(...ends) : undefined;
};

/** With `pin` as the last, instead of an earlier one of the same */
export const withPin = (pins: readonly NavPin[], pin: NavPin): NavPin[] => [
  ...withoutPin(pins, keyOf(pin)),
  pin,
];

export const withoutPin = (pins: readonly NavPin[], key: string): NavPin[] =>
  livePins(pins).filter((pin) => keyOf(pin) !== key);

/** A pinned post's line, with when it goes */
export const postItem = (
  { post, label, until }: PinnedPost,
  unpin: string,
  untilText: (date: string) => string
): TreeItem => {
  const actions: MenuItem[] = [{ id: PIN_ACTION, label: unpin }];
  const date =
    until === undefined
      ? undefined
      : new Date(until * 1000).toLocaleDateString([], { day: 'numeric', month: 'short' });
  return {
    id: postKey(post),
    label,
    ...(date ? { note: untilText(date) } : {}),
    actions,
    children: [],
  };
};
