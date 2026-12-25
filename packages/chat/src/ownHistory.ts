/**
 * The user's own copy of messages that can be read once (Marmot), on all their devices: its key is
 * a setting that syncs (`startEvolustrSync`), the messages are in rows only that key opens. When
 * the user signs out, the browser's chat keys wait there too, for one browser to take back.
 */

import { bytesToHex, hexToBytes } from '@stufftr/core/helpers/hex';
import { fail, type Result } from '@stufftr/core/helpers/result';
import type { SettingsStore, SyncPart } from '@stufftr/local';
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

const PREFIX = 'chat-history:';
/** How long another browser's claim to the keys counts (s), and how long claims may take (ms) */
const CLAIM_AGE = 120;
const CLAIM_WAIT_MS = 4_000;

/** As a part of what syncs between the user's devices (`startEvolustrSync`) */
export const chatHistoryPart = (
  label = 'Private chats: messages, and this browser\u2019s keys when you sign out'
): SyncPart => ({ label, settings: (name) => name.startsWith(PREFIX) });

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
  /** Forgets a chat the user left */
  drop: (conversation: string) => Promise<void>;
  /** At sign-out: keeps the device's keys too; true once a relay has everything */
  save: (device: string) => Promise<boolean>;
  stop: () => void;
}

export interface OwnHistoryOptions {
  settings: SettingsStore;
  open: OpenRows;
  /** Whether the chat's messages are kept (those that can be read again aren't) */
  keeps: (conversation: string) => boolean;
  onChange: () => void;
  /** Shorter in tests */
  claimWaitMs?: number;
}

/** The user's key, made on first use. Two devices may each make one: both are read. */
async function ownKeys(settings: SettingsStore, pubkey: string) {
  const prefix = `${PREFIX}${pubkey}:`;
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

  const put = async (name: string, value: unknown): Promise<Result<void>> => {
    const secret = currentSecret(keys.ring());
    if (!secret.success) return secret;
    // Every device signs with the same key, so they write the same rows
    const bytes = hexToBytes(secret.data.secret);
    if (!bytes) return fail('The key of your history is damaged');
    return log.put(name, value, await deriveKey(bytes, 'history'));
  };
  const messageEntries = async () =>
    (await log.entries()).flatMap(({ name, value }) =>
      name.startsWith('messages/') && Array.isArray(value)
        ? [{ name, messages: value as ChatMessage[] }]
        : []
    );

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
    if (!taken.success) await put(`device/${id}`, device);
    else for (const name of names) await put(name, null);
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

  const keep = async (id: string): Promise<void> => {
    const unsaved = chat
      .messages(id)
      .filter((m) => m.state !== 'sending' && m.state !== 'failed')
      .filter((m) => !saved.has(`${id} ${m.id}`));
    for (const part of inParts(unsaved)) {
      const kept = await put(`messages/${id}/${part[0]?.id}`, part);
      if (kept.success) for (const m of part) saved.add(`${id} ${m.id}`);
    }
  };

  return {
    update: async () => {
      if (isFirstRead) {
        isFirstRead = false;
        await log.synced();
      }
      const at = Math.floor(Date.now() / 1000);
      for (const { name, messages: all } of await messageEntries()) {
        // Disappearing messages go from the copy too
        const messages = all.filter((m) => !isExpired(m, chat.conversation(m.conversation), at));
        if (messages.length < all.length) await put(name, messages);
        for (const m of messages) saved.add(`${m.conversation} ${m.id}`);
        chat.restore(messages.filter((m) => chat.conversation(m.conversation)));
      }
      const ids = (await chat.list()).map((c) => c.conversation.id).filter(options.keeps);
      for (const id of ids) await keep(id);
      const [device] = await waiting();
      if (device) await take(device.id, device.waiting);
    },
    drop: async (conversation) => {
      for (const { name, messages } of await messageEntries()) {
        if (messages[0]?.conversation === conversation) await put(name, []);
      }
    },
    save: async (device) => {
      const id = random(8);
      const texts = device.match(/[\s\S]{1,40000}/g) ?? [];
      for (const [i, text] of texts.entries()) {
        if (!(await put(`device-part/${id}/${i}`, text)).success) return false;
      }
      const groups = (await chat.list()).map((c) => c.conversation.id).filter(options.keeps);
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
