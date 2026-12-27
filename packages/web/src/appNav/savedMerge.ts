/** The app's pages and the saved ones as one list, with "Save for me" and "Remove" */

import { formatAddress, parseAddress } from '@stufftr/core/nostr/address';
import { listMenuPages, type MenuPages } from '@stufftr/plugins/menu';
import type { NavPage } from './items';
import type { AppNavMessages } from './messages';

export const SAVE_ACTION = 'str-save';
export const REMOVE_ACTION = 'str-remove';

/** An address and its `naddr1…` are the same page */
const addressOf = ({ id, src = id }: NavPage): string => {
  const at = parseAddress(src);
  return at ? formatAddress(at) : src;
};

/** What a menu needs to follow and change what is saved */
export type SavedPages = Pick<MenuPages, 'canSave' | 'change'> & { stop: () => void };

/** Follows the registered saved manifests, as pages; undefined while none are registered */
export function followSavedPages(
  listener: (pages: readonly NavPage[]) => void
): SavedPages | undefined {
  const [source] = listMenuPages();
  if (!source) return undefined;
  const stop = source.follow((pages) =>
    listener(
      pages.map(({ src, note, isMine }) => ({
        id: src,
        src,
        icon: '📄',
        ...(note ? { note } : {}),
        ...(isMine ? { isSaved: true } : {}),
      }))
    )
  );
  return { canSave: source.canSave, change: source.change, stop };
}

/** The pages found so far, with those found now */
export function foundPages(pages: readonly NavPage[], before: readonly NavPage[]): NavPage[] {
  const now = pages.filter((page) => page.isFound && !before.some(({ id }) => id === page.id));
  return [...before, ...now];
}

/** The app's pages, with those that were found and closed again */
export const withFound = (pages: readonly NavPage[], found: readonly NavPage[]): NavPage[] => [
  ...pages,
  ...found.filter(({ id }) => !pages.some((page) => page.id === id)),
];

/** The app's own first, then what is saved or shared, then the one that was found and is open */
export function withSavedPages(
  pages: readonly NavPage[],
  saved: readonly NavPage[],
  { canSave, messages: m }: { canSave: boolean; messages: AppNavMessages }
): NavPage[] {
  const own = pages.filter((page) => !page.isFound);
  const given = new Set(own.map(addressOf));
  const more = saved.filter((page) => !given.has(addressOf(page)));
  const found = pages.filter(
    (page) => page.isFound && !saved.some((other) => addressOf(other) === addressOf(page))
  );
  const save = { id: SAVE_ACTION, label: m.save };
  const withSave = (page: NavPage): NavPage =>
    canSave ? { ...page, actions: [...(page.actions ?? []), save] } : page;
  return [
    ...own,
    ...more.map((page) =>
      page.isSaved ? { ...page, actions: [{ id: REMOVE_ACTION, label: m.remove }] } : withSave(page)
    ),
    ...found.map(withSave),
  ];
}
