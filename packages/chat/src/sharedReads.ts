/**
 * Up to where the members of a private chat read, for those who share it (#626). A mark is an entry
 * in the chat's shared storage, signed by its member (`historyKey`), which only the members open.
 * Sending one's own and seeing the others' are two choices (`places`), both off by default.
 */

import type { StoreChoice } from '@stufftr/core/helpers/stores';
import type { SettingsStore } from '@stufftr/local';
import type { SignedEvent } from '@stufftr/signer';
import { getPublicKey } from 'nostr-tools/pure';
import type { Chat } from './chat';
import { type GroupKeys, groupKeys, startKeysOf } from './groupKeys';
import { type HistoryEntry, type HistoryLog, historyLog, type OpenRows } from './historyLog';
import { isShownMessage } from './messages';
import { hasPrivateSpace } from './security';
import { historyKey, isProof, keptKey } from './sharedHistory';
import type { ChatMessage } from './types';

const READ = 'read';
/** A storage keeps every change for good (#1027): at most one mark a minute for each chat */
const PAUSE_MS = 60_000;

interface Mark {
  conversation: string;
  proof: SignedEvent;
  readAt: number;
}

/** Who read up to when, if they say so themselves in this chat */
export function markOf(
  { name, pubkey, value }: Pick<HistoryEntry, 'name' | 'pubkey' | 'value'>,
  conversation: string
): { pubkey: string; readAt: number } | undefined {
  const mark = value as Partial<Mark> | null;
  if (name !== READ || mark?.conversation !== conversation) return undefined;
  if (typeof mark.readAt !== 'number' || !isProof(mark.proof, pubkey)) return undefined;
  return { pubkey: mark.proof.pubkey, readAt: mark.readAt };
}

/** The time of someone's newest message: who answers has read what came before */
const newestOf = (messages: readonly ChatMessage[], isMeant: (author: string) => boolean): number =>
  Math.max(
    0,
    ...messages.filter((m) => isShownMessage(m.kind) && isMeant(m.pubkey)).map((m) => m.created_at)
  );

/**
 * The mark to send: up to the newest message of the others the user read; undefined when their own
 * answer after it, or an earlier mark, says so already
 */
export function markToSend(
  messages: readonly ChatMessage[],
  self: string,
  { readAt = 0, sent = 0 }: { readAt?: number | undefined; sent?: number | undefined }
): number | undefined {
  const read = messages.filter((m) => m.created_at <= readAt);
  const last = newestOf(read, (author) => author !== self);
  const answered = newestOf(messages, (author) => author === self);
  return last > Math.max(sent, answered) ? last : undefined;
}

export interface SharedReads {
  /** Who of the others read an own message, as far as they share it and the user looks */
  readers: (message: ChatMessage) => string[];
  /** The user shares or sees marks elsewhere now (`places`) */
  update: () => void;
  stop: () => void;
}

export interface SharedReadsOptions {
  open: OpenRows;
  /** Settings on this device, for its key */
  settings: SettingsStore;
  /** `community` in `write`: the user's mark is sent; in `read`: they see the others' */
  places: (conversation: string) => StoreChoice;
  onChange: () => void;
  /** Shorter in tests */
  pauseMs?: number;
}

interface Followed {
  keys: GroupKeys;
  log: HistoryLog;
  /** By member, when the user looks */
  upTo: ReadonlyMap<string, number>;
  sentAt: number;
  timer?: ReturnType<typeof setTimeout>;
}

