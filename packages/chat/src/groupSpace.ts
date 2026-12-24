/**
 * A chat's private space: what its members publish there, only they can read. Every end-to-end
 * encrypted conversation with members has one (`hasPrivateSpace`, #691)
 */

import type { Result } from '@stufftr/core/helpers/result';
import type { GenerationKeys } from '@stufftr/local/private';
import {
  addSpace,
  type GroupRows,
  type GroupStore,
  groupStore,
  type KeyRing,
  spaces,
} from '@stufftr/local/private';
import type { Chat } from './chat';
import { type GroupKeys, groupKeys, movedFrom } from './groupKeys';

export interface GroupSpace {
  store: GroupStore;
  keys: GroupKeys;
  /**
   * The id it is registered with on this device: the lasting one its keys carry
   * (`keys.spaceId()`) when the device sees that the space moved here, else the conversation's
   */
  id: () => string;
  /** Calls `listener` when `id` changes; returns the stop */
  onIdChange: (listener: () => void) => () => void;
  /** Makes the first keys (an admin; any member without admins), or asks for them */
  start: () => Promise<Result<unknown>>;
  stop: () => void;
}

/**
 * Whether a conversation may be the space `id` that another store holds now: only a move carries
 * it (`moveTo`), and a move hands on its ring, so this conversation's ring has the held space's
 * newest secret. A member of another conversation can't name someone's space as theirs (a
 * NIP-17 group's members all hand out keys) and replace it. One no store holds yet isn't free
 * either: `movedFrom` says whether it moved here.
 */
export function carriesKeysOf(id: string, store: GroupStore, ring: KeyRing): boolean {
  const held = spaces().find((space) => space.id === id);
  if (!held || held.store === store) return true;
  const theirs = held.keys?.ring() ?? [];
  const newest = theirs.reduce<KeyRing[number] | undefined>(
    (top, secret) => (top && top.generation >= secret.generation ? top : secret),
    undefined
  );
  return newest !== undefined && ring.some((secret) => secret.secret === newest.secret);
}

/**
 * Opens a chat's space, so composers offer it and views read it. `open` keeps its rows:
 * `evoluRows` of `@stufftr/local/evolu` syncs them between the members.
 */
export function groupSpace(
  chat: Chat,
  conversation: string,
  name: string,
  open: (keys: GenerationKeys) => GroupRows
): GroupSpace {
  const keys = groupKeys(chat, conversation);
  const store = groupStore({ name: conversation, keys, open });
  // Its lasting id: the same after the group moved to another conversation (#720)
  const register = (id: string) => ({ id, remove: addSpace({ id, name, store, keys }) });
  // Another conversation's id is taken only when the space moved from it (review on #705),
  // also when no store holds it yet: whoever is opened first proves nothing
  const lastingId = () => {
    const id = keys.spaceId();
    const ring = keys.ring();
    const moved =
      id !== conversation && movedFrom(chat, id, ring) && carriesKeysOf(id, store, ring);
    return moved ? id : conversation;
  };
  const listeners = new Set<() => void>();
  let registered = register(lastingId());
  // Opened before its keys came: they say which space it is (review 6482859972)
  const follow = () => {
    const id = lastingId();
    if (id === registered.id) return;
    const { remove } = registered;
    registered = register(id);
    remove();
    for (const listener of [...listeners]) listener();
  };
  const unfollow = keys.subscribe(follow);
  // The conversation it moved from may load after this one
  const unwatch = chat.subscribe((change) => {
    if (change.conversation !== conversation && change.conversation === keys.spaceId()) follow();
  });
  return {
    store,
    keys,
    id: () => registered.id,
    onIdChange: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start: async () => {
      if (keys.ring().length > 0) return { success: true, data: undefined };
      if (!keys.canRotate()) return keys.request();
      const made = await keys.rotate();
      // The space may have older keys, from before this device was in the chat
      return made.success ? keys.request() : made;
    },
    stop: () => {
      unfollow();
      unwatch();
      registered.remove();
      store.stop();
      keys.stop();
    },
  };
}
