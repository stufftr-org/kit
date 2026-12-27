/**
 * @stufftr/render/addedPages - The manifests a reader added to an app's menu (their addresses),
 * beside the app's own (#943). Plain data, like `pageMenu`: `<str-app-nav>` draws it, and an app
 * with a menu of its own can use the same.
 */

import { formatAddress, parseAddress } from '@stufftr/core/nostr/address';
import type { MenuEntryAction } from '@stufftr/plugins/menu';

/** What it needs to know of a page of the menu */
export interface AddablePage {
  id: string;
  /** Its manifest's address, or the `naddr1…` of it */
  src?: string;
  icon?: string;
  /** Found by the reader, neither the app's nor added: the menu offers to add it */
  isFound?: boolean;
  actions?: readonly MenuEntryAction[];
}

export const ADD_ACTION = 'str-add';
export const REMOVE_ACTION = 'str-remove';

/** An address and its `naddr1…` are the same page */
const addressOf = (src: string): string => {
  const at = parseAddress(src);
  return at ? formatAddress(at) : src;
};
const isIn = (pages: readonly AddablePage[], src: string): boolean =>
  pages.some((page) => page.src !== undefined && addressOf(page.src) === addressOf(src));

/** The addresses with one added at the end, or taken out */
export const withAdded = (added: readonly string[], src: string, isAdded: boolean): string[] => [
  ...added.filter((other) => addressOf(other) !== addressOf(src)),
  ...(isAdded ? [src] : []),
];

/** The pages found so far on this visit, with those found now */
export const foundPages = <P extends AddablePage>(
  pages: readonly P[],
  before: readonly P[]
): P[] => [
  ...before,
  ...pages.filter((page) => page.isFound && page.src && !isIn(before, page.src)),
];

/** The app's own first, then what the reader added, then what they found and may add */
export function withAddedPages<P extends AddablePage>(
  pages: readonly P[],
  added: readonly string[],
  found: readonly P[],
  labels: { readonly add: string; readonly remove: string }
): (P | AddablePage)[] {
  const own = pages.filter((page) => !page.isFound);
  const theirs = added
    .filter((src) => !isIn(own, src))
    .map((src): AddablePage => {
      const actions = [{ id: REMOVE_ACTION, label: labels.remove }];
      return { id: src, src, icon: '📄', actions };
    });
  const known = [...own, ...theirs];
  const others = foundPages(pages, found)
    .filter(({ src = '' }) => !isIn(known, src))
    .map((page) => ({ ...page, actions: [{ id: ADD_ACTION, label: labels.add }] }));
  return [...known, ...others];
}