export function sharedReads(chat: Chat, options: SharedReadsOptions): SharedReads {
  const { places, pauseMs = PAUSE_MS } = options;
  const followed = new Map<string, Followed>();
  let stopped = false;

  const unfollow = (id: string): void => {
    const of = followed.get(id);
    if (!of) return;
    clearTimeout(of.timer);
    of.log.stop();
    of.keys.stop();
    followed.delete(id);
  };

  const follow = async (id: string): Promise<Followed | undefined> => {
    const existing = followed.get(id);
    if (existing) return existing;
    const keys = groupKeys(chat, id);
    const log = historyLog(keys, options.open);
    const of: Followed = { keys, log, upTo: new Map(), sentAt: 0 };
    followed.set(id, of);
    log.onChange(update);
    // Nobody shared anything here yet: the storage gets its first key
    if ((await startKeysOf(keys)).success) return of;
    unfollow(id); // offline: tried again
    return undefined;
  };

  const send = async (id: string, of: Followed, entries: HistoryEntry[]): Promise<void> => {
    const mine = entries.flatMap((entry) => markOf(entry, id) ?? []);
    const sent = Math.max(0, ...mine.filter((m) => m.pubkey === chat.pubkey).map((m) => m.readAt));
    const { readAt } = await chat.settings(id);
    const next = markToSend(chat.messages(id), chat.pubkey, { readAt, sent });
    if (next === undefined || of.timer !== undefined) return;
    const wait = of.sentAt + pauseMs - Date.now();
    if (wait > 0) {
      of.timer = setTimeout(() => {
        delete of.timer;
        update();
      }, wait);
      return;
    }
    const { secretKey, proof } = await historyKey(chat, options.settings);
    const mark: Mark = { conversation: id, proof, readAt: next };
    if ((await of.log.put(READ, mark, secretKey)).success) of.sentAt = Date.now();
  };

  /** The user doesn't share it any more: this browser's mark goes */
  const takeBack = async (id: string, of: Followed, entries: HistoryEntry[]): Promise<void> => {
    const own = await keptKey(chat, options.settings);
    if (!own) return;
    const key = getPublicKey(own.secretKey);
    for (const entry of entries) {
      if (entry.pubkey === key && markOf(entry, id)) {
        await of.log.put(READ, null, own.secretKey, entry.at);
      }
    }
  };

  const look = (id: string, entries: HistoryEntry[]): Map<string, number> => {
    const marks = entries.flatMap((entry) => markOf(entry, id) ?? []);
    const messages = chat.messages(id);
    const others = (chat.conversation(id)?.members ?? []).filter((m) => m !== chat.pubkey);
    return new Map(
      others.map((member) => [
        member,
        Math.max(
          newestOf(messages, (author) => author === member),
          ...marks.filter((m) => m.pubkey === member).map((m) => m.readAt)
        ),
      ])
    );
  };

  const run = async (): Promise<void> => {
    for (const { conversation } of await chat.list()) {
      const { id, closed } = conversation;
      const { write, read } = places(id);
      const [sends, sees] = [write.includes('community'), read.includes('community')];
      const isMeant = !closed && hasPrivateSpace(chat, conversation) && (sends || sees);
      if (!isMeant && !followed.has(id)) continue;
      const of = await follow(id);
      if (!of) continue;
      const entries = await of.log.entries();
      if (!sends) await takeBack(id, of, entries);
      else if (!closed) await send(id, of, entries);
      const upTo = sees ? look(id, entries) : new Map<string, number>();
      const isNew = JSON.stringify([...upTo]) !== JSON.stringify([...of.upTo]);
      of.upTo = upTo;
      if (!isMeant) unfollow(id);
      if (isNew) options.onChange();
    }
    for (const id of [...followed.keys()]) if (!chat.conversation(id)) unfollow(id);
  };

  // One after another; changes meanwhile are one more run
  let working: Promise<void> = Promise.resolve();
  let isWaiting = false;
  function update(): void {
    if (isWaiting || stopped) return;
    isWaiting = true;
    working = working
      .then(() => {
        isWaiting = false;
        return stopped ? undefined : run();
      })
      // Offline, or a refused signature: tried again with the next change
      .catch(() => undefined);
  }
  const unsubscribe = chat.subscribe(update);
  update();

  return {
    readers: ({ conversation, created_at }) =>
      [...(followed.get(conversation)?.upTo ?? [])].flatMap(([member, upTo]) =>
        upTo >= created_at ? [member] : []
      ),
    update,
    stop: () => {
      stopped = true;
      unsubscribe();
      for (const id of [...followed.keys()]) unfollow(id);
    },
  };
}
