/** Components' own entries in <str-app-nav>, as data: found by a search, pinned, counted, as a tree */

import type { MenuEntry } from '@stufftr/plugins/menu';
import { getMenuEntries, type MenuEntries } from '@stufftr/plugins/menu';
import type { PageMenu } from '@stufftr/render/pageMenu';
import type { TreeItem } from '@stufftr/ui/web/tree';
import type { NavTarget } from './items';

const textOf = ({ label, detail, search }: MenuEntry): string =>
  `${label} ${detail ?? ''} ${search ?? ''}`.toLowerCase();

/** Entries with `query` in their text, with what is in them; else those holding one, open */
export function matchingEntries(entries: readonly MenuEntry[], query: string): MenuEntry[] {
  const wanted = query.trim().toLowerCase();
  if (!wanted) return [...entries];
  return entries.flatMap((entry) => {
    const children = matchingEntries(entry.children ?? [], query);
    if (children.length > 0) return [{ ...entry, folded: false, children }];
    return textOf(entry).includes(wanted) ? [{ ...entry, folded: false }] : [];
  });
}

const newestFirst = (a: MenuEntry, b: MenuEntry): number => (b.time ?? 0) - (a.time ?? 0);

/** The pinned ones, wherever they are, as rows: one inside another names that one */
export function pinnedEntries(entries: readonly MenuEntry[]): MenuEntry[] {
  const inside = (list: readonly MenuEntry[], parent?: MenuEntry): MenuEntry[] =>
    list.flatMap((entry) => {
      const { children, ...row } = entry;
      const own = { ...row, ...(parent ? { note: parent.label } : {}) };
      return [...(entry.pinned ? [own] : []), ...inside(children ?? [], entry)];
    });
  return inside(entries).sort(newestFirst);
}

/** For a menu without a place for pins: they are first; one inside another also stays there */
export const pinnedFirst = (entries: readonly MenuEntry[]): MenuEntry[] => [
  ...pinnedEntries(entries),
  ...entries.filter((entry) => !entry.pinned),
];

/** What entries count together, without quiet ones and what is in them */
export const countOf = (entries: readonly MenuEntry[]): number =>
  entries
    .filter((entry) => !entry.quiet)
    .reduce((all, entry) => all + (entry.count ?? 0) + countOf(entry.children ?? []), 0);

export const holdsEntry = ({ id, children }: MenuEntry, wanted: string): boolean =>
  id === wanted || (children ?? []).some((child) => holdsEntry(child, wanted));

export const entryItem = (entry: MenuEntry): TreeItem => ({
  id: entry.id,
  label: entry.label,
  ...(entry.note ? { note: entry.note } : {}),
  ...(entry.icon ? { icon: entry.icon } : {}),
  // Rows have a picture; inside a tree only what holds others does
  ...(entry.group && entry.picture !== undefined ? { picture: entry.picture } : {}),
  ...(entry.count === undefined ? {} : { count: entry.count }),
  group: !!entry.group,
  folded: !!entry.folded,
  badges: [...(entry.marked ? [{ text: '•', title: entry.marked }] : []), ...(entry.badges ?? [])],
  ...(entry.actions ? { actions: entry.actions } : {}),
  children: (entry.children ?? []).map(entryItem),
});

/** The places of components' own entries in an item and its sections */
export const entryPlaces = (
  item: string,
  at: Pick<PageMenu, 'entries' | 'sections'>,
  section?: string
): Array<{ at: NavTarget; own: MenuEntries }> => {
  const target: NavTarget = { id: item, ...(section ? { section } : {}) };
  return [
    ...at.entries.flatMap((id) => {
      const own = getMenuEntries(id);
      return own ? [{ at: target, own }] : [];
    }),
    ...at.sections.flatMap((s) =>
      entryPlaces(item, { entries: s.entries, sections: s.children }, s.id)
    ),
  ];
};
