/** The history of every chat on the page: call `startChatHistory` once, at app start */

import { fail, type Result } from '@stufftr/core/helpers/result';
import type { SettingsStore } from '@stufftr/local';
import { localStorageSettings } from '@stufftr/local';
import { knownPublicKey } from '@stufftr/signer';
import type { Chat } from '../chat';
import { type ChatHistory, chatHistory } from '../history';
import type { OpenRows } from '../historyLog';

/** What it needs of `startEvolustrSync` (`@stufftr/local/evolustr`) */
export interface HistorySync {
  state: () => { state: string; action?: string };
  /** After `needsUserAction`: asks the signer or a passkey */
  unlock?: () => Promise<unknown>;
  /** Turns it on (the chat list offers it while it's off) */
  turnOn?: () => Promise<unknown>;
  parts: () => ReadonlyArray<{ name: string; on: boolean }>;
  subscribe: (listener: () => void) => () => void;
  settings: SettingsStore;
  /** Takes the device's copy of what an account synced off it */
  forget?: (pubkey: string) => Promise<void>;
}

export interface ChatHistoryOptions {
  /** Opens encrypted rows: `spaceRows` of `@stufftr/local/evolu`, loaded on first use */
  open: () => Promise<(...keys: Parameters<OpenRows>) => Awaited<ReturnType<OpenRows>>>;
  /** The user's own sync; one of its parts is `chatHistoryPart()` */
  sync?: HistorySync;
  /** That part's name; default `chats` */
  part?: string;
}

// Module state: the app's options, and the histories of the open chats by account
let options: ChatHistoryOptions | undefined;
const histories = new Map<string, { chat: Chat; history: ChatHistory }>();
const listeners = new Set<() => void>();

const syncedSettings = (pubkey: string): SettingsStore | undefined => {
  const sync = options?.sync;
  // Sync is the page signer's account's
  if (sync?.state().state !== 'ready' || knownPublicKey() !== pubkey) return undefined;
  return sync.parts().some((p) => p.name === (options?.part ?? 'chats') && p.on)
    ? sync.settings
    : undefined;
};

const updateOwn = ({ chat, history }: { chat: Chat; history: ChatHistory }): void => {
  // While signed out the copy stays open: signing out moves the chats there
  if (options?.sync?.state().state === 'signedOut' || knownPublicKey() !== chat.pubkey) return;
  void history.setOwn(syncedSettings(chat.pubkey)).catch(() => undefined);
};

export function startChatHistory(given: ChatHistoryOptions): void {
  const isFirst = !options;
  options = given;
  if (isFirst) {
    given.sync?.subscribe(() => {
      for (const entry of histories.values()) updateOwn(entry);
      for (const listener of listeners) listener();
    });
  }
}

/** The user's sync may bring this browser's keys back: it's on for chats and not given up */
const mayRestore = (): boolean => {
  const sync = options?.sync;
  const state = sync?.state().state ?? 'off';
  const isOn = sync?.parts().some((p) => p.name === (options?.part ?? 'chats') && p.on);
  return !!isOn && !['off', 'signedOut', 'error'].includes(state);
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
  const history = chatHistory(chat, {
    open: async (keys) => (await open())(keys),
    settings: localStorageSettings(),
    onRestored: restored,
  });
  const entry = { chat, history };
  histories.set(chat.pubkey, entry);
  updateOwn(entry);
  return () => {
    clearTimeout(timer);
    unlisten();
    history.stop();
    if (histories.get(chat.pubkey) === entry) histories.delete(chat.pubkey);
  };
}

const WAITING = new Set(['needsUserAction', 'vaultChanged', 'error']);

/** The user's sync is on for chats and asks the user something (not failed: that may never end) */
const askingUser = (pubkey: string): boolean =>
  ['needsUserAction', 'vaultChanged'].includes(waitingSync(pubkey)?.state().state ?? '');

/** The user's sync, when it keeps their chats (its chats part is on) */
export const historySync = (pubkey: string): HistorySync | undefined => {
  const sync = options?.sync;
  const isOn = sync?.parts().some((p) => p.name === (options?.part ?? 'chats') && p.on);
  return sync && isOn && knownPublicKey() === pubkey ? sync : undefined;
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

/** Calls `listener` when the user's sync changes; also before `startChatHistory` */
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

/** Whether signing out can move the account's chats to the user's sync */
export const canSaveChat = (pubkey: string): boolean => historyOf(pubkey)?.isOwn() ?? false;

/** The account leaves nothing on this device: also not the copy of what it synced */
export const forgetSyncCopy = async (pubkey: string): Promise<void> => {
  await options?.sync?.forget?.(pubkey);
};

export const signOutHistory = async (pubkey: string): Promise<Result<unknown>> =>
  (await historyOf(pubkey)?.signOut()) ?? fail('Your chats are only in this browser');
