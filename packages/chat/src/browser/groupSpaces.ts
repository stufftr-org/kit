/** The private spaces of the open chats' groups, for composers and pages (`groupSpace`) */

import type { Chat } from '../chat';
import { type GroupSpace, groupSpace } from '../groupSpace';
import { conversationName } from '../people';
import { groupRows } from './history';

// Module state: a group's space stays open once opened, for its composers and views
const spaces = new Map<Chat, Map<string, GroupSpace>>();

/** Opens a group's space, or gives the open one; `you`: what the user is called in its name */
export async function openGroupSpace(
  chat: Chat,
  conversation: string,
  you: string
): Promise<GroupSpace | undefined> {
  const rows = await groupRows()?.();
  if (!rows) return undefined;
  const own = spaces.get(chat) ?? new Map<string, GroupSpace>();
  spaces.set(chat, own);
  const known = own.get(conversation);
  if (known) return known;
  const open = chat.conversation(conversation);
  // Shown where the composer offers it
  const name = open ? conversationName(open, chat.pubkey, you) : conversation;
  const space = groupSpace(chat, conversation, name, rows);
  own.set(conversation, space);
  return space;
}

/** The chat is closed (signed out): nothing of its groups is offered or read anymore */
export function closeGroupSpaces(chat: Chat): void {
  for (const space of spaces.get(chat)?.values() ?? []) space.stop();
  spaces.delete(chat);
}
