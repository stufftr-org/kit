/** Which chats a list shows */

import { communityId } from './communities';
import { conversationName } from './people';
import { isWithPeople } from './security';
import type { ConversationSummary } from './summary';

export interface ChatFilter {
  /** Only chats over these transports */
  transports?: readonly string[];
  unread?: boolean;
  /** Only chats with all of these people (hex), e.g. from a NIP-51 list's `p` tags */
  members?: readonly string[];
  /** Only chats with anyone of these people */
  anyOf?: readonly string[];
  archived?: boolean;
  /** Only chats with a blocked person; else none of them */
  blocked?: boolean;
  /** Only this community's channels: `<transport>:<its id>` */
  community?: string;
}

/** `nip17,unread`: transports and `unread`, `archived` or `blocked`, as an attribute lists them */
export function parseChatFilter(text: string): ChatFilter {
  const words = text.split(/[\s,]+/).filter(Boolean);
  const flags = ['unread', 'archived', 'blocked'];
  const transports = words.filter((word) => !flags.includes(word));
  return {
    ...(transports.length > 0 ? { transports } : {}),
    ...(words.includes('unread') ? { unread: true } : {}),
    ...(words.includes('archived') ? { archived: true } : {}),
    ...(words.includes('blocked') ? { blocked: true } : {}),
  };
}

export const matchesFilter = (
  { conversation, settings, unread, threads, isBlocked = false }: ConversationSummary,
  filter: ChatFilter
): boolean =>
  (settings.archived ?? false) === (filter.archived ?? false) &&
  isBlocked === (filter.blocked ?? false) &&
  (!filter.unread || unread > 0 || !!settings.unread || threads.some((t) => t.unread > 0)) &&
  (!filter.transports || filter.transports.includes(conversation.transport)) &&
  (!filter.community || filter.community === communityId(conversation)) &&
  (filter.members ?? []).every((m) => conversation.members.includes(m)) &&
  (!filter.anyOf || filter.anyOf.some((m) => conversation.members.includes(m)));

export const matchesSearch = (
  { conversation, settings, lastText }: ConversationSummary,
  query: string,
  pubkey: string,
  nicknames?: Readonly<Record<string, string>>
): boolean => {
  const custom = conversationName(conversation, pubkey, '', { title: settings.title, nicknames });
  const original = conversationName(conversation, pubkey, '');
  return `${custom} ${original} ${lastText}`.toLowerCase().includes(query.trim().toLowerCase());
};

/**
 * The chats whose people have another chat too (e.g. over NIP-17 and Marmot): the list names their
 * transport, as their messages can't be mixed
 */
export function withSamePeople(list: readonly ConversationSummary[]): Set<string> {
  const key = ({ conversation: c, level }: ConversationSummary) =>
    level === 'public' || !isWithPeople(c) || c.title || c.members.length === 0
      ? c.id
      : [...c.members].sort().join('+');
  const counts = new Map<string, number>();
  for (const summary of list) counts.set(key(summary), (counts.get(key(summary)) ?? 0) + 1);
  return new Set(list.filter((s) => (counts.get(key(s)) ?? 0) > 1).map((s) => s.conversation.id));
}
