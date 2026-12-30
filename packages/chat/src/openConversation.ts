/** Finding or starting the conversation an app asks for, by its parameters */

import { fail, ok, type Result } from '@stufftr/core/helpers/result';
import { toPubkey } from '@stufftr/signer';
import type { Chat } from './chat';
import { isAtLeast, isWithPeople, type SecurityPolicy, type TransportChoice } from './security';
import type {
  ChatTransport,
  Conversation,
  MessageDraft,
  SecurityLevel,
  TransportId,
} from './types';

export interface ConversationRequest extends SecurityPolicy {
  /** Default `auto`: the most secure one everyone can use */
  transport?: TransportId | 'auto';
  /** A conversation's id, a group or channel, or people (hex or npub, separated by commas) */
  target?: string;
  /** People to start a chat with */
  members?: readonly string[];
  title?: string;
  /** Relays of a public channel, instead of the app's */
  relays?: readonly string[];
}

export type OpenedConversation =
  | { type: 'open'; conversation: Conversation }
  /** Not everyone can use the most secure transport: the user decides (`create` with theirs) */
  | { type: 'choose'; choice: Extract<TransportChoice, { type: 'needsChoice' }>; members: string[] }
  | { type: 'error'; error: Error }
  /**
   * An invite link: joining needs the user's click, then `chat.open(transport, target)`. `target`
   * holds the link's secret: don't show, log or keep it.
   */
  | { type: 'notJoined'; transport: TransportId; target: string }
  /** Nothing asked for */
  | { type: 'none' };

/** The people a text lists, or undefined when something in it isn't a person */
export const pubkeysFromText = (text: string): string[] | undefined => {
  const people = text.split(/[\s,+]+/).filter(Boolean);
  const pubkeys = people.flatMap((person) => toPubkey(person) ?? []);
  return people.length > 0 && pubkeys.length === people.length ? [...new Set(pubkeys)] : undefined;
};

const sameMembers = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((member) => b.includes(member));

/** Its id is a private chat's, but this device doesn't have it (yet: it may still be loading) */
const NOT_HERE = "This chat isn't on this device yet";
/** Its transport gives less than `minSecurity` asks for */
export const NOT_SECURE = 'This chat is not secure enough';

const error = (message: string): OpenedConversation => ({
  type: 'error',
  error: new Error(message),
});

/** The private chat that already exists with exactly these people, the most secure one */
export async function existingChat(
  chat: Chat,
  members: readonly string[],
  request: ConversationRequest = {}
): Promise<Conversation | undefined> {
  const all = [...new Set([...members, chat.pubkey])];
  const { transport = 'auto', minSecurity = 'basic' } = request;
  const found = (await chat.list()).filter(
    ({ conversation, level }) =>
      level !== 'public' &&
      isWithPeople(conversation) &&
      isAtLeast(level, minSecurity) &&
      (transport === 'auto' || conversation.transport === transport) &&
      sameMembers(conversation.members, all)
  );
  return (found.find((s) => s.level === 'high') ?? found[0])?.conversation;
}

const opened = (result: Result<Conversation>): OpenedConversation =>
  result.success
    ? { type: 'open', conversation: result.data }
    : { type: 'error', error: result.error };

async function openWith(
  chat: Chat,
  members: string[],
  request: ConversationRequest
): Promise<OpenedConversation> {
  const { transport = 'auto', title } = request;
  // A titled group is a new one; a chat with the same people is continued
  const known = title ? undefined : await existingChat(chat, members, request);
  // Nothing was written in it yet: the most secure one is still to be chosen (#1036)
  const isEmpty = known && transport === 'auto' && chat.messages(known.id).length === 0;
  if (known && !isEmpty) return { type: 'open', conversation: known };
  const input = { members, ...(title ? { title } : {}) };
  if (transport !== 'auto') return opened(await chat.create(transport, input));
  const choice = await chat.choose(members, request);
  if (known && (choice.type !== 'use' || choice.transport === known.transport))
    return { type: 'open', conversation: known };
  if (choice.type === 'needsChoice') return { type: 'choose', choice, members };
  return choice.type === 'none'
    ? error('No private chat reaches these people')
    : opened(await chat.create(choice.transport, input));
}

