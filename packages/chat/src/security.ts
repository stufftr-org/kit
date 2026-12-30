/**
 * Which transport a private chat uses: the most secure one everyone can use. Never a weaker one
 * silently: when someone can't use the best one, the user decides (`needsChoice`).
 */

import type { Chat } from './chat';
import type { ChatMessages } from './chatMessages';
import type {
  ChatTransport,
  Conversation,
  SecurityLevel,
  TransportId,
  TransportSession,
} from './types';

const RANK: Record<SecurityLevel, number> = { public: 0, basic: 1, high: 2 };

export const isAtLeast = (level: SecurityLevel, min: SecurityLevel): boolean =>
  RANK[level] >= RANK[min];

/** Whether it is a chat with its members, and not a community's channel, which anyone may join */
export const isWithPeople = (conversation: Pick<Conversation, 'community'>): boolean =>
  !conversation.community;

/** Whether it is the chat of two people */
export const isOneToOne = (conversation: Pick<Conversation, 'community' | 'members'>): boolean =>
  isWithPeople(conversation) && conversation.members.length === 2;

/** Whether new private chats with people can go over it; communities are made in another way */
export const startsWithPeople = ({ level, capabilities }: ChatTransport): boolean =>
  level !== 'public' &&
  (capabilities.create.includes('dm') || capabilities.create.includes('group'));

/**
 * Whether a conversation can have a private space (`groupSpace`, #691): end-to-end encrypted,
 * with members (Marmot, NIP-17 groups and one-to-one chats); not channels or relay groups, whose
 * messages others can read, nor a community's, which has no key for it yet (#543)
 */
export function hasPrivateSpace(chat: Chat, conversation: Conversation): boolean {
  const transport = chat.transports.find((t) => t.id === conversation.transport);
  return (
    !!transport &&
    isAtLeast(transport.level, 'basic') &&
    isWithPeople(conversation) &&
    conversation.members.length > 1
  );
}

/** A private transport and whom it reaches */
export interface TransportOption {
  id: TransportId;
  level: SecurityLevel;
  /** The members it can't write to */
  missing: readonly string[];
}

/** The transports a private chat with these people can use, and whom each doesn't reach */
export const transportOptions = (
  transports: readonly ChatTransport[],
  sessions: ReadonlyMap<TransportId, TransportSession>,
  members: readonly string[]
): Promise<TransportOption[]> =>
  Promise.all(
    transports
      .filter((t) => startsWithPeople(t) && sessions.has(t.id))
      .map(async ({ id, level }) => {
        const reached = (await sessions.get(id)?.reaches?.(members)) ?? members;
        return { id, level, missing: members.filter((m) => !reached.includes(m)) };
      })
  );

export interface SecurityPolicy {
  /** The lowest level allowed (default `basic`: any private transport) */
  minSecurity?: SecurityLevel;
  /** Whether the user may choose a less secure transport than the best (default true) */
  allowDowngrade?: boolean;
  /** The user's default for new chats: `auto` (the most secure), or a transport's id */
  preferred?: TransportId | 'auto';
}

export type TransportChoice =
  /** Use this one */
  | { type: 'use'; transport: TransportId; level: SecurityLevel }
  /**
   * The best one doesn't reach `missing`: invite them to an app that has it, or let the user
   * continue with one of `alternatives`
   */
  | {
      type: 'needsChoice';
      best: TransportId;
      missing: readonly string[];
      alternatives: readonly TransportOption[];
    }
  | { type: 'none' };

export function chooseTransport(
  options: readonly TransportOption[],
  policy: SecurityPolicy = {}
): TransportChoice {
  const min = policy.minSecurity ?? 'basic';
  const allowed = options
    .filter((o) => o.level !== 'public' && isAtLeast(o.level, min))
    .sort((a, b) => RANK[b.level] - RANK[a.level]);
  const best = allowed[0];
  if (!best) return { type: 'none' };
  const use = (o: TransportOption): TransportChoice => ({
    type: 'use',
    transport: o.id,
    level: o.level,
  });
  // The user's own default counts as their choice, where downgrades are allowed
  const preferred = allowed.find((o) => o.id === policy.preferred);
  const mayPrefer = preferred?.level === best.level || policy.allowDowngrade !== false;
  if (preferred && preferred.missing.length === 0 && mayPrefer) return use(preferred);
  const same = allowed.find((o) => o.level === best.level && o.missing.length === 0);
  if (same) return use(same);
  return {
    type: 'needsChoice',
    best: best.id,
    missing: best.missing,
    alternatives:
      policy.allowDowngrade === false
        ? []
        : allowed.filter((o) => o.level !== best.level && o.missing.length === 0),
  };
}

/** A more secure transport every member can use by now, to offer the user */
export const upgradeFor = (
  current: SecurityLevel,
  options: readonly TransportOption[]
): TransportOption | undefined =>
  current === 'public'
    ? undefined
    : options
        .filter((o) => o.missing.length === 0 && RANK[o.level] > RANK[current])
        .sort((a, b) => RANK[b.level] - RANK[a.level])[0];

const isNew = (id: TransportId): boolean => id === 'marmot' || id === 'concord';

/** "Marmot (experimental)": the transport's name, and that it's new where it is */
export const transportName = (id: TransportId, m: ChatMessages): string =>
  `${m.transports[id] ?? id}${isNew(id) ? ` (${m.experimental})` : ''}`;
