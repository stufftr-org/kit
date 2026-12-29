/**
 * A group's shared history (Marmot), when an admin turned it on: each member's app keeps the
 * messages it sends where the group's keys open them, so devices and people added later can read
 * them. Anyone with the keys could write there, so messages are signed: the account signs, once,
 * that a key of this browser is its own.
 */

import { bytesToHex, hexToBytes, isHex } from '@stufftr/core/helpers/hex';
import type { Result } from '@stufftr/core/helpers/result';
import type { StoreChoice } from '@stufftr/core/helpers/stores';
import type { SettingsStore } from '@stufftr/local';
import type { SignedEvent } from '@stufftr/signer';
import { generateSecretKey, getPublicKey, verifyEvent } from 'nostr-tools/pure';
import type { Chat } from './chat';
import { isExpired } from './disappearing';
import { type GroupKeys, isKeyMessage } from './groupKeys';
import { type HistoryEntry, type HistoryLog, historyLog, type OpenRows } from './historyLog';
import { inParts } from './historyParts';
import { parseRumor } from './rumor';
import type { ChatMessage } from './types';

const PROOF = 'stufftr/chat-history-key';

/** The account's word that a key is its own */
export const isProof = (event: SignedEvent | undefined, key: string): event is SignedEvent =>
  event?.kind === 30078 &&
  Array.isArray(event.tags) &&
  event.tags.some((t) => t[0] === 'd' && t[1] === `${PROOF}/${key}`) &&
  verifyEvent(event);

interface Page {
  conversation: string;
  proof: SignedEvent;
  messages: ChatMessage[];
}

/** The messages of an entry, if their author wrote it for this chat */
export function messagesOf(
  { pubkey, value }: { pubkey: string; value: unknown },
  conversation: string
): ChatMessage[] {
  const page = value as Partial<Page> | null;
  if (page?.conversation !== conversation || !Array.isArray(page.messages)) return [];
  const { proof } = page;
  if (!isProof(proof, pubkey)) return [];
  return page.messages.flatMap((message) => {
    const rumor = parseRumor(JSON.stringify(message));
    return rumor && rumor.pubkey === proof.pubkey
      ? [{ ...rumor, conversation, state: 'sent' }]
      : [];
  });
}

const keyName = (chat: Chat): string => `chat:${chat.pubkey}:history-key`;

/** The key `historyKey` made before, without asking the signer */
export async function keptKey(chat: Chat, settings: SettingsStore) {
  const kept = (await settings.get(keyName(chat))) as { key?: string; proof?: unknown } | undefined;
  const secretKey = isHex(kept?.key, 32) ? hexToBytes(kept.key) : undefined;
  return secretKey && kept?.proof ? { secretKey, proof: kept.proof as SignedEvent } : undefined;
}

/** This browser's key for what it shares with groups, with the account's proof; the signer may ask once */
export async function historyKey(chat: Chat, settings: SettingsStore) {
  const kept = await keptKey(chat, settings);
  if (kept) return kept;
  const secretKey = generateSecretKey();
  const key = bytesToHex(secretKey);
  const proof = await chat.signer.signEvent({
    kind: 30078,
    created_at: Math.floor(Date.now() / 1000),
    tags: [['d', `${PROOF}/${getPublicKey(secretKey)}`], ['-']],
    content: '',
  });
  await settings.set(keyName(chat), { key, proof: JSON.parse(JSON.stringify(proof)) });
  return { secretKey, proof };
}

export interface SharedHistory {
  update: () => Promise<void>;
  stop: () => void;
}

export function sharedHistory(
  chat: Chat,
  conversation: string,
  keys: GroupKeys,
  options: {
    open: OpenRows;
    settings: SettingsStore;
    /** Where the user has their messages here: with the group, and whether they read it */
    places: () => StoreChoice;
    onChange: () => void;
  }
): SharedHistory {
  const log: HistoryLog = historyLog(keys, options.open);
  const unsubscribe = log.onChange(options.onChange);
  const saved = new Set<string>();
  const put = async (
    messages: ChatMessage[],
    { name, at }: { name: string; at?: string } = { name: `messages/${messages[0]?.id}` }
  ): Promise<Result<void>> => {
    const { secretKey, proof } = await historyKey(chat, options.settings);
    const page: Page = { conversation, proof, messages };
    return log.put(name, page, secretKey, at);
  };
  /** Rewrites this browser's pages with only the messages that stay */
  const rewrite = async (
    entries: HistoryEntry[],
    stays: (message: ChatMessage) => boolean
  ): Promise<void> => {
    const own = await keptKey(chat, options.settings);
    if (!own) return;
    const mine = getPublicKey(own.secretKey);
    for (const entry of entries.filter((e) => e.pubkey === mine)) {
      const all = messagesOf(entry, conversation);
      const left = all.filter(stays);
      if (left.length < all.length) await put(left, entry);
    }
  };
  return {
    update: async () => {
      const since = keys.history();
      if (!since) return;
      const entries = await log.entries();
      const { write, read } = options.places();
      const isSharing = write.includes('community');
      const of = chat.conversation(conversation);
      const at = Math.floor(Date.now() / 1000);
      if (!isSharing) await rewrite(entries, () => false);
      else if (of?.disappearAfter) await rewrite(entries, (m) => !isExpired(m, of, at));
      const kept = entries.flatMap((entry) => messagesOf(entry, conversation));
      if (read.includes('community')) chat.restore(kept);
      if (!isSharing) return saved.clear();
      for (const m of kept) saved.add(m.id);
      const own = chat
        .messages(conversation)
        .filter((m) => m.pubkey === chat.pubkey && m.state === 'sent' && m.created_at >= since)
        .filter((m) => !saved.has(m.id) && !isKeyMessage(m));
      for (const part of inParts(own)) {
        const put_ = await put(part);
        if (put_.success) for (const m of part) saved.add(m.id);
      }
    },
    stop: () => {
      unsubscribe();
      log.stop();
    },
  };
}
