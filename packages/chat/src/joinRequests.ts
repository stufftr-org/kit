/**
 * Asking to join a group from its public page (#803): the asker sends its admins a private message,
 * an admin adds them to the group and says so. A page names the group as its author wrote it, never
 * the group's id or members.
 */

import { fail, ok, type Result } from '@stufftr/core/helpers/result';
import { isWebUrl } from '@stufftr/core/helpers/url';
import type { Chat } from './chat';
import { typedContent, typedMessage } from './messages';
import { openConversation } from './openConversation';
import { isAtLeast, isOneToOne, isWithPeople, startsWithPeople } from './security';
import type { ChatMessage, ChatTransport, Conversation, MessageDraft } from './types';

const REQUEST = 'stufftr/join-request';
const ANSWER = 'stufftr/join-answer';

export interface JoinRequest {
  /** The group's name, as the page calls it */
  group: string;
  /** The page they asked on */
  page?: string;
  /** The page's public list of people, `30000:<pubkey>:<name>` */
  list?: string;
  /** The asker's app can be added to a group now */
  ready: boolean;
}

const LONGEST_NAME = 100;
const readText = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() ? value.trim() : undefined;

/** The request a message is, if it is one: written by a stranger, so read carefully */
export function joinRequestOf(message: Pick<ChatMessage, 'tags'>): JoinRequest | undefined {
  const content = typedContent(message);
  if (content?.type !== REQUEST || typeof content.data !== 'object') return undefined;
  const { group, page, list, ready } = (content.data ?? {}) as Record<string, unknown>;
  const name = readText(group)?.slice(0, LONGEST_NAME);
  if (!name) return undefined;
  const [address, url] = [readText(list), readText(page)];
  return {
    group: name,
    ...(url && isWebUrl(url) ? { page: url } : {}),
    ...(address ? { list: address } : {}),
    ready: ready === true,
  };
}

/** `text`: what the admin reads, also in apps that don't know requests */
export const joinRequest = (request: JoinRequest, text: string): MessageDraft =>
  typedMessage({ type: REQUEST, data: request }, text);

/** Sends it to each admin, in the private chat with them; fails when none got it */
export async function askToJoin(
  chat: Chat,
  admins: readonly string[],
  draft: MessageDraft
): Promise<Result<void>> {
  // Every private messages app reads NIP-17, on each of the admin's devices
  const transport = chat.transports.some((t) => t.id === 'nip17') ? 'nip17' : 'auto';
  const sent: Array<Result<unknown>> = [];
  for (const admin of admins) {
    const opened = await openConversation(chat, { members: [admin], transport });
    if (opened.type === 'open') sent.push(await chat.send(opened.conversation.id, draft));
    else sent.push(fail(opened.type === 'error' ? opened.error : "They can't be written to"));
  }
  return sent.some((s) => s.success) ? ok(undefined) : fail(sent.find((s) => !s.success)?.error);
}

export interface JoinState {
  /** When the user asked last (s) */
  askedAt: number;
  /** An admin said that they added them */
  isAdded: boolean;
}

/** Whether the user asked these admins to join `group` already, and what came of it */
export async function joinStateOf(
  chat: Chat,
  admins: readonly string[],
  group: string
): Promise<JoinState | undefined> {
  const messages = (await chat.list())
    .filter(({ conversation: c }) => isOneToOne(c) && c.members.some((m) => admins.includes(m)))
    .flatMap(({ conversation }) => chat.messages(conversation.id));
  const asked = messages.filter(
    (m) =>
      m.pubkey === chat.pubkey && m.state !== 'failed' && joinRequestOf(m)?.group === group.trim()
  );
  if (asked.length === 0) return undefined;
  const ids = asked.map((m) => m.id);
  const isAdded = messages.some(
    (m) => admins.includes(m.pubkey) && ids.includes(answeredBy(m) ?? '')
  );
  return { askedAt: Math.max(...asked.map((m) => m.created_at)), isAdded };
}

/** The request a message answers: they were added */
const answeredBy = (message: ChatMessage): string | undefined => {
  const content = typedContent(message);
  const { request } = (content?.type === ANSWER ? (content.data ?? {}) : {}) as {
    request?: unknown;
  };
  return readText(request);
};

/**
 * Whether the user may answer it: somebody else's request, in their private chat with the user.
 * Anywhere else others could answer it too, or it isn't sure who asks.
 */
export const canAnswer = (
  chat: Chat,
  conversation: Conversation,
  message: ChatMessage
): boolean => {
  const level = chat.transports.find((t) => t.id === conversation.transport)?.level ?? 'public';
  return message.pubkey !== chat.pubkey && isOneToOne(conversation) && isAtLeast(level, 'basic');
};

/** Whether the user added who sent this request */
export const isAccepted = (chat: Chat, message: ChatMessage): boolean =>
  chat
    .messages(message.conversation)
    .some((m) => m.pubkey === chat.pubkey && answeredBy(m) === message.id);

/** The user's open groups that people are added to; not their chats with one person, nor their notes */
async function openGroups(chat: Chat): Promise<Conversation[]> {
  return (await chat.list()).flatMap(({ conversation: c }) => {
    const transport = chat.transports.find((t) => t.id === c.transport);
    const isGroup = isWithPeople(c) && (!!c.title || c.members.length > 2);
    return isGroup && transport?.capabilities.invite && !c.closed ? [c] : [];
  });
}

/** The groups the user may add somebody to */
export const groupsToAddTo = async (chat: Chat): Promise<Conversation[]> =>
  (await openGroups(chat)).filter((c) => c.admins?.includes(chat.pubkey));

/**
 * The user's group a page means with its name and admins (#1058): the first of the user's list that
 * is called so and has one of the page's admins as its admin. Anybody can give a group a name, so
 * the name alone isn't enough. Looked for on this device only, nobody is told
 */
export const groupOfPage = async (
  chat: Chat,
  admins: readonly string[],
  group: string
): Promise<Conversation | undefined> =>
  (await openGroups(chat)).find(
    (c) =>
      c.title?.trim() === group.trim() &&
      c.admins?.some((admin) => admins.includes(admin) && c.members.includes(admin))
  );

/** Starts it with the user alone in it (`groupTransport`) */
export async function startGroupOfPage(chat: Chat, group: string): Promise<Result<Conversation>> {
  const transport = groupTransport(chat);
  return transport
    ? chat.create(transport.id, { members: [], title: group.trim() })
    : fail('This app has no groups people can be added to');
}

/** The most secure transport of groups that people are added to later */
export const groupTransport = (chat: Chat): ChatTransport | undefined =>
  chat.transports
    .filter((t) => startsWithPeople(t) && t.capabilities.invite)
    .reduce<ChatTransport | undefined>(
      (best, t) => (best && isAtLeast(best.level, t.level) ? best : t),
      undefined
    );

/** Adds who asked to the group, and tells them */
export async function acceptJoin(
  chat: Chat,
  message: ChatMessage,
  group: string,
  text: string
): Promise<Result<void>> {
  const added = await chat.invite(group, message.pubkey);
  if (!added.success) return added;
  // They see the group in their chats even when this doesn't reach them
  await chat.send(
    message.conversation,
    typedMessage({ type: ANSWER, data: { request: message.id } }, text)
  );
  return ok(undefined);
}
