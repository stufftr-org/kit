/**
 * @stufftr/cdn - list: NIP-51 bookmark lists (<str-list-save>, <str-list-view>).
 */

import '@stufftr/list/web';

// Bookmark lists (NIP-51): <str-list-save> and <str-list-view>, and the functions behind them
export {
  addToList,
  BOOKMARK_LISTS,
  CALENDAR_LISTS,
  createList,
  deleteList,
  fetchItemPages,
  fetchLists,
  fetchMyLists,
  hasItem,
  itemFor,
  itemsToSave,
  LIST_TYPES,
  type ListKind,
  listField,
  onListPublished,
  PEOPLE_LISTS,
  removeFromList,
  renameList,
  // The list field (uiPlugin "list"): what it saves after publishing
  saveToChoices,
  unsavable,
} from '@stufftr/list';
