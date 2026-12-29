/**
 * The user's own copy of messages that can be read once (Marmot), on all their devices: its key is
 * a setting that syncs (`startEvolustrSync`), the messages are in rows only that key opens. When
 * the user signs out, the browser's chat keys wait there too, for one browser to take back.
 */

import { bytesToHex, hexToBytes } from '@stufftr/core/helpers/hex';
import { fail, type Result } from '@stufftr/core/helpers/result';
import { mergeAll, type StoreChoice } from '@stufftr/core/helpers/stores';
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
import { isExpired } from './disappearing';
import { type HistoryLog, historyLog, type OpenRows } from './historyLog';
import { inParts } from './historyParts';
import type { ChatMessage } from './types';

/** The settings with the key of the user's copy */
export const CHAT_HISTORY_PREFIX = 'chat-history:';
/** How long another browser's claim to the keys counts (s), and how long claims may take (ms) */
const CLAIM_AGE = 120;
const CLAIM_WAIT_MS = 4_000;

/** Messages the user deleted for themselves: each entry adds some, so two devices' both count */
const REMOVED = 'removed/';
const REMOVED_AT_ONCE = 400;
interface Removed {
  conversation: string;
  ids: string[];
}

const random = (length: number): string =>
  bytesToHex(crypto.getRandomValues(new Uint8Array(length)));

/** A device's keys waiting to be taken: its parts are entries of their own */
interface Waiting {
  parts: number;
  /** Its chats: a browser that has one of them has keys of its own */
  groups: readonly string[];
  at: number;
  taken?: boolean;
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
  const saved = new Set<string>();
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
  const messageEntries = async () =>
    (await log.entries()).flatMap(({ name, value, at }) =>
      name.startsWith('messages/') && Array.isArray(value)
        ? [{ name, at, messages: value as ChatMessage[] }]
        : []
    );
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

  const waiting = async () =>
    (await log.entries())
      .flatMap(({ name, value }) =>
        name.startsWith('device/')
          ? [{ id: name.slice('device/'.length), waiting: value as Waiting }]
          : []
      )
      .filter((d) => !d.waiting.taken && !d.waiting.groups.some((g) => chat.conversation(g)))
      .sort((a, b) => b.waiting.at - a.waiting.at);

  /** Two browsers may want the same keys at once: the first claim wins */
  const isFirst = async (id: string, me: string, now: number): Promise<boolean> => {
    const prefix = `claim/${id}/`;
    const [first] = (await log.entries())
      .filter((e) => e.name.startsWith(prefix) && Number(e.value) > now - CLAIM_AGE)
      .map((e) => ({ by: e.name.slice(prefix.length), at: Number(e.value) }))
      .sort((a, b) => a.at - b.at || (a.by < b.by ? -1 : 1));
    return first?.by === me && (await waiting()).some((w) => w.id === id);
  };

  const takeOver = async (id: string, device: Waiting): Promise<void> => {
    const entries = new Map((await log.entries()).map((e) => [e.name, e.value]));
    const names = Array.from({ length: device.parts }, (_, i) => `device-part/${id}/${i}`);
    const texts = names.map((name) => entries.get(name));
    if (texts.some((text) => typeof text !== 'string')) return; // not all here yet
    // Marked first: keys used by two browsers would break the chats
    await put(`device/${id}`, { ...device, taken: true });
    const taken = await chat.unpack(texts.join(''));
    if (!taken.success) return void (await put(`device/${id}`, device));
    isBack = true;
    for (const name of names) await put(name, null);
  };

  /** Takes over the keys of a browser the user signed out of */
  const take = async (id: string, device: Waiting): Promise<void> => {
    const now = Math.floor(Date.now() / 1000);
    const me = random(8);
    await put(`claim/${id}/${me}`, now);
    if (await log.synced()) {
      await new Promise((resolve) => setTimeout(resolve, options.claimWaitMs ?? CLAIM_WAIT_MS));
      if (await isFirst(id, me, now)) await takeOver(id, device);
    }
    await put(`claim/${id}/${me}`, 0);
  };

  /** True when all its messages are in the copy */
  const keep = async (id: string, gone: readonly string[] = []): Promise<boolean> => {
    let isKept = true;
    const unsaved = chat
      .messages(id)
      .filter((m) => m.state !== 'sending' && m.state !== 'failed')
      .filter((m) => !saved.has(`${id} ${m.id}`) && !gone.includes(m.id));
    for (const part of inParts(unsaved)) {
      const kept = await put(`messages/${id}/${part[0]?.id}`, part);
      if (kept.success) for (const m of part) saved.add(`${id} ${m.id}`);
      else isKept = false;
    }
    return isKept;
  };

  return {
    update: async () => {
      if (isFirstRead) {
        isFirstRead = false;
        await log.synced();
      }
      const now = Math.floor(Date.now() / 1000);
      const ids = (await onceIds()).filter((id) => options.places(id).write.includes('private'));
      const gone = new Map<string, string[]>();
      for (const id of ids) gone.set(id, await removed(id));
      const reads = (id: string): boolean =>
        !!chat.conversation(id) && (isBack || options.places(id).read.includes('private'));
      for (const { name, at, messages: all } of await messageEntries()) {
        const id = all[0]?.conversation;
        if (!id) continue;
        // What disappeared, or was deleted on any device, goes from the copy too
        const { items } = mergeAll([{ items: all, removed: gone.get(id) ?? [] }], (m) => m.id);
        const messages = items.filter((m) => !isExpired(m, chat.conversation(id), now));
        if (messages.length < all.length) await put(name, messages, at);
        for (const m of messages) saved.add(`${id} ${m.id}`);
        if (reads(id)) chat.restore(messages);
      }
      for (const id of ids) await keep(id, gone.get(id));
      const [device] = await waiting();
      if (device) await take(device.id, device.waiting);
    },
    drop: async (conversation) => {
      for (const { name, at, messages } of await messageEntries()) {
        if (messages[0]?.conversation === conversation) await put(name, [], at);
      }
      for (const key of [...saved]) if (key.startsWith(`${conversation} `)) saved.delete(key);
    },
    save: async (device) => {
      const id = random(8);
      const texts = device.match(/[\s\S]{1,40000}/g) ?? [];
      for (const [i, text] of texts.entries()) {
        if (!(await put(`device-part/${id}/${i}`, text)).success) return false;
      }
      const groups = await onceIds();
      for (const group of groups) {
        const { hiddenMessages } = await chat.settings(group);
        if (!(await keep(group, hiddenMessages))) return false;
      }
      const waits = { parts: texts.length, groups, at: Math.floor(Date.now() / 1000) };
      if (!(await put(`device/${id}`, waits)).success) return false;
      if (!(await log.synced())) {
        await put(`device/${id}`, { ...waits, taken: true }); // the keys stay here
        return false;
      }
      await log.remove();
      return true;
    },
    stop: () => {
      unsubscribe();
      log.stop();
    },
  };
}
