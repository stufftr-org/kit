/**
 * The user's custom emoji in a chat (NIP-30, #309). Only in public ones: a picture loads from a
 * server of someone's choice, which would see who reads a private chat.
 */

import { type CustomEmoji, customEmojiTags } from '@stufftr/core/nostr/customEmoji';
import { customEmojiOf } from '@stufftr/posts';
import { isGuest } from '../browser/chats';
import type { MessageDraft } from '../types';
import type { NostrChat } from './chatElement';

export type { CustomEmoji } from '@stufftr/core/nostr/customEmoji';

const NONE: readonly CustomEmoji[] = [];

/** Loads what the user can write and react with in the open chat; none in a private one */
export async function loadCustomEmoji(element: NostrChat): Promise<void> {
  const { _chat: chat, _opened: opened, _transport: transport } = element;
  element._customEmoji = NONE;
  if (!chat || isGuest(chat) || transport?.level !== 'public') return;
  const found = await customEmojiOf(chat.pubkey);
  // Another chat was opened meanwhile: it loads its own
  if (element._opened === opened) element._customEmoji = found;
}

/** The draft with the pictures of the emoji in its text, so that readers' apps find them */
export const withEmojiTags = (draft: MessageDraft, known: readonly CustomEmoji[]): MessageDraft => {
  const tags = customEmojiTags(draft.content, known);
  return tags.length > 0 ? { ...draft, tags: [...(draft.tags ?? []), ...tags] } : draft;
};
