/**
 * One chat per account, shared by everything on the page: its elements, notifications, an app's
 * own code. Messages are kept in IndexedDB, settings in localStorage.
 */

import type { Result } from '@stufftr/core/helpers/result';
import { NOBODY_PUBKEY } from '@stufftr/core/nostr/event';
import { registerBackupPart } from '@stufftr/local';
import { addKeptData, browserOutbox, indexedDbUsage } from '@stufftr/local/browser';
import { getPublicKey, knownPublicKey, onKnownPublicKeyChange } from '@stufftr/signer';
import { type Chat, createChat } from '../chat';
import { muteList } from '../muteList';
import { nip17Transport } from '../transports/nip17';
import { nip28Transport } from '../transports/nip28';
import { nip29Transport } from '../transports/nip29';
import type { ChatSigner, ChatTransport } from '../types';
import { loadChats, savedChats } from './backup';
import { closeGroupSpaces } from './groupSpaces';
import {
  chatSettingsStore,
  followHistory,
  forgetSyncCopy,
  onceChats,
  signOutHistory,
} from './history';
import { indexedDbChatStore } from './indexedDbStore';
import { browserChatSigner } from './signer';
import { followConnection, removeWaitingFiles } from './waitingFiles';

type LoadTransport = () => ChatTransport | Promise<ChatTransport>;

// Module state: what the page's chats are made of, and the chats
const loaders = new Map<string, LoadTransport>([
  ['nip17', nip17Transport],
  ['nip28', nip28Transport],
  ['nip29', nip29Transport],
]);
const chats = new Map<string, Promise<Chat>>();
const saving = new Map<string, Promise<Result<unknown>>>();
let guest: Promise<Chat> | undefined;
let listed = false;

/** The account's chat for its backup file: open already, or the signed-in user's */
async function openFor(pubkey: string): Promise<Chat> {
  const open = chats.get(pubkey) ?? (knownPublicKey() === pubkey ? pageChat() : undefined);
  const chat = await open;
  if (chat?.pubkey !== pubkey) throw new Error('The chats of this account are not open');
  return chat;
}

/** "On this device" lists the chats and files waiting to be sent, with their size (#604), and its backup file has them (#852) */
function listKeptData(): void {
  if (listed) return;
  listed = true;
  addKeptData({
    id: 'chats',
    label: 'Chats (messages)',
    usage: () => indexedDbUsage(['stufftr-chat:'], ['messages']),
  });
  addKeptData({
    id: 'chatFiles',
    label: 'Files waiting to be sent',
    usage: () => indexedDbUsage(['stufftr-chat-files']),
  });
  registerBackupPart({
    id: 'chats',
    label: 'Chats',
    save: async (pubkey) => savedChats(await openFor(pubkey)),
    restore: async (pubkey, data) => loadChats(await openFor(pubkey), data),
  });
}

/**
 * Adds a transport to the chats made from now on (or replaces it, e.g. with other relays). It's
 * loaded with the first chat; when that fails (offline), chats work without it.
 */
export function addChatTransport(id: string, load: LoadTransport): void {
  loaders.set(id, load);
}

const transports = async (): Promise<ChatTransport[]> => {
  const loaded = await Promise.allSettled([...loaders.values()].map(async (load) => load()));
  return loaded.flatMap((t) => (t.status === 'fulfilled' ? [t.value] : []));
};

/**
 * Removes an account's chats from this browser: messages, drafts, waiting files and keys. Where it
 * was one of the account's devices (Marmot), it leaves.
 */
export async function forgetChat(pubkey: string): Promise<void> {
  const open = await chats.get(pubkey)?.catch(() => undefined);
  await open?.forget();
  await closeChat(pubkey);
  await removeWaitingFiles(pubkey);
  await forgetSyncCopy(pubkey);
}

/**
 * After signing out: moves the account's chats, with this browser's keys, to the user's own sync
 * (`canSaveChat`), and removes them here. The next sign-in brings them back. When it fails, they
 * stay in this browser.
 */
export function saveChat(pubkey: string): Promise<Result<unknown>> {
  const save = async (): Promise<Result<unknown>> => {
    const saved = await signOutHistory(pubkey);
    await closeChat(pubkey);
    if (saved.success) await Promise.all([removeWaitingFiles(pubkey), forgetSyncCopy(pubkey)]);
    return saved;
  };
  const started = saving.get(pubkey) ?? save().finally(() => saving.delete(pubkey));
  saving.set(pubkey, started);
  return started;
}

