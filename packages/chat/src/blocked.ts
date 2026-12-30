/**
 * The people the user blocked: nothing they send shows, in any chat. The user's mute list on Nostr
 * says who (`muteList`); a copy on this device hides them before the relays answer, and offline.
 */

import { isObject } from '@stufftr/core/helpers/json';
import { fail, type Result } from '@stufftr/core/helpers/result';
import type { SettingsStore } from '@stufftr/local';
import { isShownMessage, REACTION_KIND } from './messages';
import type { MutedPeople, MuteList } from './muteList';
import { isOneToOne } from './security';
import { CHAT_PREFIX } from './settings';
import type { ChatMessage, Conversation } from './types';

export interface Blocked {
  has: (pubkey: string) => boolean;
  set: (pubkey: string, isBlocked: boolean) => Promise<Result<void>>;
  /** Whether the message is one of theirs that would show; what apps need (a group's keys) isn't */
  hides: (message: ChatMessage) => boolean;
  /** Whether it is the user's chat with a blocked person alone */
  isWith: (conversation: Conversation) => boolean;
}

interface BlockedOptions {
  pubkey: string;
  store: SettingsStore;
  /** Without it, nobody can be blocked */
  list?: MuteList;
  changed: () => void;
}

export async function blockedPeople(options: BlockedOptions): Promise<Blocked> {
  const { pubkey: self, store, list, changed } = options;
  const name = `${CHAT_PREFIX}${self}:blocked`;
  const stored = await store.get(name);
  const kept = isObject(stored) ? (stored as { people?: unknown; at?: unknown }) : {};
  let at = Number(kept.at) || 0;
  let people: ReadonlySet<string> = new Set(
    Array.isArray(kept.people) ? kept.people.filter((p): p is string => typeof p === 'string') : []
  );

  const take = async (found: MutedPeople): Promise<void> => {
    // An older list, from a relay that lags
    if (found.at < at) return;
    // What can't be read now was known before, maybe
    const next = new Set(found.isWhole ? found.people : [...people, ...found.people]);
    // One doesn't block oneself, whatever another app wrote
    next.delete(self);
    const isSame = next.size === people.size && [...next].every((p) => people.has(p));
    if (isSame && found.at === at) return;
    people = next;
    at = found.at;
    if (!isSame) changed();
    await store.set(name, { people: [...next], at });
  };
  // One after another: each change builds on the list the one before wrote
  let working: Promise<unknown> = Promise.resolve(list?.read())
    .then((found) => found && take(found))
    .catch(() => undefined);

  const has = (pubkey: string): boolean => people.has(pubkey);
  const change = async (pubkey: string, isBlocked: boolean): Promise<Result<void>> => {
    if (!list || pubkey === self) return fail("They can't be blocked here");
    const changedList = await list.change(pubkey, isBlocked, at);
    if (!changedList.success) return changedList;
    await take(changedList.data);
    return { success: true, data: undefined };
  };
  return {
    has,
    set: (pubkey, isBlocked) => {
      const done = working.then(() => change(pubkey, isBlocked));
      working = done.catch(() => undefined);
      return done;
    },
    hides: ({ pubkey, kind }) => has(pubkey) && (isShownMessage(kind) || kind === REACTION_KIND),
    isWith: (conversation) => isOneToOne(conversation) && conversation.members.some(has),
  };
}
