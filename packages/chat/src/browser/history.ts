/** The history of every chat on the page: call `startChatHistory` once, at app start */

import { fail, type Result } from '@stufftr/core/helpers/result';
import { isUnder } from '@stufftr/core/helpers/stores';
import type { RegisteredStores, SettingsStore } from '@stufftr/local';
import {
  goesToDevices,
  localStorageSettings,
  onStoreChoicesChange,
  placesOf,
  registerStores,
} from '@stufftr/local';
import { knownPublicKey } from '@stufftr/signer';
import type { Chat } from '../chat';
import { type ChatManifests, chatManifests } from '../chatManifest';
import { CHAT_STORES, chatAt, chatRef } from '../chatStores';
import { type ChatHistory, chatHistory } from '../history';
import type { OpenRows } from '../historyLog';
import { hasPrivateSpace } from '../security';
import { type SharedReads, sharedReads } from '../sharedReads';
import type { ChatMessage } from '../types';

/** What it needs of `startEvolustrSync` (`@stufftr/local/evolustr`) */
export interface HistorySync {
  state: () => { state: string; action?: string };
  /** After `needsUserAction`: asks the signer or a passkey */
  unlock?: () => Promise<unknown>;
  /** Turns it on (the chat list offers it while it's off) */
  turnOn?: () => Promise<unknown>;
  subscribe: (listener: () => void) => () => void;
  settings: SettingsStore;
  /** Takes the device's copy of what an account synced off it */
  forget?: (pubkey: string) => Promise<void>;
}

export interface ChatHistoryOptions {
  /** Opens encrypted rows: `spaceRows` of `@stufftr/local/evolu`, loaded on first use */
  open: () => Promise<(...keys: Parameters<OpenRows>) => Awaited<ReturnType<OpenRows>>>;
  /** The user's own sync; they choose where their messages are kept (`CHAT_STORES`) */
  sync?: HistorySync;
}

interface Followed {
  chat: Chat;
  history: ChatHistory;
  reads: SharedReads;
  manifests: ChatManifests;
}

// Module state: the app's options, and the histories of the open chats by account
let options: ChatHistoryOptions | undefined;
const histories = new Map<string, Followed>();
const listeners = new Set<() => void>();

/** The key of the user's copy is on their devices, so they can read it there */
const hasOwnCopy = (): boolean => goesToDevices(chatRef('keys'));

/** The open chat of a conversation, of any of the accounts */
const openChatOf = (id: string) => [...histories.values()].find((h) => h.chat.conversation(id));

const isReadOnce = (id: string): boolean => {
  const chat = openChatOf(id)?.chat;
  const transport = chat?.conversation(id)?.transport;
  return !!chat?.transports.find((t) => t.id === transport)?.readOnce;
};

/** The group keeps a shared history, which an admin turned on */
const isShared = (id: string): boolean => !!openChatOf(id)?.history.shared(id)?.since;

const hasStorage = (id: string): boolean => {
  const chat = openChatOf(id)?.chat;
  const conversation = chat?.conversation(id);
  return !!chat && !!conversation && hasPrivateSpace(chat, conversation);
};

/** What the open chats know about the user's data */
const PAGE_STORES: RegisteredStores = {
  ...CHAT_STORES,
  applies: ({ path, data }) => {
    const id = chatAt(path);
    if (data === 'keys') return !id;
    return data !== 'messages' || !id || isReadOnce(id);
  },
  sharing: ({ path, data }) => {
    const id = chatAt(path);
    // For all chats at once, or one with a storage of its members
    if (data === 'readAt') return !id || hasStorage(id);
    return data === 'messages' && !!id && isShared(id);
  },
  shared: ({ path, data }) => {
    const id = chatAt(path);
    return data === 'messages' && !!id && isShared(id);
  },
  removeSynced: async ({ path, data }) => {
    if (data !== 'messages') return;
    for (const { chat, history } of histories.values()) {
      for (const { conversation } of await chat.list()) {
        const ref = chatRef('messages', conversation.id);
        if (isUnder(ref.path, path) && !goesToDevices(ref)) await history.dropOwn(conversation.id);
      }
    }
  },
};

const syncedSettings = ({ pubkey, transports }: Chat): SettingsStore | undefined => {
  const sync = options?.sync;
  // Sync is the page signer's account's
  if (sync?.state().state !== 'ready' || knownPublicKey() !== pubkey) return undefined;
  return hasOwnCopy() && transports.some((t) => t.readOnce) ? sync.settings : undefined;
};

const updateOwn = ({ chat, history }: Followed): void => {
  // While signed out the copy stays open: signing out moves the chats there
  if (options?.sync?.state().state === 'signedOut' || knownPublicKey() !== chat.pubkey) return;
  void history.setOwn(syncedSettings(chat)).catch(() => undefined);
};

const told = (): void => {
  for (const listener of listeners) listener();
};

export function startChatHistory(given: ChatHistoryOptions): void {
  const isFirst = !options;
  options = given;
  if (isFirst) {
    registerStores(PAGE_STORES);
    onStoreChoicesChange(() => {
      for (const entry of histories.values()) {
        updateOwn(entry);
        entry.history.update();
        entry.reads.update();
      }
    });
    given.sync?.subscribe(() => {
      for (const entry of histories.values()) updateOwn(entry);
      told();
    });
  }
}

