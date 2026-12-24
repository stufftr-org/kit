/**
 * Private per-account, per-chat last-seen mark (`readUpTo`, #629).
 *
 * Stored in the user's own `SettingsStore` (`@stufftr/local`, local or synced via Evolu) as a
 * small record per chat under `chat:<pubkey>:read:<conversation>`, separate from per-chat
 * settings (drafts, mute, pin) so edits never overwrite each other and future per-kind sync
 * (#707) can toggle read marks independently.
 *
 * Never sent over a chat transport: opt-in shared read receipts (#626) stay separate so this
 * private mark never leaks to other people.
 */

import type { SettingsStore, SettingValue } from '@stufftr/local';
import { CHAT_PREFIX } from './settings';
import { type TimelineEntry, timeline } from './timeline';
import type { ChatMessage } from './types';

/** The newest message the user has seen in a chat */
export interface ReadMark {
  /** `created_at` (unix seconds) of the newest seen message */
  at: number;
  /** Event id of that message, when known (breaks same-second ties) */
  id?: string;
}

/** Pause before writing a read mark while a chat stays open (ms) */
export const READ_MARK_MS = 1500;

/** Storage key for one account's read mark in one chat (matches `CHAT_PREFIX` for `chatSyncPart`) */
export const readMarkKey = (pubkey: string, conversation: string): string =>
  `${CHAT_PREFIX}${pubkey}:read:${conversation}`;

/** Whether a `SettingsStore` key is a chat read mark (for per-kind sync, #707) */
export const isReadMarkKey = (name: string): boolean =>
  name.startsWith(CHAT_PREFIX) && name.indexOf(':read:', CHAT_PREFIX.length) > CHAT_PREFIX.length;

const isObject = (value: SettingValue | undefined): value is { [key: string]: SettingValue } =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Parses a stored read mark; returns undefined for invalid or missing data */
export function parseReadMark(value: SettingValue | undefined): ReadMark | undefined {
  if (!isObject(value)) return undefined;
  const { at, id } = value;
  if (typeof at !== 'number' || !Number.isFinite(at) || at < 0) return undefined;
  return typeof id === 'string' && id.length > 0 ? { at, id } : { at };
}

/** Monotonic max: a read mark only moves forward across devices */
export function maxReadMark(
  a: ReadMark | undefined,
  b: ReadMark | undefined
): ReadMark | undefined {
  if (!a) return b;
  if (!b) return a;
  if (a.at !== b.at) return a.at > b.at ? a : b;
  if (a.id && b.id) return a.id >= b.id ? a : b;
  if (a.id) return a;
  if (b.id) return b;
  return a;
}

export const sameReadMark = (a: ReadMark | undefined, b: ReadMark | undefined): boolean =>
  a?.at === b?.at && a?.id === b?.id;

/** Turns a message into a read mark, clamping future timestamps to `maxAt` when given */
export function readMarkFromMessage(
  message: Pick<ChatMessage, 'id' | 'created_at'>,
  maxAt?: number
): ReadMark {
  const at = maxAt !== undefined ? Math.min(message.created_at, maxAt) : message.created_at;
  return { at: Math.max(0, at), id: message.id };
}

/** Read mark for the newest message in a conversation (clamped to `maxAt`) */
export function newestReadMark(
  messages: readonly ChatMessage[],
  reader: string,
  maxAt: number
): ReadMark | undefined {
  const entries = timeline(messages, reader);
  const lastShown = entries.at(-1)?.message;
  if (lastShown) return readMarkFromMessage(lastShown, maxAt);
  let newest: ChatMessage | undefined;
  for (const message of messages) {
    if (
      !newest ||
      message.created_at > newest.created_at ||
      (message.created_at === newest.created_at && message.id > newest.id)
    ) {
      newest = message;
    }
  }
  return newest ? readMarkFromMessage(newest, maxAt) : undefined;
}

/**
 * Effective read mark for a conversation: the stored `readUpTo`, advanced past the user's own
 * newest message (so sending from another device marks earlier messages read even before sync
 * catches up)
 */
