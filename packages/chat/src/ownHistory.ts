/**
 * The user's own copy of messages that can be read once (Marmot), on all their devices: its key is
 * a setting that syncs (`startEvolustrSync`), the messages are in rows only that key opens. When
 * the user signs out, the browser's chat keys wait there too (`deviceHandover`).
 */

import { hexToBytes } from '@stufftr/core/helpers/hex';
import { fail, type Result } from '@stufftr/core/helpers/result';
import type { StoreChoice } from '@stufftr/core/helpers/stores';
import type { SettingsStore } from '@stufftr/local';
import {
  currentSecret,
  deriveKey,
  type GenerationSecret,
  isGenerationSecret,
  type KeyRing,
  mergeRings,
} from '@stufftr/local/private';
import type { Chat } from './chat';
import { deviceHandover, random } from './deviceHandover';
import { type HistoryLog, historyLog, type OpenRows } from './historyLog';
import { messagePages } from './messagePages';
import type { ChatMessage } from './types';

/** The settings with the key of the user's copy */
export const CHAT_HISTORY_PREFIX = 'chat-history:';
/** Messages the user deleted for themselves: each entry adds some, so two devices' both count */
const REMOVED = 'removed/';
const REMOVED_AT_ONCE = 400;
interface Removed {
  conversation: string;
  ids: string[];
}

export interface OwnHistory {
  /** Reads what is kept, and keeps what isn't */
  update: () => Promise<void>;
  /** Takes a chat out: the user left it, or keeps it on this device only */
  drop: (conversation: string) => Promise<void>;
  /** At sign-out: keeps every chat and the device's keys; true once a relay has everything */
  save: (device: string) => Promise<boolean>;
  stop: () => void;
}

export interface OwnHistoryOptions {
  settings: SettingsStore;
  open: OpenRows;
  /** Whether the chat's messages can be read once (the others come from the relays again) */
  readOnce: (conversation: string) => boolean;
  /** Where the user keeps the chat's messages: `private` is this copy */
  places: (conversation: string) => StoreChoice;
  onChange: () => void;
  /** Shorter in tests */
  claimWaitMs?: number;
}

/** The user's key, made on first use. Two devices may each make one: both are read. */
async function ownKeys(settings: SettingsStore, pubkey: string) {
  const prefix = `${CHAT_HISTORY_PREFIX}${pubkey}:`;
  const kept = async (): Promise<KeyRing> =>
    Object.entries(await settings.all()).flatMap(([name, value]) =>
      name.startsWith(prefix) && isGenerationSecret(value)
        ? [value as unknown as GenerationSecret]
        : []
    );
  let ring = await kept();
  if (ring.length === 0) {
    const id = random(16);
    const made = {
      generation: 1,
      secret: random(32),
      createdAt: Math.floor(Date.now() / 1000),
      id,
    };
    await settings.set(prefix + id, made);
    ring = [made];
  }
  return {
    ring: () => ring,
    subscribe: (listener: () => void) =>
      settings.subscribe(() => {
        void kept().then((now) => {
          // Keys stay known here: after signing out, the settings are gone
          const next = mergeRings(ring, now);
          if (next.length === ring.length) return;
          ring = next;
          listener();
        });
      }),
  };
}

export async function ownHistory(chat: Chat, options: OwnHistoryOptions): Promise<OwnHistory> {
  const keys = await ownKeys(options.settings, chat.pubkey);
  const log: HistoryLog = historyLog(keys, options.open);
  const unsubscribe = log.onChange(options.onChange);
  /** The first read waits for the relay, so what was kept is here (a signed-out device's keys) */
  let isFirstRead = true;
  /** This browser took a signed-out one's keys: what was kept with them is read, wherever it stays */
  let isBack = false;

  const put = async (name: string, value: unknown, at?: string): Promise<Result<void>> => {
    const secret = currentSecret(keys.ring());
    if (!secret.success) return secret;
    // Every device signs with the same key, so they write the same rows
    const bytes = hexToBytes(secret.data.secret);
    if (!bytes) return fail('The key of your history is damaged');
    return log.put(name, value, await deriveKey(bytes, 'history'), at);
  };
  /** What the user deleted for themselves, on any of their devices; what only this one has is added */
  const removed = async (id: string): Promise<string[]> => {
    const theirs = (await log.entries()).flatMap(({ name, value }) => {
      const of = value as Partial<Removed> | null;
      return name.startsWith(REMOVED) && of?.conversation === id && Array.isArray(of.ids)
        ? of.ids
        : [];
    });
    const { hiddenMessages: mine = [] } = await chat.settings(id);
    const added = mine.filter((message) => !theirs.includes(message));
    for (let i = 0; i < added.length; i += REMOVED_AT_ONCE) {
      const ids = added.slice(i, i + REMOVED_AT_ONCE);
      await put(`${REMOVED}${ids[0]}`, { conversation: id, ids } satisfies Removed);
    }
    if (theirs.some((message) => !mine.includes(message))) {
      await chat.configure(id, { hiddenMessages: [...mine, ...theirs] });
    }
    return [...theirs, ...added];
  };

  const onceIds = async (): Promise<string[]> =>
    (await chat.list()).map((c) => c.conversation.id).filter(options.readOnce);

  const pages = messagePages(chat, log, {
    read: ({ name, value }) =>
      name.startsWith('messages/') && Array.isArray(value) ? (value as ChatMessage[]) : [],
    nameOf: ([first]) => `messages/${first?.conversation}/${first?.id}`,
    put,
    isMine: async () => true, // only the user has the key
  });
  const handover = deviceHandover(chat, log, put, options.claimWaitMs);

  return {
    update: async () => {
      if (isFirstRead) {
        isFirstRead = false;
        await log.synced();
      }
      const ids = (await onceIds()).filter((id) => options.places(id).write.includes('private'));
      const gone = new Map<string, string[]>();
      for (const id of ids) gone.set(id, await removed(id));
      await pages.read((id) => ({
        reads: !!chat.conversation(id) && (isBack || options.places(id).read.includes('private')),
        removed: gone.get(id),
      }));
      for (const id of ids) await pages.save(id, (m) => !gone.get(id)?.includes(m.id));
      if (await handover.take()) isBack = true;
    },
    drop: pages.drop,
    save: async (device) => {
      const groups = await onceIds();
      for (const group of groups) {
        const { hiddenMessages = [] } = await chat.settings(group);
        if (!(await pages.save(group, (m) => !hiddenMessages.includes(m.id)))) return false;
      }
      if (!(await handover.give(device, groups))) return false;
      await log.remove();
      return true;
    },
    stop: () => {
      unsubscribe();
      log.stop();
    },
  };
}
