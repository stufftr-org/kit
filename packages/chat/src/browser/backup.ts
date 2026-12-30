/**
 * An account's chats in its backup file (#852): messages, names and settings, of public chats and
 * communities too, as their relays may have dropped them. No keys: an old state of a Marmot group's
 * keys could break the group, so a group this browser isn't in can only be read until the device is
 * added again; so can a community until it's joined (its keys: #1095).
 */

import { isObject } from '@stufftr/core/helpers/json';
import type { Chat } from '../chat';
import { expiresAt } from '../disappearing';
import type { ChatSettings, ThreadSettings } from '../settings';
import { withMarks } from '../settings';
import type { ChatMessage, Conversation, TransportId } from '../types';

export interface SavedChats {
  conversations: Conversation[];
  messages: ChatMessage[];
  /** By conversation; drafts are in the outbox's part */
  settings: Record<string, ChatSettings>;
  nicknames: Record<string, string>;
  defaultTransport: TransportId | 'auto';
}

const withoutDraft = ({ draft: _, draftFiles: _files, ...thread }: ThreadSettings) => thread;

function withoutDrafts(settings: ChatSettings): ChatSettings {
  const { draft: _, draftFiles: _files, draftAt: _at, threads, ...rest } = settings;
  if (!threads) return rest;
  const kept = Object.entries(threads).map(([id, thread]) => [id, withoutDraft(thread)]);
  return { ...rest, threads: Object.fromEntries(kept) };
}

/** The chats as they go into the file, without messages that disappear: the file would keep them */
export async function savedChats(chat: Chat): Promise<SavedChats> {
  const conversations = (await chat.list()).map(({ conversation }) => conversation);
  const messages = conversations.flatMap((conversation) =>
    chat
      .messages(conversation.id)
      .filter((message) => expiresAt(message, conversation) === undefined)
      // The file can't know how sending ends
      .map((m): ChatMessage => (m.state === 'sending' ? { ...m, state: 'failed' } : m))
  );
  const settings = await Promise.all(
    conversations.map(async ({ id }) => [id, withoutDrafts(await chat.settings(id))])
  );
  return {
    conversations,
    messages,
    settings: Object.fromEntries(settings),
    nicknames: { ...chat.nicknames() },
    defaultTransport: await chat.defaultTransport(),
  };
}

const isSaved = (data: unknown): data is SavedChats =>
  isObject(data) &&
  Array.isArray(data.conversations) &&
  Array.isArray(data.messages) &&
  isObject(data.settings) &&
  isObject(data.nicknames);

const count = (chat: Chat, conversations: readonly Conversation[]): number =>
  conversations.reduce((sum, { id }) => sum + chat.messages(id).length, 0);

/** Loads them back: messages that aren't here, and settings and names nothing here has. Returns how many messages */
export async function loadChats(chat: Chat, data: unknown): Promise<number> {
  if (!isSaved(data)) throw new Error('The chats in this file can’t be read');
  const before = count(chat, data.conversations);
  const readOnce = (id: TransportId) => chat.transports.find((t) => t.id === id)?.readOnce;
  // Its keys aren't in the file: closed until the transport says it's open again
  const conversations = data.conversations.map((c): Conversation => {
    if (readOnce(c.transport)) return { ...c, closed: 'removed' };
    return c.community ? { ...c, closed: c.closed ?? 'noAccess' } : c;
  });
  // Settings first: they say which messages the user deleted
  for (const { id } of conversations) {
    const saved = data.settings[id];
    if (!saved) continue;
    const here = withoutDrafts(await chat.settings(id));
    const threads = { ...saved.threads, ...here.threads };
    const merged = {
      ...saved,
      ...here,
      ...(Object.keys(threads).length > 0 ? { threads } : {}),
    };
    await chat.configure(id, withMarks(merged, saved));
  }
  chat.restore(data.messages, conversations);
  for (const [target, name] of Object.entries(data.nicknames)) {
    if (!chat.nicknames()[target]) await chat.setNickname(target, name);
  }
  if (data.defaultTransport !== 'auto' && (await chat.defaultTransport()) === 'auto') {
    await chat.setDefaultTransport(data.defaultTransport);
  }
  return count(chat, conversations) - before;
}