export function effectiveReadMark(
  entries: readonly TimelineEntry[],
  pubkey: string,
  stored: ReadMark | undefined
): ReadMark | undefined {
  let mark = stored;
  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i];
    if (entry && entry.message.pubkey === pubkey) {
      mark = maxReadMark(mark, { at: entry.message.created_at, id: entry.message.id });
      break;
    }
  }
  return mark;
}

const lastSeenIndex = (
  entries: readonly TimelineEntry[],
  pubkey: string,
  mark: ReadMark | undefined
): number => {
  let seen = -1;
  for (let i = 0; i < entries.length; i++) {
    const message = entries[i]?.message;
    if (!message) continue;
    if (message.pubkey === pubkey || (mark?.id !== undefined && message.id === mark.id)) {
      seen = i;
    }
  }
  return seen;
};

const coveredByMark = (
  message: Pick<ChatMessage, 'id' | 'created_at'>,
  mark: ReadMark | undefined,
  markInEntries: boolean
): boolean => {
  if (!mark || mark.at <= 0) return false;
  if (mark.id !== undefined && message.id === mark.id) return true;
  if (message.created_at < mark.at) return true;
  if (message.created_at > mark.at) return false;
  // Same second: if the marked message is in this timeline and `message` wasn't at or before it,
  // `message` came after it -> unread. Otherwise (legacy readAt or mark not in timeline), covered.
  return !markInEntries;
};

/**
 * Whether `message` is already covered by `mark` (and optionally the conversation's `entries`,
 * which resolve same-second ordering and own-message watermarks)
 */
export function isMessageRead(
  message: Pick<ChatMessage, 'id' | 'pubkey' | 'created_at'>,
  mark: ReadMark | undefined,
  entries?: readonly TimelineEntry[],
  reader?: string
): boolean {
  if (reader !== undefined && message.pubkey === reader) return true;
  let markInEntries = false;
  if (entries && entries.length > 0) {
    const seen = lastSeenIndex(entries, reader ?? '', mark);
    const index = entries.findIndex((e) => e.message.id === message.id);
    if (index >= 0 && index <= seen) return true;
    markInEntries = mark?.id !== undefined && entries.some((e) => e.message.id === mark.id);
  }
  return coveredByMark(message, mark, markInEntries);
}

/** Counts unread messages in `entries` for `pubkey` given the stored `readUpTo` mark */
export function countUnread(
  entries: readonly TimelineEntry[],
  pubkey: string,
  stored: ReadMark | undefined
): number {
  const mark = effectiveReadMark(entries, pubkey, stored);
  const seen = lastSeenIndex(entries, pubkey, mark);
  const markInEntries = mark?.id !== undefined && entries.some((e) => e.message.id === mark.id);
  let unread = 0;
  for (let i = seen + 1; i < entries.length; i++) {
    const message = entries[i]?.message;
    if (message && message.pubkey !== pubkey && !coveredByMark(message, mark, markInEntries)) {
      unread += 1;
    }
  }
  return unread;
}

/** Reads the account's `readUpTo` for a chat, folding in a legacy `ChatSettings.readAt` if newer */
export async function readMark(
  store: SettingsStore,
  pubkey: string,
  conversation: string,
  fallbackReadAt?: number
): Promise<ReadMark | undefined> {
  const stored = parseReadMark(await store.get(readMarkKey(pubkey, conversation)));
  const legacy =
    typeof fallbackReadAt === 'number' && fallbackReadAt > 0 ? { at: fallbackReadAt } : undefined;
  return maxReadMark(stored, legacy);
}

/**
 * Advances the stored `readUpTo` for a chat when `next` is ahead of what's stored.
 * No-op (zero writes) when the stored mark is already at or past `next`.
 */
export async function advanceReadMark(
  store: SettingsStore,
  pubkey: string,
  conversation: string,
  next: ReadMark
): Promise<{ mark: ReadMark; changed: boolean }> {
  const current = parseReadMark(await store.get(readMarkKey(pubkey, conversation)));
  const merged = maxReadMark(current, next) ?? next;
  if (sameReadMark(current, merged)) return { mark: merged, changed: false };
  const record: { [key: string]: SettingValue } =
    merged.id !== undefined ? { at: merged.at, id: merged.id } : { at: merged.at };
  await store.set(readMarkKey(pubkey, conversation), record);
  return { mark: merged, changed: true };
}

