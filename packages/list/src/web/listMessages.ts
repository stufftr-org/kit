import type { ListTitleNames } from '../listTitles';
import type { ListTypeName } from '../listTypes';
import type { MyListsMessages } from '../myLists';

/**
 * User-facing text of <str-list-save>, <str-list-view> and <str-list-input>. Apps can
 * override any of it with the components' `messages` property (e.g. for translations).
 * It includes the words of the framework-free helpers (listTitles, loadMyLists).
 */
export interface ListMessages extends ListTitleNames, MyListsMessages {
  /** Save button, when the item is in none of the user's lists */
  save: string;
  /** Save button, when it's in at least one */
  saved: string;
  /** The item in posts' "⋯" menu */
  saveToList: string;
  /** Name of the user's bookmarks list (kind 10003), which has no title */
  bookmarks: string;
  /** A set without a title */
  untitled: string;
  /** While the user's lists load from relays */
  loading: string;
  /** While the signer hasn't given the user's pubkey yet (e.g. a remote signer, a prompt) */
  waitingForSigner: string;
  /** The signer didn't give the pubkey in time */
  signerNoAnswer: string;
  retry: string;
  noSigner: string;
  /** Number of items in a list */
  itemCount: (count: number) => string;
  newListPlaceholder: string;
  /** What a list holds, by its type */
  typeNames: Record<ListTypeName, string>;
  /** What a new list holds: the choice's label */
  listHolds: string;
  /** Opens the form that puts things on a list */
  addItems: string;
  addItem: string;
  /** What can be typed or pasted, by the list's type */
  pasteItem: Record<ListTypeName, string>;
  /** Puts one of the user's other lists on the list */
  addList: string;
  /** Shows what is on a list that is on the list, or hides it */
  openList: string;
  closeList: string;
  /** What was pasted is nothing a list can hold */
  notForList: string;
  rename: string;
  saveTitle: string;
  createList: string;
  creating: string;
  close: string;
  /** A list without items */
  emptyList: string;
  /** The signed-in user has no sets and nothing bookmarked */
  noLists: string;
  remove: string;
  deleteList: string;
  /** Asked before a list is deleted */
  confirmDelete: (title: string) => string;
  cancel: string;
  /** An item whose event wasn't found, or an id no field plugin names */
  unknownItem: (value: string) => string;
  /** Under the list field's lists: when they're saved to */
  fieldHint: string;
  /** Lists ticked, and what they'd save (the field `label` names) has neither page nor id */
  needsPage: (label: string) => string;
  /** A list next to another one with the same title: its type (`Liked (beer)`) */
  titleWithType: (title: string, type: string) => string;
  /** A new list the list field will create when the post is published */
  newListChoice: (title: string) => string;
  /** The list field's add button for a new list */
  addNewList: string;
  /** Loading, saving, creating or deleting failed */
  failed: (reason: string) => string;
}

export const DEFAULT_LIST_MESSAGES: ListMessages = {
  save: 'Save',
  saved: 'Saved',
  saveToList: 'Save to list',
  bookmarks: 'Bookmarks',
  untitled: 'Untitled list',
  loading: 'Loading your lists…',
  waitingForSigner: 'Waiting for your signer…',
  signerNoAnswer: "Your signer didn't answer. Check it for a pending request, then try again.",
  retry: 'Try again',
  noSigner: 'Sign in with a Nostr signer to use lists.',
  itemCount: (count) => (count === 1 ? '1 item' : `${count} items`),
  newListPlaceholder: 'New list',
  typeNames: {
    people: 'People',
    events: 'Events (a calendar)',
    calendars: 'Calendars',
    venues: 'Places',
    bookmarks: 'Bookmarks',
  },
  listHolds: 'What the list holds',
  addItems: '+ Add',
  addItem: 'Add',
  pasteItem: {
    people: 'Or paste a key (npub1…), an address, #topic',
    events: 'Paste an address (naddr1…), an id, a link, #topic',
    calendars: 'Paste an address (naddr1…), an id, a link, #topic',
    venues: 'Or paste an address, an id (osm:node:1), a link, #topic',
    bookmarks: 'Paste an address, an id, a link, #topic',
  },
  addList: 'Or one of your lists',
  openList: 'Open',
  closeList: 'Close',
  notForList: "This isn't an address, a key, an id, a link or a #topic",
  rename: 'Rename',
  saveTitle: 'Save',
  createList: 'Create',
  creating: 'Creating…',
  close: 'Close',
  emptyList: 'Nothing saved yet',
  noLists: 'No lists yet',
  remove: 'Remove',
  deleteList: 'Delete list',
  confirmDelete: (title) => `Delete the list "${title}"?`,
  cancel: 'Cancel',
  unknownItem: (value) => value,
  fieldHint: 'Saved to the lists you tick when you publish. Lists for its type come first.',
  needsPage: (label) =>
    `This ${label ? label.toLowerCase() : 'item'} has no page and no id yet: it's saved to these lists only if its page is created when you publish.`,
  titleWithType: (title, type) => `${title} (${type})`,
  newListChoice: (title) => `${title} (new)`,
  addNewList: 'Add',
  failed: (reason) => `Failed: ${reason}`,
};
