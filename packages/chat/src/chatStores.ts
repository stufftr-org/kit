/**
 * What is stored of chats, by `chats/${protocol}/${chat}` (ADR-0033): `StrChat`'s contract, and
 * which of it a setting or a draft is. The user chooses for all chats, those of a protocol, or one.
 */

import { type StoreRef, type Stores, storePath } from '@stufftr/core/helpers/stores';
import { decodeUriPart } from '@stufftr/core/helpers/textNormalize';
import type { RegisteredStores } from '@stufftr/local';
import { CHAT_DRAFT } from './drafts';
import { CHAT_HISTORY_PREFIX } from './ownHistory';
import { CHAT_PREFIX, settingPart } from './settings';

const CHATS = 'chats';

export const CHAT_CONTRACT = {
  path: 'chats/${protocol}/${chat}',
  data: {
    messages: {
      label: 'Messages of private chats',
      default: 'device',
      max: 'community',
      merge: 'all',
      by: 'member',
      text: true,
    },
    draft: {
      label: 'What you haven’t sent',
      default: 'private',
      max: 'private',
      merge: 'newest',
      text: true,
    },
    readAt: {
      label: 'Up to where you read',
      default: 'private',
      max: 'community',
      merge: 'highest',
      by: 'member',
    },
    names: {
      label: 'Names you gave people and chats',
      default: 'private',
      max: 'private',
      merge: 'newest',
    },
    options: {
      label: 'Pinned, muted, archived and hidden',
      default: 'private',
      max: 'private',
      merge: 'newest',
    },
    keys: {
      label: 'The key of your messages, and this browser’s when you sign out',
      default: 'private',
      max: 'private',
      merge: 'all',
      secret: true,
      readers: ['StrChat'],
    },
    communityKeys: {
      label: 'Keys of your communities (Concord), encrypted to you',
      default: 'device',
      max: 'device',
      merge: 'newest',
      secret: true,
      readers: ['StrChat'],
    },
    open: {
      label: 'The open chat',
      default: 'device',
      max: 'device',
      merge: 'newest',
      readers: ['StrAppNav'],
    },
  },
} as const satisfies Stores;

export type ChatData = keyof typeof CHAT_CONTRACT.data;

/** One sort of data of a chat (its id is `<transport>:<target>`), or of all chats */
export function chatRef(data: ChatData, conversation?: string): StoreRef {
  const at = conversation?.indexOf(':') ?? -1;
  if (!conversation || at < 0) return { path: CHATS, data };
  const params = { protocol: conversation.slice(0, at), chat: conversation.slice(at + 1) };
  return { path: storePath(CHAT_CONTRACT.path, params), data };
}

/** The chat a path is of (undefined: all chats, or a protocol's) */
export function chatAt(path: string): string | undefined {
  const [root, protocol, chat, ...more] = path.split('/').map(decodeUriPart);
  return root === CHATS && protocol && chat && more.length === 0
    ? `${protocol}:${chat}`
    : undefined;
}

const PUBKEY_LENGTH = 64;

/** `chat:<pubkey>:<what>`: a chat's options, or what is of all chats */
const refOfChatSetting = (what: string): StoreRef | undefined => {
  if (what === 'nicknames') return chatRef('names');
  if (what === 'default-transport') return chatRef('options');
  // What is no conversation's id (this browser's key for shared histories) stays here
  if (!what.includes(':')) return undefined;
  const { part, conversation } = settingPart(what);
  return chatRef(part === 'read' ? 'readAt' : part, conversation);
};

export const CHAT_STORES: RegisteredStores = {
  id: CHATS,
  label: 'Chats',
  readerLabels: { StrChat: 'Chats' },
  stores: CHAT_CONTRACT,
  setting: (name) => {
    if (name.startsWith(CHAT_HISTORY_PREFIX)) return chatRef('keys');
    return name.startsWith(CHAT_PREFIX)
      ? refOfChatSetting(name.slice(CHAT_PREFIX.length + PUBKEY_LENGTH + 1))
      : undefined;
  },
  item: ({ draft }) =>
    draft?.owner === CHAT_DRAFT ? chatRef('draft', String(draft.formData.conversation)) : undefined,
};