/**
 * Reconciles in-memory monotonic marks with `store` after a remote sync or store attach:
 * advances `known` from newer remote marks and heals `store` if a remote LWW write regressed it.
 */
export async function reconcileReadMarks(
  store: SettingsStore,
  pubkey: string,
  known: Map<string, ReadMark>,
  write: <T>(run: () => Promise<T>) => Promise<T>
): Promise<void> {
  const prefix = `${CHAT_PREFIX}${pubkey}:read:`;
  const all = await store.all();
  for (const [key, value] of Object.entries(all)) {
    if (!key.startsWith(prefix)) continue;
    const id = key.slice(prefix.length);
    const remote = parseReadMark(value);
    if (!remote) continue;
    const merged = maxReadMark(known.get(id), remote);
    if (merged) known.set(id, merged);
  }
  for (const [id, mark] of known) {
    const remote = parseReadMark(all[readMarkKey(pubkey, id)]);
    const merged = maxReadMark(remote, mark);
    if (merged && !sameReadMark(remote, merged)) {
      await write(() => advanceReadMark(store, pubkey, id, merged));
    }
  }
}

export interface ReadMarkTracker {
  /** Reads the monotonic mark for a chat (folding in legacy `readAt` when newer) */
  get: (id: string, fallbackReadAt?: number) => Promise<ReadMark | undefined>;
  /** Advances the stored mark for `id` if ahead of what's stored; returns whether it changed */
  mark: (id: string, messages: readonly ChatMessage[], explicit?: ReadMark) => Promise<boolean>;
  /** Reconciles with `store` after a remote sync or store attach */
  reconcile: () => Promise<void>;
}

/** Per-account monotonic read-mark state over a `SettingsStore` */
export function createReadMarkTracker(options: {
  store: SettingsStore;
  pubkey: string;
  now: () => number;
  write: <T>(run: () => Promise<T>) => Promise<T>;
}): ReadMarkTracker {
  const { store, pubkey, now, write } = options;
  const known = new Map<string, ReadMark>();
  return {
    get: async (id, fallbackReadAt) => {
      const stored = await readMark(store, pubkey, id, fallbackReadAt);
      const merged = maxReadMark(known.get(id), stored);
      if (merged) known.set(id, merged);
      return merged;
    },
    mark: async (id, messages, explicit) => {
      const target = maxReadMark(newestReadMark(messages, pubkey, now()), explicit);
      if (!target) return false;
      const res = await write(() => advanceReadMark(store, pubkey, id, target));
      known.set(id, maxReadMark(known.get(id), res.mark) ?? res.mark);
      return res.changed;
    },
    reconcile: () => reconcileReadMarks(store, pubkey, known, write),
  };
}

export interface ReadMarkTarget {
  markRead: (id: string) => Promise<void>;
}

/** Debounced read-mark writer: one write after a pause or when leaving a chat, not one per message */
export interface ReadSync {
  /** Schedules `markRead(id)` after a pause, or immediately when `now` is true */
  schedule: (chat: ReadMarkTarget, id: string, now?: boolean) => void;
  /** Flushes any pending `markRead` right away (on chat switch, hide, or disconnect) */
  flush: () => void;
  /** Cancels any pending `markRead` without writing */
  cancel: () => void;
}

export function createReadSync(delayMs = READ_MARK_MS): ReadSync {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: { chat: ReadMarkTarget; id: string } | undefined;

  const commit = (): void => {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
    const next = pending;
    pending = undefined;
    if (next) void next.chat.markRead(next.id);
  };

  return {
    schedule: (chat, id, now = false) => {
      // Switching to another chat flushes the previous chat's pending mark first
      if (pending && (pending.chat !== chat || pending.id !== id)) commit();
      pending = { chat, id };
      if (now) {
        commit();
        return;
      }
      if (timer !== undefined) clearTimeout(timer);
      timer = setTimeout(commit, delayMs);
    },
    flush: commit,
    cancel: () => {
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
      }
      pending = undefined;
    },
  };
}
