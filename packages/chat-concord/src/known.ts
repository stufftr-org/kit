/**
 * The channels this device shows, by community: when the user left one on another device, the
 * client only knows the community's id anymore, and the chat has to delete its channels.
 */

import type { ConcordStorage } from './storage';

const KEY = 'stufftr:channels';

interface Known {
  conversations: string[];
  /** The user was removed: what is on the device stays until they delete it */
  removed?: boolean;
}

export interface KnownChannels {
  add: (community: string, conversations: readonly string[]) => void;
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
    add: (community, conversations) => {
      const before = known.get(community);
      const all = [...new Set([...(before?.conversations ?? []), ...conversations])];
      if (before && !before.removed && all.length === before.conversations.length) return;
      known.set(community, { conversations: all });
      save();
    },
    remove: (community) => {
      const conversations = known.get(community)?.conversations ?? [];
      known.set(community, { conversations, removed: true });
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
