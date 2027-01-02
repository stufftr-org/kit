/**
 * Per-chat settings: the read marker, muted, pinned, and the user's default transport. The draft is
 * read with them, and kept in the outbox (`chatDrafts`).
 * They live in a `SettingsStore` (`@stufftr/local`): on the device, or synced between the
 * user's devices with evolustr, as they choose (`CHAT_STORES`).
 */

import { isObject, sameValue } from '@stufftr/core/helpers/json';
import type { SettingsStore, SettingValue } from '@stufftr/local';
import type { TransportId } from './types';

/** No more secure transport is offered: the user stays here, or hasn't accepted the chat yet */
export const staysHere = ({ acceptedDowngrade, request }: ChatSettings): boolean =>
  !!acceptedDowngrade || request === 'pending';

export const CHAT_PREFIX = 'chat:';

/** A photo or file of a draft; `url`: its address until it is sent (`OutboxUpload`) */
export interface DraftFile {
  url: string;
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

/** A group's manifest as it was set (`chatManifest.ts`) */
export interface KeptManifest {
  /** Its address; null: none anymore */
  manifest: string | null;
  /** Only the group has it: the manifest is in the group's storage */
  onlyGroup?: boolean;
  /** The pubkey of who set it */
  by: string;
  /** When (ms) */
  at: number;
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
  /**
   * What the user answered to a request (`requests.ts`). `pending`: they are still asked; this is
   * worked out when read, never kept
   */
  request?: 'pending' | 'accepted' | 'declined';
  /** Requests to join a group (their messages' ids) the user declined */
  declinedRequests?: string[];
  /** Messages the user sends here disappear this long after (s), where each message says it */
  disappearAfter?: number;
  /** Of a community: the public parts of the links it was joined by (`communityOfLink`) */
  invites?: string[];
  /** The group's manifest that counted last: it stays when who set it is no admin anymore */
  chatManifest?: KeptManifest;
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

/** What of a chat's settings is kept apart, as its own sort of data (`CHAT_CONTRACT`) */
type SettingsPart = 'read' | 'names' | 'options';
const PARTS = ['read', 'names', 'options'] as const;

const partName = (pubkey: string, conversation: string, part: SettingsPart): string =>
  settingName(pubkey, part === 'options' ? conversation : `${part}:${conversation}`);

/** Which part of a chat's settings a name is of, and the chat (`<part>:<chat>`, or the chat) */
export function settingPart(what: string): { part: SettingsPart; conversation: string } {
  const part = PARTS.find((name) => what.startsWith(`${name}:`)) ?? 'options';
  return { part, conversation: part === 'options' ? what : what.slice(part.length + 1) };
}

/** The settings by part: threads are in two, up to where they're read and the rest */
function partsOf({ readAt, unread, title, threads, ...rest }: ChatSettings) {
  const of = Object.entries(threads ?? {});
  const read = of.flatMap(([id, t]) => (t.readAt ? [[id, { readAt: t.readAt }]] : []));
  const others = of.flatMap(([id, { readAt: _, ...t }]) =>
    Object.keys(t).length > 0 ? [[id, t]] : []
  );
  const withThreads = (entries: unknown[][]) =>
    entries.length > 0 ? { threads: Object.fromEntries(entries) } : {};
  return {
    read: { readAt, unread, ...withThreads(read) },
    names: { title },
    options: { ...rest, ...withThreads(others) },
  };
}

export async function chatSettings(
  store: SettingsStore,
  pubkey: string,
  conversation: string
): Promise<ChatSettings> {
  const [read = {}, names = {}, options = {}] = await Promise.all(
    PARTS.map(async (part): Promise<ChatSettings> => {
      const value = await store.get(partName(pubkey, conversation, part));
      return isSettings(value) ? (value as ChatSettings) : {};
    })
  );
  const { threads: readThreads, ...marks } = read;
  const threads = withThreads(options.threads, readThreads);
  return {
    ...options,
    ...names,
    ...marks,
    ...(Object.keys(threads).length > 0 ? { threads } : {}),
  };
}

/** The settings with what only grows as far as `known` has it: read marks, deleted messages */
export function withMarks(settings: ChatSettings, known: ChatSettings = {}): ChatSettings {
  const readAt = Math.max(settings.readAt ?? 0, known.readAt ?? 0);
  const read = Object.entries(known.threads ?? {}).filter(([, { readAt: at }]) => at);
  const marks = Object.fromEntries(read.map(([id, { readAt: at }]) => [id, { readAt: at }]));
  const hidden = hideMessages(settings.hiddenMessages, known.hiddenMessages ?? []);
  return {
    ...settings,
    ...(readAt ? { readAt } : {}),
    ...(read.length > 0 ? { threads: withThreads(settings.threads, marks) } : {}),
    ...(hidden.length > 0 ? { hiddenMessages: hidden } : {}),
  };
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
  const kept: ChatSettings = { ...before, ...change, ...(readAt ? { readAt } : {}) };
  if (change.threads) kept.threads = withThreads(before.threads, change.threads);
  if (change.muted === false && !('mutedUntil' in change)) kept.mutedUntil = undefined;
  if (change.muted === true && !('mutedUntil' in change)) kept.mutedUntil = undefined;
  if (change.mutedUntil !== undefined && !('muted' in change)) kept.muted = undefined;
  if (change.hiddenMessages) {
    kept.hiddenMessages = hideMessages(before.hiddenMessages, change.hiddenMessages);
  }
  const parts = partsOf(kept);
  for (const part of PARTS) {
    const name = partName(pubkey, conversation, part);
    const clean = JSON.parse(JSON.stringify(parts[part])) as { [key: string]: SettingValue };
    const stored = await store.get(name);
    if (sameValue(stored ?? {}, clean)) continue;
    await store.set(name, clean);
  }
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

/** Personal nicknames for contacts (pubkey -> name), on all the user's devices unless they chose otherwise */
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

/** Removes the account's chat settings from the device */
export async function clearChatSettings(store: SettingsStore, pubkey: string): Promise<void> {
  for (const name of Object.keys(await store.all())) {
    if (name.startsWith(`${CHAT_PREFIX}${pubkey}:`)) await store.remove(name);
  }
}
