/**
 * Per-chat settings: the read marker, muted, pinned, the draft, and the user's default transport.
 * They live in a `SettingsStore` (`@stufftr/local`): on the device, or synced between the
 * user's devices with evolustr (`chatSyncPart`).
 */

import { isObject } from '@stufftr/core/helpers/json';
import type { SettingsStore, SettingValue, SyncPart } from '@stufftr/local';
import type { TransportId } from './types';

export const CHAT_PREFIX = 'chat:';

/** A photo or file of a draft: the list syncs, the file itself stays on the device it was added on */
export interface DraftFile {
  key: string;
  name: string;
  type: string;
}

/** What the user chose for a thread, by the id of its first message */
export interface ThreadSettings {
  /** Joined or left with the menu, and when (s) */
  joined?: boolean;
  at?: number;
  /** Its replies don't notify; the user stays in it */
  muted?: boolean;
  /** Replies up to this time are read (s) */
  readAt?: number;
  draft?: string;
  draftFiles?: DraftFile[];
}

export interface ChatSettings {
  /** Messages up to this time are read (s) */
  readAt?: number;
  /** The user marked it as unread; reading it ends that */
  unread?: boolean;
  muted?: boolean;
  /** Muted until this time (unix seconds); past this time notifications resume */
  mutedUntil?: number;
  pinned?: boolean;
  archived?: boolean;
  /** Personal name for this chat, shown only to this user (synced across their devices) */
  title?: string;
  draft?: string;
  /** The draft's photos and files */
  draftFiles?: DraftFile[];
  /** When `draft` was last changed here (ms), so another device sees that it changed */
  draftAt?: number;
  /** Message IDs deleted for this user only (synced across their devices) */
  hiddenMessages?: string[];
  /** Message IDs pinned in this chat by this user (synced across their devices) */
  pinnedMessages?: string[];
  /** Messages the user sends here disappear this long after (s), where each message says it */
  disappearAfter?: number;
  /** In the list: a community's channels, or a channel's threads, are hidden */
  folded?: boolean;
  /** The user chose a less secure transport here, knowing it, or closed the offer of a better one */
  acceptedDowngrade?: boolean;
  /** A change of it names only what is new: the other threads, and their other settings, stay */
  threads?: Record<string, ThreadSettings>;
}

const settingName = (pubkey: string, conversation: string): string =>
  `${CHAT_PREFIX}${pubkey}:${conversation}`;
const defaultName = (pubkey: string): string => `${CHAT_PREFIX}${pubkey}:default-transport`;
const nicknamesName = (pubkey: string): string => `${CHAT_PREFIX}${pubkey}:nicknames`;

const isSettings = (value: SettingValue | undefined): value is { [key: string]: SettingValue } =>
  isObject(value);

/** Preset timed-mute durations (s): 1 hour, 8 hours, 1 week */
export const MUTE_CHOICES = [60 * 60, 8 * 60 * 60, 7 * 24 * 60 * 60] as const;

/** Whether notifications for this chat are muted right now */
export const isMuted = (settings: ChatSettings, at = Math.floor(Date.now() / 1000)): boolean =>
  settings.muted === true || (typeof settings.mutedUntil === 'number' && settings.mutedUntil > at);

/** Adds message IDs to the hidden list without duplicates */
export const hideMessages = (
  current: readonly string[] | undefined,
  ids: readonly string[]
): string[] => [...new Set([...(current ?? []), ...ids])];

/** Pins or unpins a message ID in the chat's pinned list */
export const togglePinnedMessage = (
  current: readonly string[] | undefined,
  id: string
): string[] => {
  const list = current ?? [];
  return list.includes(id) ? list.filter((item) => item !== id) : [...list, id];
};

export async function chatSettings(
  store: SettingsStore,
  pubkey: string,
  conversation: string
): Promise<ChatSettings> {
  const value = await store.get(settingName(pubkey, conversation));
  return isSettings(value) ? (value as ChatSettings) : {};
}

const withThreads = (
  before: Record<string, ThreadSettings> = {},
  change: Record<string, ThreadSettings> = {}
): Record<string, ThreadSettings> => {
  const next = { ...before };
  for (const [id, thread] of Object.entries(change)) {
    const readAt = Math.max(before[id]?.readAt ?? 0, thread.readAt ?? 0);
    next[id] = { ...before[id], ...thread, ...(readAt ? { readAt } : {}) };
  }
  return next;
};

export async function updateChatSettings(
  store: SettingsStore,
  pubkey: string,
  conversation: string,
  change: ChatSettings
): Promise<ChatSettings> {
  const before = await chatSettings(store, pubkey, conversation);
  // A read marker never goes back, whichever device wrote last
  const readAt = Math.max(before.readAt ?? 0, change.readAt ?? 0);
  const kept: ChatSettings = { ...before, ...change, readAt };
  if (change.threads) kept.threads = withThreads(before.threads, change.threads);
  if (change.muted === false && !('mutedUntil' in change)) kept.mutedUntil = undefined;
  if (change.muted === true && !('mutedUntil' in change)) kept.mutedUntil = undefined;
  if (change.mutedUntil !== undefined && !('muted' in change)) kept.muted = undefined;
  // Every write here is this device's own edit: it wins. Devices' clocks differ, so a draft from
  // another device is never compared by time (Evolu merges the synced row itself)
  if ('draft' in change) kept.draftAt = change.draftAt ?? Date.now();
  const clean = JSON.parse(JSON.stringify(kept)) as { [key: string]: SettingValue };
  await store.set(settingName(pubkey, conversation), clean);
  return kept;
}

/** The transport new chats use: `auto` (the most secure) or the user's choice */
export async function defaultTransport(
  store: SettingsStore,
  pubkey: string
): Promise<TransportId | 'auto'> {
  const value = await store.get(defaultName(pubkey));
  return typeof value === 'string' ? value : 'auto';
}

export const setDefaultTransport = (
  store: SettingsStore,
  pubkey: string,
  transport: TransportId | 'auto'
) => store.set(defaultName(pubkey), transport);

/** Personal nicknames for contacts (pubkey -> name), synced with `chatSyncPart` */
export async function nicknames(
  store: SettingsStore,
  pubkey: string
): Promise<Record<string, string>> {
  const value = await store.get(nicknamesName(pubkey));
  if (!isSettings(value)) return {};
  const result: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === 'string' && entry.trim()) result[key] = entry.trim();
  }
  return result;
}

/** Sets or clears (empty string) a personal nickname for `target` */
export async function setNickname(
  store: SettingsStore,
  pubkey: string,
  target: string,
  name: string
): Promise<Record<string, string>> {
  const next = await nicknames(store, pubkey);
  const trimmed = name.trim();
  if (trimmed) next[target] = trimmed;
  else delete next[target];
  await store.set(nicknamesName(pubkey), next);
  return next;
}

/** Removes the account's chat settings, drafts included, from the device */
export async function clearChatSettings(store: SettingsStore, pubkey: string): Promise<void> {
  for (const name of Object.keys(await store.all())) {
    if (name.startsWith(`${CHAT_PREFIX}${pubkey}:`)) await store.remove(name);
  }
}

/** Chat settings as a part of what syncs between the user's devices (`startEvolustrSync`) */
export const chatSyncPart = (label = 'Chats: read markers, drafts and settings'): SyncPart => ({
  label,
  settings: (name) => name.startsWith(CHAT_PREFIX),
});
