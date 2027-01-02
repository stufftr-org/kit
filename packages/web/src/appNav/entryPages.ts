/**
 * Pages of components' entries in <str-app-nav>, e.g. a group's own (`manifests` of a `MenuSource`,
 * #868): the entry shows once, in its page. One whose page can't be read stays where it was.
 */

import { parseAddress } from '@stufftr/core/nostr/address';
import type { MenuEntries, MenuEntry, MenuSource } from '@stufftr/plugins/menu';
import type { PageMenu } from '@stufftr/render/pageMenu';
import { entryPlaces, holdsEntry } from './entries';
import { hasEntries, type NavEntry, type NavItem, type NavTarget } from './items';

/** Where a component's entries are in the menu */
interface EntryPlace {
  at: NavTarget;
  own: MenuEntries;
}

/** The page of an entry, and the place its entry comes from */
export interface EntryPage extends NavItem {
  entry: string;
  src: string;
  from: EntryPlace;
}

type SourceOf = (at: NavTarget, own: MenuEntries) => MenuSource;

/** The pages of the entries in these pages of the app, read or not */
export const entryPages = (entries: readonly NavEntry[], sourceOf: SourceOf): EntryPage[] => {
  const pages = entries
    .flatMap(({ item: page, menu }) => entryPlaces(page.id, menu))
    .flatMap((from) => {
      const source = sourceOf(from.at, from.own);
      return (source.manifests?.() ?? []).flatMap(({ entry, src, space }): EntryPage[] => {
        const found = source.entries().find(({ id }) => id === entry);
        // The app may leave it out (`filter`)
        if (!found) return [];
        return [
          {
            id: `entry:${entry}`,
            label: found.label,
            icon: '📄',
            entry,
            src,
            from,
            ...(space ? { space } : {}),
          },
        ];
      });
    });
  return pages.filter(({ id }, i) => pages.findIndex((page) => page.id === id) === i);
};

/** Its menu, with the component whose entry it is: where the page places it, else in the page's own */
export const withEntry = (menu: PageMenu, { from }: EntryPage): PageMenu =>
  hasEntries(menu) ? menu : { ...menu, entries: [from.own.id] };

/** Those that a page shows, or the page's own one */
export const entriesFor = (
  all: readonly MenuEntry[],
  page: EntryPage | undefined,
  shown: readonly EntryPage[]
): readonly MenuEntry[] =>
  page
    ? all.filter(({ id }) => id === page.entry)
    : all.filter(({ id }) => !shown.some(({ entry }) => entry === id));

/** The same address, also written as `naddr1…` */
const isAt = (src: string | undefined, page: EntryPage): boolean => {
  const [a, b] = [src, page.src].map((address) => parseAddress(address ?? ''));
  return !!a && a.kind === b?.kind && a.pubkey === b.pubkey && a.d === b.d;
};

/** The app's pages without those that are an entry's: the menu shows such a page once */
export const withoutEntryPages = (
  entries: readonly NavEntry[],
  shown: readonly EntryPage[]
): NavEntry[] => entries.filter(({ item: page }) => !shown.some((of) => isAt(page.src, of)));

/** What is open, in the menu's own pages: an app names a group's page by its address, or its chat */
export function targetIn(
  selected: NavTarget | undefined,
  pages: readonly NavItem[],
  shown: readonly EntryPage[],
  sourceOf: SourceOf
): NavTarget | undefined {
  if (!selected) return undefined;
  const { id: page, entry: item, section, space } = selected;
  if (item) {
    const holding = shown.find(({ entry, from: { at, own } }) => {
      const source = sourceOf(at, own);
      const found = source.entries().find(({ id }) => id === entry);
      return !!found && holdsEntry(found, source.markedFor?.(item) ?? item);
    });
    return holding ? { id: holding.id, entry: item } : selected;
  }
  // In a manifest the address is the page's id
  const src = selected.src ?? pages.find(({ id }) => id === page)?.src ?? page;
  const open = shown.filter((of) => of.id === page || isAt(src, of));
  // Two groups may have the same page
  const own = open.find((of) => of.id === page || of.space === space) ?? open[0];
  return own ? { id: own.id, ...(section ? { section } : {}) } : selected;
}

/** What the app gets when it is opened: it didn't give this page, so its address too */
export const openTarget = (target: NavTarget, shown: readonly EntryPage[]): NavTarget => {
  const page = shown.find(({ id }) => id === target.id);
  if (!page) return target;
  return { ...target, src: page.src, ...(page.space ? { space: page.space } : {}) };
};
