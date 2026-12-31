/** The entries of <str-app-nav> as plain data: pages, their sections, pins and what a search leaves */

import type { PageMenu, PageMenuSection } from '@stufftr/render/pageMenu';
import type { MenuItem } from '@stufftr/ui/web/menu-button';
import type { TreeItem } from '@stufftr/ui/web/tree';
import { livePins, type NavPin, PIN_ACTION, postItem, postKey, postOfKey } from './pins';

/** A page of the app, as its menu gets it */
export interface NavPage {
  /** The app's own name for it, given back when it is opened */
  id: string;
  /** Its manifest (parsed JSON), or `src`: a published one's address */
  manifest?: unknown;
  src?: string;
  /**
   * Without a manifest: registry ids of the components whose own entries it shows, e.g.
   * `['str-chat-list']`; `label` is its name
   */
  entries?: readonly string[];
  /** Instead of the manifest's name */
  label?: string;
  icon?: string;
  /** Found in "New", neither the app's nor added by the reader: the menu offers to add it */
  isFound?: boolean;
  /** The app's own items in its "⋯" menu, e.g. "Remove" (`str-menu-action`) */
  actions?: readonly MenuItem[];
  /** The page of a component's entry, e.g. a group's (`entryPages`): this entry is in it */
  entry?: string;
  /** With `entry`: the private space it runs in */
  space?: string;
  /** The sections it really has once it is open (`str-sections` of `<str-dashboard>`) */
  sections?: readonly { id: string; label: string; icon?: string; parent?: string }[];
}

/**
 * What the menu opens, and marks as open: a page, a section of it, an entry in it (a chat); or a
 * pinned post, where `page` is `''`
 */
export interface NavTarget {
  page: string;
  section?: string;
  item?: string;
  /** Of a group's page, which the app didn't give: its address, and the space it runs in */
  src?: string;
  space?: string;
  /** A post's address or id */
  post?: string;
}

/** A page with what its manifest says */
export interface NavEntry {
  page: NavPage;
  menu: PageMenu;
}

/** An entry's id in the tree; a page's and a section's id may have any character */
export const navKey = (page: string, section?: string): string =>
  JSON.stringify(section === undefined ? [page] : [page, section]);

/** The entry that is open */
export const targetKey = ({ page, section, post }: NavTarget): string =>
  post ? postKey(post) : navKey(page, section);

/** What `navKey` or `postKey` made, else undefined */
export function navTarget(key: string): NavTarget | undefined {
  const post = postOfKey(key);
  if (post) return { page: '', post };
  try {
    const [page, section] = JSON.parse(key) as unknown[];
    if (typeof page !== 'string') return undefined;
    return typeof section === 'string' ? { page, section } : { page };
  } catch {
    return undefined;
  }
}

/** The page's real sections in place of those read from its manifest; components' entries stay */
export function withOpenSections(menu: PageMenu, open: NavPage['sections']): PageMenu {
  if (!open) return menu;
  const entries = new Map<string, readonly string[]>();
  const note = (section: PageMenuSection): void => {
    entries.set(section.id, section.entries);
    section.children.forEach(note);
  };
  menu.sections.forEach(note);
  const inside = (parent: string | undefined): PageMenuSection[] =>
    open
      .filter((section) => section.parent === parent && section.id !== parent)
      .map(({ id, label, icon }) => ({
        id,
        label,
        ...(icon ? { icon } : {}),
        entries: entries.get(id) ?? [],
        children: inside(id),
      }));
  return { ...menu, sections: inside(undefined) };
}

/** A page of one section is that section: the menu shows one line for both */
export function flattened(menu: PageMenu): PageMenu {
  const [only, ...more] = menu.sections;
  if (!only || more.length > 0) return menu;
  return {
    ...menu,
    entries: [...new Set([...menu.entries, ...only.entries])],
    sections: only.children,
  };
}

export const pageLabel = ({ page, menu }: NavEntry): string => page.label || menu.name || page.id;

/** Whether components' own entries are anywhere in it: it can't be drawn as one tree */
export const hasEntries = (at: Pick<PageMenu, 'entries' | 'sections'>): boolean =>
  at.entries.length > 0 ||
  at.sections.some((s) => hasEntries({ entries: s.entries, sections: s.children }));

export interface NavItemsContext {
  isPinned: (key: string) => boolean;
  isFolded: (key: string, fallback: boolean) => boolean;
  pinLabel: string;
  unpinLabel: string;
  until: (date: string) => string;
}

const pinAction = (key: string, context: NavItemsContext): MenuItem => ({
  id: PIN_ACTION,
  label: context.isPinned(key) ? context.unpinLabel : context.pinLabel,
});

export const sectionItem = (
  page: string,
  section: PageMenuSection,
  context: NavItemsContext
): TreeItem => {
  const key = navKey(page, section.id);
  return {
    id: key,
    label: section.label,
    ...(section.icon ? { icon: section.icon } : {}),
    folded: context.isFolded(key, false),
    actions: [pinAction(key, context)],
    children: section.children.map((child) => sectionItem(page, child, context)),
  };
};

export const pageItem = (entry: NavEntry, context: NavItemsContext): TreeItem => {
  const { page, menu } = entry;
  const key = navKey(page.id);
  return {
    id: key,
    label: pageLabel(entry),
    ...(page.icon ? { icon: page.icon } : {}),
    folded: context.isFolded(key, true),
    actions: [pinAction(key, context), ...(page.actions ?? [])],
    children: menu.sections.map((section) => sectionItem(page.id, section, context)),
  };
};

const findSection = (
  sections: readonly PageMenuSection[],
  id: string
): PageMenuSection | undefined => {
  for (const section of sections) {
    const found = section.id === id ? section : findSection(section.children, id);
    if (found) return found;
  }
  return undefined;
};

/** The pins in their order, each with what is in it; one whose page or section is gone is left out, not forgotten */
export function pinnedItems(
  pinned: readonly NavPin[],
  entries: readonly NavEntry[],
  context: NavItemsContext
): TreeItem[] {
  return livePins(pinned).flatMap((key) => {
    if (typeof key !== 'string') return [postItem(key, context.unpinLabel, context.until)];
    const target = navTarget(key);
    const entry = entries.find((e) => e.page.id === target?.page);
    if (!target || !entry) return [];
    if (target.section === undefined) return [pageItem(entry, context)];
    const section = findSection(entry.menu.sections, target.section);
    if (!section) return [];
    return [{ ...sectionItem(target.page, section, context), note: pageLabel(entry) }];
  });
}

/** Items whose label has `query`, with what is in them; else those holding one that does, open */
export function matchingItems(items: readonly TreeItem[], query: string): TreeItem[] {
  const wanted = query.trim().toLowerCase();
  if (!wanted) return [...items];
  return items.flatMap((item) => {
    if (item.label.toLowerCase().includes(wanted)) return [item];
    const children = matchingItems(item.children ?? [], query);
    return children.length > 0 ? [{ ...item, folded: false, children }] : [];
  });
}

/** What a page's menu was read from; `key`: with which entries and relays */
export interface PageRead extends Pick<NavPage, 'manifest' | 'src'> {
  key: string;
}

/** Whether a page given again (e.g. with the open one's `sections`) is as it was read */
export const isSameRead = (page: NavPage, last: PageRead | undefined, key: string): boolean =>
  !!last && last.manifest === page.manifest && last.src === page.src && last.key === key;
