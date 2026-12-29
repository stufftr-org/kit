/**
 * A group's shared history (Marmot), when an admin turned it on: each member's app keeps the
 * messages it sends where the group's keys open them, so devices and people added later can read
 * them. Anyone with the keys could write there, so messages are signed: the account signs, once,
 * that a key of this browser is its own.
 */

import { bytesToHex, hexToBytes, isHex } from '@stufftr/core/helpers/hex';
import type { StoreChoice } from '@stufftr/core/helpers/stores';
import type { SettingsStore } from '@stufftr/local';
import type { SignedEvent } from '@stufftr/signer';
import { generateSecretKey, getPublicKey, verifyEvent } from 'nostr-tools/pure';
import type { Chat } from './chat';
import { type GroupKeys, isKeyMessage } from './groupKeys';
import { type HistoryLog, historyLog, type OpenRows } from './historyLog';
import { messagePages } from './messagePages';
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
  const pages = messagePages(chat, log, {
    read: (entry) => messagesOf(entry, conversation),
    nameOf: ([first]) => `messages/${first?.id}`,
    put: async (name, messages, at) => {
      const { secretKey, proof } = await historyKey(chat, options.settings);
      return log.put(name, { conversation, proof, messages }, secretKey, at);
    },
    isMine: async ({ pubkey }) => {
      const own = await keptKey(chat, options.settings);
      return !!own && getPublicKey(own.secretKey) === pubkey;
    },
  });
  return {
    update: async () => {
      const since = keys.history();
      if (!since) return;
      const { write, read } = options.places();
      await pages.read(() => ({ reads: read.includes('community') }));
      if (!write.includes('community')) return pages.drop(conversation);
      // Everyone adds what they sent since it is on
      await pages.save(
        conversation,
        (m) =>
          m.pubkey === chat.pubkey &&
          m.state === 'sent' &&
          m.created_at >= since &&
          !isKeyMessage(m)
      );
    },
    stop: () => {
      unsubscribe();
      log.stop();
    },
  };
}