/** The account's chat; `signer` answers for it (`Accounts.signer`) */
export function accountChat(pubkey: string, signer: ChatSigner): Promise<Chat> {
  const open = chats.get(pubkey);
  if (open) return open;
  listKeptData();
  // Signed in again while the chats were still being saved
  const started = Promise.resolve(saving.get(pubkey))
    .then(transports)
    .then(async (all) => {
      let restored = () => {};
      const ready = new Promise<void>((resolve) => {
        restored = resolve;
      });
      const chat = await createChat({
        signer,
        transports: all,
        store: indexedDbChatStore(pubkey),
        settings: chatSettingsStore(),
        outbox: browserOutbox(),
        muteList: muteList(signer),
        ready,
      });
      const unfollow = followConnection(chat);
      const stops = [unfollow];
      const opened: Chat = {
        ...chat,
        stop: () => {
          for (const stop of stops.splice(0)) stop();
          closeGroupSpaces(opened);
          chat.stop();
        },
      };
      stops.push(followHistory(opened, restored));
      return opened;
    });
  chats.set(pubkey, started);
  started.catch(() => chats.delete(pubkey));
  return started;
}

/** Stops an account's chat, e.g. when it's removed from this device */
export async function closeChat(pubkey: string): Promise<void> {
  const open = chats.get(pubkey);
  chats.delete(pubkey);
  (await open?.catch(() => undefined))?.stop();
}

// Module state: the chat an app with several accounts shows, once it says which (`setPageChat`)
let shown: { chat: Chat | undefined } | undefined;
const shownListeners = new Set<() => void>();

/**
 * Says whose chats this page shows, for every element without a `chat` of its own (`StrChat` and
 * the menu of a manifest too): an app's active account (`accountChat`), undefined while it has
 * none. Without it, they show the chat of whoever is signed in with the page's signer
 */
export function setPageChat(chat: Chat | undefined): void {
  if (shown && shown.chat === chat) return;
  shown = { chat };
  for (const listener of [...shownListeners]) listener();
}

/** Whether the app says whose chats are shown, and which */
export const shownPageChat = (): { chat: Chat | undefined } | undefined => shown;

/** Calls `listener` when the app shows another account's chat; returns the stop */
export function onPageChatChange(listener: () => void): () => void {
  shownListeners.add(listener);
  return () => shownListeners.delete(listener);
}

/** Asks about messages that would be lost; other chats come again from the relays */
async function signedOut(pubkey: string): Promise<void> {
  if ((await onceChats(pubkey)).count === 0) return closeChat(pubkey);
  const { leaveChat } = await import('./leaving');
  await leaveChat(pubkey);
}

/**
 * The chat the app shows (`setPageChat`), else of whoever is signed in with the page's signer,
 * until they sign out; rejects when no one is
 */
export async function pageChat(): Promise<Chat> {
  if (shown?.chat) return shown.chat;
  if (shown) throw new Error('Sign in first');
  const pubkey = await getPublicKey();
  if (!chats.has(pubkey)) {
    const unfollow = onKnownPublicKeyChange((now) => {
      if (now) return;
      unfollow();
      void signedOut(pubkey);
    });
  }
  const signer = browserChatSigner();
  return accountChat(pubkey, {
    ...signer,
    // The page's signer may switch accounts: this chat stays the first one's
    getPublicKey: async () => pubkey,
    signEvent: async (event) => {
      const signed = await signer.signEvent(event);
      if (signed.pubkey !== pubkey) throw new Error('Another account is signed in now');
      return signed;
    },
  });
}

const signInFirst = () => Promise.reject(new Error('Sign in first'));

/** For reading public chats without signing in */
export function guestChat(): Promise<Chat> {
  guest ??= createChat({
    signer: {
      getPublicKey: async () => NOBODY_PUBKEY,
      signEvent: signInFirst,
      nip44: { encrypt: signInFirst, decrypt: signInFirst },
    },
    transports: [nip28Transport(), nip29Transport()],
  });
  return guest;
}

export const isGuest = (chat: Chat): boolean => /^0+$/.test(chat.pubkey);