/**
 * The chat with the same people over another transport: the one there is, else a new one, so
 * switching twice doesn't make two
 */
export const switchTransport = (
  chat: Chat,
  members: readonly string[],
  transport: TransportId
): Promise<OpenedConversation> => {
  const others = members.filter((m) => m !== chat.pubkey);
  return openWith(chat, others.length > 0 ? others : [chat.pubkey], { transport });
};

/** The people the request names; undefined when it names a channel or group */
const peopleOf = ({ members, target }: ConversationRequest): string[] | undefined =>
  members?.length
    ? pubkeysFromText(members.join(','))
    : target
      ? pubkeysFromText(target)
      : undefined;

/**
 * A conversation's own id (`nip28:…`, `marmot:…`) that isn't open: a channel opens, a private chat
 * isn't on this device (or not loaded yet). Undefined when the target isn't such an id.
 */
async function openByIdOf(
  chat: Chat,
  target: string,
  { relays, minSecurity = 'public' }: ConversationRequest
): Promise<OpenedConversation | undefined> {
  const [prefix = '', ...rest] = target.split(':');
  const own = chat.transports.find((t) => t.id === prefix);
  if (!own) return undefined;
  if (own.level !== 'public') return error(NOT_HERE);
  if (!isAtLeast('public', minSecurity)) return error(NOT_SECURE);
  return opened(await chat.open(own.id, rest.join(':'), relays));
}

/** The most secure level the request can lead to */
const levelOf = (asked: ChatTransport | undefined, people: string[] | undefined): SecurityLevel =>
  asked?.level ?? (people ? 'high' : 'public');

/** A public channel or group that isn't open yet */
const openTarget = async (
  chat: Chat,
  asked: ChatTransport | undefined,
  { target, members, relays }: ConversationRequest
): Promise<OpenedConversation> => {
  if (!target) return members?.length ? error('Not a person') : { type: 'none' };
  const id = asked?.id ?? (target.includes("'") ? 'nip29' : 'nip28');
  return opened(await chat.open(id, target, relays));
};

/** Opens the conversation, starting it if there is none yet */
export async function openConversation(
  chat: Chat,
  request: ConversationRequest
): Promise<OpenedConversation> {
  const { target, transport, minSecurity = 'public' } = request;
  const invites = target ? chat.transports.find((t) => t.opens?.(target)) : undefined;
  if (target && invites)
    return isAtLeast(invites.level, minSecurity)
      ? { type: 'notJoined', transport: invites.id, target }
      : error(NOT_SECURE);
  const known = target ? chat.conversation(target) : undefined;
  const byId = known || !target ? undefined : await openByIdOf(chat, target, request);
  if (byId) return byId;
  const asked = chat.transports.find((t) => t.id === (known?.transport ?? transport));
  const people = asked?.level === 'public' ? undefined : peopleOf(request);
  if (!isAtLeast(levelOf(asked, people), minSecurity)) return error(NOT_SECURE);
  if (known) return { type: 'open', conversation: known };
  return people ? openWith(chat, people, request) : openTarget(chat, asked, request);
}

/** Sends a message to each of them, in the private chat with them; fails when nobody got it */
export async function sendPrivately(
  chat: Chat,
  people: readonly string[],
  draft: MessageDraft
): Promise<Result<void>> {
  // Every private messages app reads NIP-17, on each of a person's devices
  const transport = chat.transports.some((t) => t.id === 'nip17') ? 'nip17' : 'auto';
  const sent: Array<Result<unknown>> = [];
  for (const person of people) {
    const opened = await openConversation(chat, { members: [person], transport });
    if (opened.type === 'open') sent.push(await chat.send(opened.conversation.id, draft));
    else sent.push(fail(opened.type === 'error' ? opened.error : "They can't be written to"));
  }
  return sent.some((s) => s.success) ? ok(undefined) : fail(sent.find((s) => !s.success)?.error);
}
