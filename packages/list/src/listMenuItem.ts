/**
 * "Save to list" in posts' "⋯" menu (#974): `<str-list-save>`'s lists for the post itself. Not for a
 * private post, as anyone can read a list; the element loads when it's opened
 */

import { type Action, registerAction } from '@stufftr/plugins/actions';
import { knownPublicKey } from '@stufftr/signer';
import { hasItem, itemForEvent } from './core';
import { fetchLists } from './lists';
import { DEFAULT_LIST_MESSAGES } from './web/listMessages';

/** "Saved" when one of the reader's lists has the post; nobody is asked to sign in for it */
const savedNote: NonNullable<Action['note']> = async (event) => {
  const pubkey = knownPublicKey();
  const item = itemForEvent(event);
  if (!pubkey || !item) return undefined;
  const lists = await fetchLists(pubkey);
  return lists.some((list) => hasItem(list, item)) ? DEFAULT_LIST_MESSAGES.saved : undefined;
};

registerAction({
  place: 'event-menu',
  id: 'save-to-list',
  label: DEFAULT_LIST_MESSAGES.saveToList,
  tagName: 'str-list-save',
  attributes: { panel: '' },
  publicOnly: true,
  note: savedNote,
  load: () => import('./web/listSave'),
});
