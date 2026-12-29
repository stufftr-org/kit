/**
 * Where messages that can be read once (Marmot) are kept besides this browser: in a history the
 * group shares (an admin's choice), and in the user's own sync (the user's).
 */

import { fail, type Result } from '@stufftr/core/helpers/result';
import type { StoreChoice } from '@stufftr/core/helpers/stores';
import type { SettingsStore } from '@stufftr/local';
import type { Chat } from './chat';
import { type GroupKeys, groupKeys } from './groupKeys';
import type { OpenRows } from './historyLog';
import { type OwnHistory, ownHistory } from './ownHistory';
import { type SharedHistory, sharedHistory } from './sharedHistory';

export interface HistoryOptions {
  open: OpenRows;
  /** Settings on this device, for its key */
  settings: SettingsStore;
  /**
   * Where the user keeps a chat's messages: `private` their own copy (`setOwn`), `community` the
   * group's history. Default: in both, where they are on
   */
  places?: (conversation: string) => StoreChoice;
  /** Shorter in tests */
  claimWaitMs?: number;
  /** The user's own copy was read once, keys taken over included */
  onRestored?: () => void;
}

export interface ChatHistory {
  /** The chat's shared history: on since then (s), and whether the user may change it */
  shared: (conversation: string) => { since?: number; canChange: boolean } | undefined;
  setShared: (conversation: string, on: boolean) => Promise<Result<void>>;
  /** Whether the user has a copy in their own sync, for the chats they keep there and signing out */
  isOwn: () => boolean;
  /** Starts (or stops) keeping the user's copy: settings that sync between their devices */
  setOwn: (settings: SettingsStore | undefined) => Promise<void>;
  /** Takes a chat's messages out of the user's copy */
  dropOwn: (conversation: string) => Promise<void>;
  /** The user keeps messages elsewhere now (`places`) */
  update: () => void;
  /**
   * The user signed out: moves the chats and this browser's keys to their sync. When that fails,
   * everything stays here.
   */
  signOut: () => Promise<Result<unknown>>;
  stop: () => void;
}

const BOTH: StoreChoice = { write: ['private', 'community'], read: ['private', 'community'] };

interface Group {
  keys: GroupKeys;
  history?: SharedHistory;
}

export function chatHistory(chat: Chat, options: HistoryOptions): ChatHistory {
  const groups = new Map<string, Group>();
  let own: OwnHistory | undefined;
  let ownSettings: SettingsStore | undefined;
  /** This browser asked the account's other devices for their chats: they come with a history */
  let asked = false;
  let stopped = false;

  const places = options.places ?? (() => BOTH);

  const readOnce = (id: string): boolean => {
    const transport = chat.conversation(id)?.transport;
    return chat.transports.find((t) => t.id === transport)?.readOnce ?? false;
  };

  const follow = async (id: string): Promise<void> => {
    const group: Group = groups.get(id) ?? { keys: groupKeys(chat, id) };
    if (!groups.has(id)) {
      groups.set(id, group);
      group.keys.subscribe(update);
      if (asked && group.keys.ring().length === 0) await group.keys.request();
    }
    if (!group.keys.history()) return;
    group.history ??= sharedHistory(chat, id, group.keys, {
      ...options,
      places: () => places(id),
      onChange: update,
    });
    await group.history.update();
  };

  const run = async (): Promise<void> => {
    asked ||= (await chat.devices?.state())?.code !== undefined;
    const ids = (await chat.list()).map((c) => c.conversation.id).filter(readOnce);
    for (const [id, group] of [...groups]) {
      if (ids.includes(id)) continue;
      // The user left it
      groups.delete(id);
      group.history?.stop();
      group.keys.stop();
      await own?.drop(id);
    }
    for (const id of ids) await follow(id);
    if (!own) return;
    await own.update();
    options.onRestored?.();
  };

  // One after another; changes meanwhile are one more run
  let working: Promise<void> = Promise.resolve();
  let isWaiting = false;
  const update = (): void => {
    if (isWaiting || stopped) return;
    isWaiting = true;
    working = working
      .then(() => {
        isWaiting = false;
        return stopped ? undefined : run();
      })
      // Offline, or a refused signature: tried again with the next change
      .catch(() => undefined);
  };
  const unsubscribe = chat.subscribe(update);
  update();

  const stop = (): void => {
    stopped = true;
    unsubscribe();
    own?.stop();
    for (const { history, keys } of groups.values()) {
      history?.stop();
      keys.stop();
    }
    groups.clear();
  };

  return {
    shared: (id) => {
      const keys = groups.get(id)?.keys;
      const since = keys?.history();
      return keys && { ...(since ? { since } : {}), canChange: keys.canRotate() };
    },
    setShared: async (id, on) =>
      (await groups.get(id)?.keys.setHistory(on)) ?? fail("This chat can't share a history"),
    isOwn: () => own !== undefined,
    setOwn: async (settings) => {
      if (settings === ownSettings) return;
      ownSettings = settings;
      own?.stop();
      own = undefined;
      if (!settings) return;
      const started = await ownHistory(chat, {
        ...options,
        settings,
        readOnce,
        places,
        onChange: update,
      });
      if (ownSettings !== settings || stopped) return started.stop();
      own = started;
      update();
    },
    dropOwn: async (id) => {
      await working;
      await own?.drop(id);
    },
    update,
    signOut: async () => {
      const to = own;
      if (!to) return fail('Your chats are only in this browser');
      // What is left to keep
      await working;
      await run().catch(() => undefined);
      stopped = true;
      const left = await chat.forget(to.save);
      stop();
      return left;
    },
    stop,
  };
}
