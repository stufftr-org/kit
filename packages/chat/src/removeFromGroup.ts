/**
 * Taking a person out of a group. Where a group is its set of members (NIP-17), it goes on without
 * them as another chat: the others learn it from a message there, and its private space moves too.
 */

import { fail, ok, type Result } from '@stufftr/core/helpers/result';
import type { Chat } from './chat';
import { mayRemove } from './chatDetails';
import { groupKeys } from './groupKeys';
import { isShownMessage, typedContent, typedMessage } from './messages';
import { groupIdOf } from './transports/nip17';
import type { ChatMessage, Conversation } from './types';

const MOVED = 'stufftr/group-moved';

/** Whether removing someone makes another chat of the others */
export const removesByMoving = (chat: Chat, { transport }: Conversation): boolean =>
  chat.transports.find((t) => t.id === transport)?.capabilities.remove === 'newChat';

const isMoveFrom = (from: string, message: ChatMessage): boolean => {
  const content = typedContent(message);
  return content?.type === MOVED && (content.data as { from?: unknown } | null)?.from === from;
};

const withoutPerson = ({ members }: Conversation, person: string): string[] =>
  members.filter((m) => m !== person);

/** Where a group went on without somebody, and without whom */
export function movedTo(
  chat: Chat,
  group: Conversation
): { conversation: Conversation; without: string } | undefined {
  if (!removesByMoving(chat, group)) return undefined;
  for (const without of group.members) {
    const id = groupIdOf(withoutPerson(group, without));
    const conversation = chat.conversation(id);
    const isMoved = chat
      .messages(id)
      .some((m) => m.state !== 'failed' && m.state !== 'sending' && isMoveFrom(group.id, m));
    if (conversation && isMoved) return { conversation, without };
  }
  return undefined;
}

/** Takes the group's private space along, if it has one */
async function moveSpace(chat: Chat, from: string, to: string): Promise<Result<unknown>> {
  const keys = groupKeys(chat, from);
  try {
    return keys.ring().length > 0 ? await keys.moveTo(to) : ok(undefined);
  } finally {
    keys.stop();
  }
}

async function moveWithout(
  chat: Chat,
  group: Conversation,
  person: string,
  text: string
): Promise<Result<Conversation>> {
  const members = withoutPerson(group, person);
  const before = chat.messages(groupIdOf(members));
  const told = before.find((m) => isMoveFrom(group.id, m));
  // Theirs already, with other messages: two groups would become one
  if (!told && before.some((m) => isShownMessage(m.kind)))
    return fail('There is already a chat with exactly the others. Go on there.');
  const created = await chat.create(group.transport, {
    members: members.filter((m) => m !== chat.pubkey),
    // The chat of two isn't a group anymore
    ...(group.title && members.length > 2 ? { title: group.title } : {}),
  });
  if (!created.success) return created;
  const { id } = created.data;
  const { disappearAfter } = await chat.settings(group.id);
  if (disappearAfter && !told) await chat.configure(id, { disappearAfter });
  // Tried again after a part failed: only what is left
  if (!told || told.state === 'failed') {
    const sent = told
      ? await chat.retry(id, told)
      : await chat.send(id, typedMessage({ type: MOVED, data: { from: group.id } }, text));
    if (!sent.success) return sent;
  }
  const moved = await moveSpace(chat, group.id, id);
  return moved.success ? ok(created.data) : moved;
}

/**
 * Takes `person` out of the group, and returns the chat it goes on in: the same one, or a new one
 * without them. `text`: what the others read there, also in apps that don't know this
 */
export async function removeFromGroup(
  chat: Chat,
  id: string,
  person: string,
  text: string
): Promise<Result<Conversation>> {
  const group = chat.conversation(id);
  const transport = chat.transports.find((t) => t.id === group?.transport);
  if (
    !group ||
    !transport ||
    !mayRemove({ pubkey: chat.pubkey, conversation: group, transport }, person)
  )
    return fail("You can't remove this person");
  if (removesByMoving(chat, group)) return moveWithout(chat, group, person, text);
  const removed = await chat.remove(id, person);
  return removed.success ? ok(group) : removed;
}
