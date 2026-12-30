/**
 * The channels this device shows, by community: when the user left one on another device, the
 * client only knows the community's id anymore, and the chat has to delete its channels.
 */

import type { RemovedFrom } from '@stufftr/chat';
import type { ConcordStorage } from './storage';

const KEY = 'stufftr:channels';

/** What is still known of a community a moderator removed the user from */
export type Removal = Omit<RemovedFrom, 'community'>;

interface Known {
  conversations: string[];
  /** Of these, the channels that were deleted. That is final, but the client learns it after a start */
  deleted?: string[];
  /** A moderator removed the user: its channels went, and this notice stays until they close it */
  removed?: Removal;
}

export interface KnownChannels {
  add: (community: string, conversations: readonly string[]) => void;
  /** The community's conversations this device has shown, also of channels that are gone */
  of: (community: string) => readonly string[];
  isDeleted: (community: string, conversation: string) => boolean;
  markDeleted: (community: string, conversation: string) => void;
  /** Forgets a community; with `removed` only that is known of it. Returns its conversations */
  forget: (community: string, removed?: Removal) => string[];
  /** The communities with conversations here that the user left */
  left: (isLeft: (community: string) => boolean) => string[];
  /** Those a moderator removed the user from */
  removals: () => RemovedFrom[];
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
    forget: (community, removed) => {
      const before = known.get(community);
      if (!before) return [];
      if (removed) known.set(community, { conversations: [], removed });
      else known.delete(community);
      save();
      return before.conversations;
    },
    left: (isLeft) =>
      [...known].flatMap(([id, { removed }]) => (!removed && isLeft(id) ? [id] : [])),
    removals: () =>
      [...known].flatMap(([community, { removed }]) =>
        removed ? [{ community, ...removed }] : []
      ),
  };
}
