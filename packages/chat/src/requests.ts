/**
 * Requests: the first messages of somebody the user doesn't know, and their invitations. They stay
 * out of the user's chats until the user accepts them, or answers. Known is whom they follow and who
 * is in one of their private chats.
 */

import { ok } from '@stufftr/core/helpers/result';
import { isWithPeople } from './security';
import type { ChatSettings } from './settings';
import type { ConversationSummary } from './summary';
import type {
  ChatMessage,
  ChatTransport,
  Conversation,
  Result,
  TransportId,
  TransportSession,
} from './types';

/** The settings of the list's "Requests": folded, and muted as a chat is */
export const REQUESTS_ID = 'requests';

export interface RequestActions {
  /**
   * Not in `list`: chats that people the user doesn't know started, or invite them to. Each has one
   * `unread` until it's opened, however much they write
   */
  requests: () => Promise<ConversationSummary[]>;
  /** The user wants the chat: it's joined where they were invited, and in `list` from now on */
  accept: (id: string) => Promise<Result<void>>;
  /** Not in `list` nor `requests` anymore, on all the user's devices. Nobody is told */
  decline: (id: string) => Promise<Result<void>>;
}

/** Muted until the user turns it on: a stranger can't call for attention by writing */
const requestsSettings = (kept: ChatSettings): ChatSettings =>
  kept.muted === undefined && kept.mutedUntil === undefined ? { ...kept, muted: true } : kept;

/** Not opened yet: it counts and notifies once, not again for each message before the answer */
export const isNewRequest = (
  { invitedBy, invitedAt = 0 }: Conversation,
  { request, readAt = 0 }: ChatSettings
): boolean => request === 'pending' && (invitedBy ? invitedAt > readAt : readAt === 0);

interface RequestsContext {
  pubkey: string;
  conversations: ReadonlyMap<string, Conversation>;
  messages: ReadonlyMap<string, ReadonlyMap<string, ChatMessage>>;
  transportOf: (id: TransportId) => ChatTransport | undefined;
  read: (conversation: string) => Promise<ChatSettings>;
  /** Never known: what blocked people send or invite to isn't wanted by itself */
  isBlocked: (pubkey: string) => boolean;
  /** Whether the user knows this person, whoever they chat with */
  knows: (pubkey: string) => Promise<boolean>;
  /** A person turned out to be known */
  changed: () => void;
}

type People = () => Promise<ReadonlySet<string>>;

export interface Requests {
  /** The people of the user's private chats, looked up once, when first needed */
  people: () => People;
  /** A chat's settings, with `request: 'pending'` while it waits for the user's answer */
  settings: (conversation: string, people?: People) => Promise<ChatSettings>;
  /** What the user says to an invitation by `from`, or undefined: they are asked */
  answerTo: (conversation: string, from: string) => Promise<'accepted' | 'declined' | undefined>;
}

export function chatRequests(context: RequestsContext): Requests {
  const { pubkey, conversations, messages, transportOf, read, isBlocked, knows, changed } = context;
  const known = new Map<string, boolean>();
  const asked = new Set<string>();

  const lookUp = async (person: string): Promise<boolean> => {
    const found = known.get(person) ?? (await knows(person).catch(() => false));
    known.set(person, found);
    return found;
  };
  /** By now: the list doesn't wait for relays, and changes when the answer comes */
  const isKnown = (person: string): boolean => {
    if (!known.has(person) && !asked.has(person)) {
      asked.add(person);
      void lookUp(person).then((found) => {
        if (found) changed();
      });
    }
    return known.get(person) ?? false;
  };

  const mayAsk = ({ invitedBy, transport }: Conversation): boolean =>
    !!invitedBy || !!transportOf(transport)?.fromAnyone;
  /** Who wants something of the user; nobody once the user wrote themselves */
  const askers = (conversation: Conversation): string[] => {
    const { id, invitedBy } = conversation;
    if (!mayAsk(conversation)) return [];
    if (invitedBy) return [invitedBy];
    const authors = [...(messages.get(id)?.values() ?? [])].map((m) => m.pubkey);
    return authors.includes(pubkey) ? [] : [...new Set(authors)];
  };

  /** A private chat with people that the user takes part in, whoever wrote it first */
  const isWanted = async (conversation: Conversation): Promise<boolean> => {
    const isPrivate = transportOf(conversation.transport)?.level !== 'public';
    if (!isPrivate || !isWithPeople(conversation) || conversation.invitedBy) return false;
    if (!mayAsk(conversation)) return true;
    const { request } = await read(conversation.id);
    return request ? request === 'accepted' : askers(conversation).length === 0;
  };
  const people = (): People => {
    let found: Promise<ReadonlySet<string>> | undefined;
    const find = async (): Promise<ReadonlySet<string>> => {
      const all = await Promise.all(
        [...conversations.values()].map(async (c) => ((await isWanted(c)) ? c.members : []))
      );
      return new Set(all.flat());
    };
    return () => {
      found ??= find();
      return found;
    };
  };

  const isFromKnown = async (
    { invitedBy }: Conversation,
    from: readonly string[],
    chatPeople: People
  ): Promise<boolean> => {
    if (invitedBy) return false; // known people's are joined by themselves (`answerTo`)
    const inChats = await chatPeople();
    return from.some((p) => !isBlocked(p) && (inChats.has(p) || isKnown(p)));
  };

  return {
    people,
    settings: async (id, chatPeople = people()) => {
      const { request, ...settings } = await read(id);
      if (id === REQUESTS_ID) return requestsSettings(settings);
      const conversation = conversations.get(id);
      if (!conversation || !mayAsk(conversation)) return settings;
      // Accepted on another device: this one still has to join
      if (request && !(request === 'accepted' && conversation.invitedBy))
        return { ...settings, request };
      const from = askers(conversation);
      const isWelcome = from.length === 0 || (await isFromKnown(conversation, from, chatPeople));
      return isWelcome ? settings : { ...settings, request: 'pending' };
    },
    answerTo: async (conversation, from) => {
      const isExpected =
        from === pubkey ||
        (!isBlocked(from) && ((await people()()).has(from) || (await lookUp(from))));
      const { request } = isExpected ? {} : await read(conversation);
      return isExpected ? 'accepted' : request === 'pending' ? undefined : request;
    },
  };
}

interface AnswerContext {
  of: (id: string) => { conversation: Conversation; session: TransportSession } | undefined;
  configure: (id: string, change: ChatSettings) => Promise<void>;
  drop: (id: string) => Promise<void>;
}

/** The user's answer to a request; an invitation is joined, or thrown away, first */
export const requestAnswer =
  ({ of, configure, drop }: AnswerContext) =>
  async (id: string, request: 'accepted' | 'declined'): Promise<Result<void>> => {
    const at = of(id);
    const isInvited = !!at?.conversation.invitedBy;
    const act = isInvited && at.session[request === 'accepted' ? 'accept' : 'decline'];
    const done = act ? await act(at.conversation) : ok(undefined);
    if (!done.success) return done;
    await configure(id, { request });
    if (isInvited && request === 'declined') await drop(id);
    return done;
  };
