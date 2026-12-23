/**
 * The messages the chat has in memory. What an author deleted is really gone from the device: only that there was a message stays, so a
 * copy that comes again (from a relay, a shared history) doesn't bring it back.
 */

import { DELETION_KIND } from '@stufftr/core/nostr/event';
import { EDIT_KIND, isShownMessage } from './messages';
import type { ChatStore } from './store';
import { MS_TAG } from './timeline';
import type { ChatMessage, HiddenReason } from './types';

/** Where a message belongs (its thread, its place in the order); others may hold its text or a file's key */
const PLACE = new Set(['e', 'E', 'k', 'K', 'p', 'P', 'h', MS_TAG]);

const targets = ({ tags }: ChatMessage): string[] =>
  tags.flatMap(([name, id]) => (name === 'e' && id ? [id] : []));

const key = (author: string, id: string): string => `${author}:${id}`;

export interface KeptMessages {
  /** By conversation, then by id */
  all: Map<string, Map<string, ChatMessage>>;
  /** Adds or replaces it; returns it as kept, and whether it's a new one with something to show */
  keep: (message: ChatMessage) => { kept: ChatMessage; isNew: boolean };
  /** Those someone else took away, marked so */
  hidden: (
    conversation: string,
    reason: HiddenReason,
    isHidden: (message: ChatMessage) => boolean
  ) => ChatMessage[];
}

export function createKeptMessages(store: Pick<ChatStore, 'putMessage'>): KeptMessages {
  const all: KeptMessages['all'] = new Map();
  const deleted = new Set<string>();
  const isGone = (m: ChatMessage): boolean =>
    m.kind === EDIT_KIND
      ? targets(m).some((id) => deleted.has(key(m.pubkey, id)))
      : m.kind !== DELETION_KIND && deleted.has(key(m.pubkey, m.id));
  /** Without its content if its author deleted it */
  const emptied = (message: ChatMessage): ChatMessage => {
    if (!isGone(message)) return message;
    const tags = message.tags.filter(([name = '']) => PLACE.has(name));
    if (message.content === '' && tags.length === message.tags.length) return message;
    return { ...message, content: '', tags };
  };
  const empty = (deletion: ChatMessage, of: Map<string, ChatMessage>): void => {
    for (const id of targets(deletion)) deleted.add(key(deletion.pubkey, id));
    for (const message of [...of.values()].filter((m) => m.pubkey === deletion.pubkey)) {
      const left = emptied(message);
      if (left === message) continue;
      of.set(left.id, left);
      void store.putMessage(left);
    }
  };
  return {
    all,
    keep: (message) => {
      const of = all.get(message.conversation) ?? new Map<string, ChatMessage>();
      all.set(message.conversation, of);
      const kept = emptied(message);
      const isNew = !of.has(message.id) && !isGone(message);
      of.set(message.id, kept);
      // Not while it's on its way: others would still have what is gone here
      const { kind, state } = message;
      if (kind === DELETION_KIND && state !== 'sending' && state !== 'failed') empty(message, of);
      return { kept, isNew };
    },
    hidden: (conversation, reason, isHidden) =>
      [...(all.get(conversation)?.values() ?? [])]
        .filter((m) => m.hidden !== reason && isShownMessage(m.kind) && isHidden(m))
        .map((m) => ({ ...m, hidden: reason })),
  };
}
