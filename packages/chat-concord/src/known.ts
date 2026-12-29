/**
 * The channels this device shows, by community: when the user left one on another device, the
 * client only knows the community's id anymore, and the chat has to delete its channels.
 */

import type { ConcordStorage } from './storage';

const KEY = 'stufftr:channels';

interface Known {
  conversations: string[];
  /** Of these, the channels that were deleted. That is final, but the client learns it after a start */
  deleted?: string[];
  /** The user was removed: what is on the device stays until they delete it */
  removed?: boolean;
}

export interface KnownChannels {
  add: (community: string, conversations: readonly string[]) => void;
  /** The community's conversations this device has shown, also of channels that are gone */
  of: (community: string) => readonly string[];
  isDeleted: (community: string, conversation: string) => boolean;
  markDeleted: (community: string, conversation: string) => void;
  /** The conversations of a community the user was removed from */
  remove: (community: string) => string[];
  /** Forgets the communities the user left; returns their conversations */
  left: (isLeft: (community: string) => boolean) => string[];
}

export async function knownChannels(storage: ConcordStorage): Promise<KnownChannels> {
  const kept = await storage.getItem(KEY);
  const known = new Map(Object.entries(JSON.parse(kept ?? '{}') as Record<string, Known>));
  let writing: Promise<unknown> = Promise.resolve();
  const save = (): void => {
    const value = JSON.stringify(Object.fromEntries(known));
    writing = writing.then(() => storage.setItem(KEY, value)).catch(() => undefined);
  };
  return {
    of: (community) => known.get(community)?.conversations ?? [],
    isDeleted: (community, id) => known.get(community)?.deleted?.includes(id) ?? false,
    markDeleted: (community, id) => {
      const before = known.get(community);
      if (!before || before.deleted?.includes(id)) return;
      known.set(community, { ...before, deleted: [...(before.deleted ?? []), id] });
      save();
    },
    add: (community, conversations) => {
      if (conversations.length === 0) return;
      const before = known.get(community);
      const all = [...new Set([...(before?.conversations ?? []), ...conversations])];
      if (before && !before.removed && all.length === before.conversations.length) return;
      const deleted = before?.deleted;
      known.set(community, { conversations: all, ...(deleted ? { deleted } : {}) });
      save();
    },
    remove: (community) => {
      const before = known.get(community);
      const conversations = before?.conversations ?? [];
      known.set(community, { ...before, conversations, removed: true });
      save();
      return conversations;
    },
    left: (isLeft) => {
      const gone = [...known].filter(([id, { removed }]) => !removed && isLeft(id));
      for (const [id] of gone) known.delete(id);
      if (gone.length > 0) save();
      return gone.flatMap(([, { conversations }]) => conversations);
    },
  };
}
