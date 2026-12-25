/**
 * @stufftr/plugins/menu - What an app's menu (`<str-app-nav>` of `@stufftr/web`, #718) shows
 * besides the sections of its pages. The menu is made from the pages' manifests: each section is
 * an entry. A section that places a component registered here also shows that component's own
 * entries, e.g. the chats where the chat list is. And searches a menu can offer beyond what it
 * shows, e.g. for people. By id, later registration wins; code loads when a menu needs it.
 */

import { createRegistry } from '@stufftr/core/helpers/registry';

/** A component's own entries in a menu, drawn by an element of its package */
export interface MenuEntries {
  /** The component's registry id, e.g. `str-chat-list` (`StrChatList` in a manifest) */
  id: string;
  /**
   * The element that draws the entries. The menu sets `selected` (the open entry's id) and `query`
   * (what is searched for: only the entries that match are shown)
   */
  tagName: string;
  /** The event it fires when the user picks an entry */
  event: string;
  /** The picked entry's id, from the event's `detail` */
  picked: (detail: unknown) => string | undefined;
  /**
   * Something to count, e.g. unread messages, shown on the section's line while it is folded: the
   * event the element fires when it changes, and the number in its `detail`
   */
  count?: { event: string; read: (detail: unknown) => number };
  /**
   * Entries the user pinned (the component keeps which): the menu also shows them at its top, in
   * a second `tagName` element with the properties `only`, and the one in its place gets `rest`.
   * `event` is what the first fires when they change, with how many there are in its `detail`
   */
  pins?: {
    only: Readonly<Record<string, unknown>>;
    rest: Readonly<Record<string, unknown>>;
    event: string;
    read: (detail: unknown) => number;
  };
  /** An element in the section's own line, e.g. a button that starts a new one */
  header?: string;
  /** An element above the entries, e.g. for notices */
  above?: string;
  load?: () => Promise<unknown>;
}

/** Something a search found */
export interface MenuResult {
  id: string;
  label: string;
  /** Tells it apart from others of the same name */
  note?: string;
  picture?: string;
}

/** A search the user can start from the menu's search box; it runs only once they press it */
export interface MenuSearch {
  id: string;
  /** What it finds, for its button and above its results, e.g. "People" */
  label: string;
  search: (query: string) => Promise<readonly MenuResult[]>;
}

// Module state: what is registered on this page
const entries = createRegistry<MenuEntries>();
const searches = createRegistry<MenuSearch>();

/** Registers a component's entries; returns the function that removes them */
export const registerMenuEntries = (item: MenuEntries): (() => void) => entries.register(item);

/** The entries registered for the component `id` */
export const getMenuEntries = (id: string): MenuEntries | undefined => entries.get(id);

/** Loads the code that draws them, then answers `getMenuEntries(id)` */
export const loadMenuEntries = (id: string): Promise<MenuEntries | undefined> => entries.load(id);

/** Every component with entries */
export const listMenuEntries = (): readonly MenuEntries[] => entries.list();

/** Registers a search; returns the function that removes it */
export const registerMenuSearch = (item: MenuSearch): (() => void) => searches.register(item);

/** Every registered search */
export const listMenuSearches = (): readonly MenuSearch[] => searches.list();

/** Calls `listener` whenever entries or searches are registered or removed */
export function onMenuChange(listener: () => void): () => void {
  const stops = [entries.onChange(listener), searches.onChange(listener)];
  return () => {
    for (const stop of stops) stop();
  };
}
