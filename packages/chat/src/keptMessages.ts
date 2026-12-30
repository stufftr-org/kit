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
  /** Puts the messages the store has in, at the start */
  restore: (stored: readonly ChatMessage[]) => void;
  /** Adds or replaces it; returns it as kept, and whether it's a new one with something to show */
  keep: (message: ChatMessage) => { kept: ChatMessage; isNew: boolean };
  /**
   * Someone else took away what `isHidden` says, also of what comes later, until it is called again
   * for that reason; returns the messages whose mark changes, for `keep`
   */
  hidden: (
    conversation: string,
    reason: HiddenReason,
    isHidden: (message: ChatMessage) => boolean
  ) => ChatMessage[];
  /** The conversation is gone from the device */
  forget: (conversation: string) => void;
}

/** Takes the messages `isGone` names out of memory; returns them by conversation */
export function takeMessages(
  all: KeptMessages['all'],
  isGone: (message: ChatMessage) => boolean
): Map<string, ChatMessage[]> {
  const taken = new Map<string, ChatMessage[]>();
  for (const [conversation, of] of all) {
    const gone = [...of.values()].filter(isGone);
    for (const { id } of gone) of.delete(id);
    if (gone.length > 0) taken.set(conversation, gone);
  }
  return taken;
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
  /** By conversation: what others took away, by why */
  const rules = new Map<string, Map<HiddenReason, (message: ChatMessage) => boolean>>();
  /** Why it is hidden. A mark from before the start stays until the transport says otherwise */
  const reasonOf = (message: ChatMessage): HiddenReason | undefined => {
    if (!isShownMessage(message.kind)) return undefined;
    const of = rules.get(message.conversation);
    for (const [reason, isHidden] of of ?? []) if (isHidden(message)) return reason;
    return message.hidden && !of?.has(message.hidden) ? message.hidden : undefined;
  };
  const marked = (message: ChatMessage, reason: HiddenReason | undefined): ChatMessage => {
    if (message.hidden === reason) return message;
    const { hidden: _, ...shown } = message;
    return reason ? { ...shown, hidden: reason } : shown;
  };
  const keep: KeptMessages['keep'] = (message) => {
    const of = all.get(message.conversation) ?? new Map<string, ChatMessage>();
    all.set(message.conversation, of);
    const before = of.get(message.id);
    // A copy that comes again doesn't know of the mark
    const known = marked(emptied(message), message.hidden ?? before?.hidden);
    const kept = marked(known, reasonOf(known));
    const isNew = !before && !isGone(message);
    of.set(message.id, kept);
    // Not while it's on its way: others would still have what is gone here
    const { kind, state } = message;
    if (kind === DELETION_KIND && state !== 'sending' && state !== 'failed') empty(message, of);
    return { kept, isNew };
  };
  return {
    all,
    restore: (stored) => {
      for (const message of stored) {
        const { kept } = keep(message);
        if (kept !== message) void store.putMessage(kept);
      }
    },
    keep,
    hidden: (conversation, reason, isHidden) => {
      const of = rules.get(conversation) ?? new Map();
      rules.set(conversation, of.set(reason, isHidden));
      return [...(all.get(conversation)?.values() ?? [])].filter((m) => m.hidden !== reasonOf(m));
    },
    forget: (conversation) => {
      all.delete(conversation);
      rules.delete(conversation);
    },
  };
}
