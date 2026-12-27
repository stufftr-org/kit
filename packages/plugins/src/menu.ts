/**
 * @stufftr/plugins/menu - What an app's menu (`<str-app-nav>` of `@stufftr/web`, #718) shows
 * besides the sections of its pages. The menu is made from the pages' manifests: each section is
 * an entry. A section that places a component registered here also shows that component's own
 * entries, e.g. the chats where the chat list is. And searches that find what isn't in the menu
 * yet, e.g. manifests, offered in New chat beside people. By id, later registration wins; code loads when a menu needs it.
 */

import { createRegistry } from '@stufftr/core/helpers/registry';

/** Something in an entry's "⋯" menu; each entry says what it offers */
export interface MenuEntryAction {
  id: string;
  label: string;
}

/**
 * An entry of a component in the menu, as plain data: with `children` (also none) a tree, else a
 * row. The menu draws, folds, searches and counts them all the same way
 */
export interface MenuEntry {
  id: string;
  label: string;
  /** Quieter beside it, e.g. to tell it apart */
  note?: string;
  /** An icon's name or an emoji */
  icon?: string;
  /** A picture; with `''` the label's first letter stands for it */
  picture?: string;
  /** A row's second line, e.g. the last message */
  detail?: string;
  /** When something last happened (Unix seconds) */
  time?: number;
  /** Said on hover over a row's time and badges */
  about?: string;
  /** Something to count, e.g. unread messages */
  count?: number;
  /** It asks for attention without a count: said to screen readers, shown as a dot */
  marked?: string;
  badges?: readonly { text: string; title?: string }[];
  /** The user pinned it: also shown at the top, and its place stays */
  pinned?: boolean;
  /** Not counted in a folded entry around it, e.g. a muted chat */
  quiet?: boolean;
  /** Only holds others: a click folds or opens it */
  group?: boolean;
  folded?: boolean;
  /** Its "⋯" menu */
  actions?: readonly MenuEntryAction[];
  /** More text the search finds it by, e.g. a person's own name beside a nickname */
  search?: string;
  children?: readonly MenuEntry[];
}

/** Where a menu gets a component's entries from, for one place in it */
export interface MenuSource {
  /** What the app sets for the component (`entryProps` of the menu), also when it changes */
  set: (props: Readonly<Record<string, unknown>>) => void;
  entries: () => readonly MenuEntry[];
  /** Said while there are none, a line each */
  empty?: () => readonly string[];
  /** Calls `listener` after every change; returns the stop */
  subscribe: (listener: () => void) => () => void;
  /** The user opened an entry */
  open?: (id: string) => void;
  /** Does an entry's action; `false`: the registered `panel` shows it (e.g. details) */
  act?: (id: string, action: string) => boolean;
  fold?: (id: string, folded: boolean) => void;
  /**
   * Finds something new for the menu's "New". The `header` element's `show(result)` starts it, and
   * its `noButton` is set: "New" stands for its button
   */
  search?: () => MenuSearch | undefined;
  /** What else it can start, as a button in "New": `show()` without a result */
  starts?: () => string;
  /** The entry marked while `item` is open, when it has none of its own */
  markedFor?: (item: string) => string;
  /** The menu is gone */
  stop?: () => void;
}

/** A component's own entries in a menu */
export interface MenuEntries {
  /** The component's registry id, e.g. `str-chat-list` (`StrChatList` in a manifest) */
  id: string;
  source: () => MenuSource;
  /** An element in the section's own line, e.g. a button that starts a new one */
  header?: string;
  /** An element above the entries, e.g. for notices */
  above?: string;
  /** An element for actions the source doesn't do itself: gets `action` (`{ id, action }`) */
  panel?: string;
  /** The event these elements fire to open an entry, and the entry's id from its `detail` */
  opens?: { event: string; id: (detail: unknown) => string | undefined };
  /** Loads these elements */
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

/**
 * A search for something new, in the menu's "New" beside the components' own. `<str-search-box>` of
 * `@stufftr/ui` takes it as it is, with more it may have (`near`, `exact`)
 */
export interface MenuSearch {
  id: string;
  /** What it finds, said beside each result, e.g. "Manifests" */
  label: string;
  search: (query: string) => Promise<readonly MenuResult[]>;
}

/** A manifest the user has in the menu besides the app's own (`MenuPages`) */
export interface MenuPage {
  /** Its address */
  src: string;
  /** Where it comes from, when not the user's own private list: a group's name */
  note?: string;
  /** In the user's own private list: they can take it out */
  isMine?: boolean;
}

/** The manifests a user saved or their groups share, and how to change that (`@stufftr/list`) */
export interface MenuPages {
  id: string;
  /** Gives the pages now and after each change; returns the stop */
  follow: (listener: (pages: readonly MenuPage[]) => void) => () => void;
  /** Whether one can be saved here now */
  canSave: () => boolean;
  /** Saves or removes an address: why it didn't work, else undefined */
  change: (src: string, save: boolean) => Promise<string | undefined>;
}

/** The detail of `str-menu-found`: the user picked something a search found */
export interface MenuFound {
  /** The search's id */
  search: string;
  result: MenuResult;
}

/** The id of the search for manifests (`manifestMenuSearch`): a result's id is its address */
export const MANIFEST_SEARCH = 'manifests';

// Module state: what is registered on this page
const entries = createRegistry<MenuEntries>();
const searches = createRegistry<MenuSearch>();
const pages = createRegistry<MenuPages>();

/** Registers a component's entries; returns the function that removes them */
export const registerMenuEntries = (item: MenuEntries): (() => void) => entries.register(item);

/** The entries registered for the component `id` */
export const getMenuEntries = (id: string): MenuEntries | undefined => entries.get(id);

/** Loads the elements beside them, then answers `getMenuEntries(id)` */
export const loadMenuEntries = (id: string): Promise<MenuEntries | undefined> => entries.load(id);

/** Every component with entries */
export const listMenuEntries = (): readonly MenuEntries[] => entries.list();

/** Registers a search; returns the function that removes it */
export const registerMenuSearch = (item: MenuSearch): (() => void) => searches.register(item);

/** Every registered search */
export const listMenuSearches = (): readonly MenuSearch[] => searches.list();

/** Registers where saved manifests come from; returns the function that removes it */
export const registerMenuPages = (item: MenuPages): (() => void) => pages.register(item);

/** Every registered one */
export const listMenuPages = (): readonly MenuPages[] => pages.list();

/** Calls `listener` whenever entries, searches or saved pages are registered or removed */
export function onMenuChange(listener: () => void): () => void {
  const stops = [entries, searches, pages].map((registry) => registry.onChange(listener));
  return () => {
    for (const stop of stops) stop();
  };
}
