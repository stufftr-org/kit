/**
 * A group's shared history (Marmot), when an admin turned it on: each member's app keeps the
 * messages it sends where the group's keys open them, so devices and people added later can read
 * them. Anyone with the keys could write there, so messages are signed: the account signs, once,
 * that a key of this browser is its own.
 */

import { bytesToHex, hexToBytes, isHex } from '@stufftr/core/helpers/hex';
import type { Result } from '@stufftr/core/helpers/result';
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
const isProof = (event: SignedEvent | undefined, key: string): event is SignedEvent =>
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

/** This browser's key for shared histories, with the account's proof; the signer may ask once */
async function historyKey(chat: Chat, settings: SettingsStore) {
  const name = `chat:${chat.pubkey}:history-key`;
  const kept = (await settings.get(name)) as { key?: string; proof?: unknown } | undefined;
  const keptKey = isHex(kept?.key, 32) ? hexToBytes(kept.key) : undefined;
  if (keptKey && kept?.proof) return { secretKey: keptKey, proof: kept.proof as SignedEvent };
  const secretKey = generateSecretKey();
  const key = bytesToHex(secretKey);
  const proof = await chat.signer.signEvent({
    kind: 30078,
    created_at: Math.floor(Date.now() / 1000),
    tags: [['d', `${PROOF}/${getPublicKey(secretKey)}`], ['-']],
    content: '',
  });
  await settings.set(name, { key, proof: JSON.parse(JSON.stringify(proof)) });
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
  options: { open: OpenRows; settings: SettingsStore; onChange: () => void }
): SharedHistory {
  const log: HistoryLog = historyLog(keys, options.open);
  const unsubscribe = log.onChange(options.onChange);
  const saved = new Set<string>();
  const put = async (
    messages: ChatMessage[],
    name = `messages/${messages[0]?.id}`
  ): Promise<Result<void>> => {
    const { secretKey, proof } = await historyKey(chat, options.settings);
    const page: Page = { conversation, proof, messages };
    return log.put(name, page, secretKey);
  };
  /** Rewrites the user's own pages without the messages whose time is up */
  const dropExpired = async (entries: HistoryEntry[]): Promise<void> => {
    const at = Math.floor(Date.now() / 1000);
    const { secretKey } = await historyKey(chat, options.settings);
    const mine = getPublicKey(secretKey);
    for (const entry of entries.filter((e) => e.pubkey === mine)) {
      const all = messagesOf(entry, conversation);
      const left = all.filter((m) => !isExpired(m, chat.conversation(conversation), at));
      if (left.length < all.length) await put(left, entry.name);
    }
  };
  return {
    update: async () => {
      const since = keys.history();
      if (!since) return;
      const entries = await log.entries();
      if (chat.conversation(conversation)?.disappearAfter) await dropExpired(entries);
      const kept = entries.flatMap((entry) => messagesOf(entry, conversation));
      for (const m of kept) saved.add(m.id);
      chat.restore(kept);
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