/** The user's sync may bring this browser's keys back: it's on for chats and not given up */
const mayRestore = (): boolean => {
  const sync = options?.sync;
  const state = sync?.state().state ?? 'off';
  return !!sync && hasOwnCopy() && !['off', 'signedOut', 'error'].includes(state);
};

/** How long a chat waits for the user's sync before it makes keys of its own (ms) */
const RESTORE_WAIT_MS = 20_000;

/**
 * Keeps the history of a chat that opened; returns the function that stops. `onRestored` is called
 * once what the user's sync had is back (keys included), or there's nothing to wait for.
 */
export function followHistory(chat: Chat, onRestored: () => void = () => {}): () => void {
  let done = false;
  let expired = false;
  const restored = () => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    onRestored();
  };
  // While the sync waits for the user (unlock, a passkey), its keys may still come: keep waiting
  const giveUp = () => {
    if (expired && !askingUser(chat.pubkey)) restored();
  };
  const timer = setTimeout(() => {
    expired = true;
    giveUp();
  }, RESTORE_WAIT_MS);
  const unlisten = onHistorySync(giveUp);
  if (!options || !mayRestore()) restored();
  if (!options) {
    unlisten();
    return () => {};
  }
  const { open } = options;
  const shared = {
    open: async (keys: Parameters<OpenRows>[0]) => (await open())(keys),
    settings: localStorageSettings(),
  };
  const history = chatHistory(chat, {
    ...shared,
    places: (id) => placesOf(chatRef('messages', id)),
    onRestored: restored,
  });
  const reads = sharedReads(chat, {
    ...shared,
    places: (id) => placesOf(chatRef('readAt', id)),
    onChange: told,
  });
  const manifests = chatManifests(chat, { ...shared, onChange: told });
  const entry = { chat, history, reads, manifests };
  histories.set(chat.pubkey, entry);
  updateOwn(entry);
  return () => {
    clearTimeout(timer);
    unlisten();
    history.stop();
    reads.stop();
    manifests.stop();
    if (histories.get(chat.pubkey) === entry) histories.delete(chat.pubkey);
  };
}

const WAITING = new Set(['needsUserAction', 'vaultChanged', 'error']);

/** The user's sync is on for chats and asks the user something (not failed: that may never end) */
const askingUser = (pubkey: string): boolean =>
  ['needsUserAction', 'vaultChanged'].includes(waitingSync(pubkey)?.state().state ?? '');

/** The user's sync, when it has their copy of the chats */
export const historySync = (pubkey: string): HistorySync | undefined => {
  const sync = options?.sync;
  return sync && hasOwnCopy() && knownPublicKey() === pubkey ? sync : undefined;
};

/** The user's sync while it waits for them: until then, the chats it keeps can't come back */
export const waitingSync = (pubkey: string): HistorySync | undefined => {
  const sync = historySync(pubkey);
  return sync && WAITING.has(sync.state().state) ? sync : undefined;
};

/** The app's sync while it's off: the chat list may offer to turn it on */
export const offerableSync = (pubkey: string): HistorySync | undefined => {
  const sync = options?.sync;
  const off = sync?.state().state === 'off' && knownPublicKey() === pubkey;
  return off && sync.turnOn ? sync : undefined;
};

/**
 * Calls `listener` when the user's sync changes, what others say they read (`readersOf`) or a
 * group's manifest (`chatManifestsOf`); also before `startChatHistory`
 */
export const onHistorySync = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The app's synced settings when `startChatHistory` got `sync`, otherwise localStorage */
export const chatSettingsStore = (): SettingsStore =>
  options?.sync?.settings ?? localStorageSettings();

/** Opens a group's encrypted rows (`ChatHistoryOptions.open`), when the app gave it */
export const groupRows = (): ChatHistoryOptions['open'] | undefined => options?.open;

/** The history of an account's open chat, if the app keeps one */
export const historyOf = (pubkey: string): ChatHistory | undefined =>
  histories.get(pubkey)?.history;

/** Who read an own message, as far as they share it and the user chose to see it */
export const readersOf = (pubkey: string, message: ChatMessage): string[] =>
  histories.get(pubkey)?.reads.readers(message) ?? [];

/** The manifests of an account's groups (#868), if the app keeps their storage (`startChatHistory`) */
export const chatManifestsOf = (pubkey: string): ChatManifests | undefined =>
  histories.get(pubkey)?.manifests;

/** Whether signing out can move the account's chats to the user's sync */
export const canSaveChat = (pubkey: string): boolean => historyOf(pubkey)?.isOwn() ?? false;

/** The account's open chats with messages that can be read once, and whether all of them sync */
export async function onceChats(pubkey: string): Promise<{ count: number; allSync: boolean }> {
  const list = (await histories.get(pubkey)?.chat.list()) ?? [];
  const ids = list.map(({ conversation }) => conversation.id).filter(isReadOnce);
  const allSync = ids.length > 0 && ids.every((id) => goesToDevices(chatRef('messages', id)));
  return { count: ids.length, allSync };
}

/** The account leaves nothing on this device: also not the copy of what it synced */
export const forgetSyncCopy = async (pubkey: string): Promise<void> => {
  await options?.sync?.forget?.(pubkey);
};

export const signOutHistory = async (pubkey: string): Promise<Result<unknown>> =>
  (await historyOf(pubkey)?.signOut()) ?? fail('Your chats are only in this browser');
