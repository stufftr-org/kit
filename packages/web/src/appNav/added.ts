/** The manifests the reader added to the menu (`added`, their addresses), beside the app's own */

import { formatAddress, parseAddress } from '@stufftr/core/nostr/address';
import type { NavPage } from './items';
import type { AppNavMessages } from './messages';

export const ADD_ACTION = 'str-add';
export const REMOVE_ACTION = 'str-remove';

/** An address and its `naddr1…` are the same page */
const addressOf = (src: string): string => {
  const at = parseAddress(src);
  return at ? formatAddress(at) : src;
};
const isIn = (pages: readonly NavPage[], src: string): boolean =>
  pages.some((page) => page.src !== undefined && addressOf(page.src) === addressOf(src));

/** The addresses with one added at the end, or taken out */
export const withAdded = (added: readonly string[], src: string, isAdded: boolean): string[] => [
  ...added.filter((other) => addressOf(other) !== addressOf(src)),
  ...(isAdded ? [src] : []),
];

/** The pages found so far on this visit, with those found now */
export const foundPages = (pages: readonly NavPage[], before: readonly NavPage[]): NavPage[] => [
  ...before,
  ...pages.filter((page) => page.isFound && page.src && !isIn(before, page.src)),
];

/** The app's own first, then what the reader added, then what they found and may add */
export function withAddedPages(
  pages: readonly NavPage[],
  added: readonly string[],
  found: readonly NavPage[],
  m: Pick<AppNavMessages, 'add' | 'remove'>
): NavPage[] {
  const own = pages.filter((page) => !page.isFound);
  const theirs = added
    .filter((src) => !isIn(own, src))
    .map((src): NavPage => {
      const actions = [{ id: REMOVE_ACTION, label: m.remove }];
      return { id: src, src, icon: '📄', actions };
    });
  const known = [...own, ...theirs];
  const others = foundPages(pages, found)
    .filter(({ src = '' }) => !isIn(known, src))
    .map((page) => ({ ...page, actions: [{ id: ADD_ACTION, label: m.add }] }));
  return [...known, ...others];
}
