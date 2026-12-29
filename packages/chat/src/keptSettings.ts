/**
 * The settings of an account's chats while they're open: reads and changes one after another, and
 * follows the user's other devices. What only grows (up to where they read, what they deleted for
 * themselves) doesn't shrink when an older copy arrives: it is remembered and written back.
 */

import type { SettingsStore } from '@stufftr/local';
import type { ChatDrafts } from './drafts';
import {
  type ChatSettings,
  chatSettings,
  nicknames,
  setNickname,
  updateChatSettings,
  withMarks,
} from './settings';

export interface KeptChatSettings {
  read: (conversation: string) => Promise<ChatSettings>;
  configure: (conversation: string, change: ChatSettings) => Promise<void>;
  nicknames: () => Readonly<Record<string, string>>;
  setNickname: (target: string, name: string) => Promise<void>;
  stop: () => void;
}

export interface KeptSettingsOptions {
  store: SettingsStore;
  pubkey: string;
  drafts: ChatDrafts;
  /** A chat's settings changed, or (undefined) any of them */
  changed: (conversation?: string) => void;
}

export async function keptSettings(options: KeptSettingsOptions): Promise<KeptChatSettings> {
  const { store, pubkey, drafts, changed } = options;
  /** By conversation, as read or written last here */
  const known = new Map<string, ChatSettings>();
  let names = await nicknames(store, pubkey);
  // One after another: each change reads the settings first
  let working: Promise<unknown> = Promise.resolve();
  let writing = 0;
  let waits = false;

  const read = async (id: string): Promise<ChatSettings> => {
    const now = withMarks(await chatSettings(store, pubkey, id), known.get(id));
    known.set(id, now);
    return now;
  };
  /** While a write runs, a change heard from the store (maybe of another device) waits */
  const write = async <T>(run: () => Promise<T>): Promise<T> => {
    writing += 1;
    try {
      return await run();
    } finally {
      writing -= 1;
      if (writing === 0 && waits) {
        waits = false;
        void follow();
      }
    }
  };
  const change = (id: string, next: ChatSettings): Promise<void> => {
    const done = working.then(() =>
      write(async () => {
        const kept = await updateChatSettings(store, pubkey, id, withMarks(next, known.get(id)));
        known.set(id, kept);
      })
    );
    working = done.catch(() => undefined);
    return done;
  };
  /** An older copy came: what it lacks is written again. None at all: they're not kept here now */
  const writeBack = async (): Promise<void> => {
    for (const [id, marks] of [...known]) {
      const stored = await chatSettings(store, pubkey, id);
      if (Object.keys(stored).length === 0) continue;
      if (JSON.stringify(withMarks(stored, marks)) !== JSON.stringify(stored)) await change(id, {});
    }
  };
  async function follow(): Promise<void> {
    names = await nicknames(store, pubkey);
    changed();
    await writeBack();
  }

  const stops = [
    drafts.subscribe(changed),
    store.subscribe(() => {
      if (writing === 0) void follow();
      else waits = true;
    }),
  ];
  return {
    read: async (id) => drafts.read(id, await read(id)),
    configure: async (id, next) => {
      await write(async () => change(id, await drafts.write(id, next)));
      changed(id);
    },
    nicknames: () => names,
    setNickname: async (target, name) => {
      names = await write(() => setNickname(store, pubkey, target, name));
      changed();
    },
    stop: () => {
      for (const stop of stops) stop();
    },
  };
}
