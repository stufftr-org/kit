/** What a chat's details lead to: its own elements, and packages' items as posts have (Embed / Share…) */

import '@stufftr/web/local-menu-item';
import { encodeNpub } from '@stufftr/core/nostr/nip19';
import { storeGroups } from '@stufftr/local';
import { type Action, actionsAt } from '@stufftr/plugins/actions';
import { isWithin } from '@stufftr/ui/web';
import { chatManifestsOf, groupRows } from '../browser/history';
import type { Chat } from '../chat';
import { isQuickAction, quickChange } from '../chatDetails';
import { maySetManifest } from '../chatManifest';
import type { ChatMessages } from '../chatMessages';
import { chatRef } from '../chatStores';
import { hasPrivateSpace, isOneToOne } from '../security';
import type { ChatTransport, Conversation, SecurityLevel } from '../types';
import type { NostrChat } from './chatElement';
import { chatHeader } from './chatHeader';
import { showDetails } from './details';

/** What others can open: the public channel, or a chat with the user (never whom they write to) */
const chatAttributes = (
  { transport, target, relays }: Conversation,
  level: SecurityLevel,
  pubkey: string
) =>
  level === 'public'
    ? { transport, target, ...(relays?.length ? { relays: relays.join(',') } : {}) }
    : { members: encodeNpub(pubkey) ?? pubkey };

const HISTORY = 'str-chat-history';
/** The chat's own elements: they get the conversation */
const OWN = [
  HISTORY,
  'str-chat-search',
  'str-chat-media',
  'str-chat-disappearing',
  'str-chat-posts',
  'str-chat-group-manifest',
  'str-chat-storage',
];

const searchItem = (m: ChatMessages): Action => ({
  id: 'search',
  label: m.searchChat,
  tagName: 'str-chat-search',
  load: () => import('./searchElement'),
});

/** The items for a conversation shown in `element`; its history where it can have one */
export const menuItems = (
  element: Element,
  chat: Chat,
  conversation: Conversation,
  m: ChatMessages
): Action[] => [
  ...(chat.transports.find((t) => t.id === conversation.transport)?.capabilities.disappearing
    ? [
        {
          id: 'disappearing',
          label: m.disappearing,
          tagName: 'str-chat-disappearing',
          load: () => import('./disappearingElement'),
        },
      ]
    : []),
  searchItem(m),
  {
    id: 'media',
    label: m.allMedia,
    tagName: 'str-chat-media',
    load: () => import('./mediaElement'),
  },
  // The members' private space (#691): end-to-end encrypted chats with members, its rows the app's
  ...(groupRows() && hasPrivateSpace(chat, conversation)
    ? [
        {
          id: 'posts',
          label: m.posts,
          tagName: 'str-chat-posts',
          load: () => import('./postsElement'),
        },
        {
          id: 'storage',
          label: m.sharedStorage,
          tagName: 'str-chat-storage',
          load: () => import('./storageElement'),
        },
      ]
    : []),
  // A group's own page (#868), for who may set it
  ...(chatManifestsOf(chat.pubkey) &&
  hasPrivateSpace(chat, conversation) &&
  !isOneToOne(conversation) &&
  maySetManifest(conversation, chat.pubkey)
    ? [
        {
          id: 'group-page',
          label: m.chatManifest,
          tagName: 'str-chat-group-manifest',
          load: () => import('./chatManifestElement'),
        },
      ]
    : []),
  ...(storeGroups(chatRef('messages', conversation.id).path).length > 0
    ? [
        {
          id: 'history',
          label: m.history,
          tagName: HISTORY,
          load: () => import('./historyElement'),
        },
      ]
    : []),
  ...actionsAt('event-menu').filter((item) => item.tagName && !isWithin(element, `no-${item.id}`)),
];

/** An item's element, for a dialog */
export async function menuItemView(
  item: Action,
  chat: Chat,
  conversation: Conversation,
  messages: ChatMessages
): Promise<HTMLElement> {
  await item.load?.();
  const tagName = item.tagName ?? 'div';
  const view = document.createElement(tagName);
  for (const [name, value] of Object.entries(item.attributes ?? {})) view.setAttribute(name, value);
  if (OWN.includes(tagName)) {
    return Object.assign(view, { chat, conversation: conversation.id, messages });
  }
  const level = chat.transports.find((t) => t.id === conversation.transport)?.level ?? 'public';
  const initial = chatAttributes(conversation, level, chat.pubkey);
  return Object.assign(view, { component: 'chat', initial });
}

/** The open chat's header, with what its menu does */
export const headerOf = (
  element: NostrChat,
  chat: Chat,
  conversation: Conversation,
  { level }: ChatTransport
) => {
  const details = () =>
    showDetails(element, { panel: 'chat:conversation', conversation: conversation.id });
  return chatHeader({
    conversation,
    level,
    settings: element._settings,
    nicknames: chat.nicknames(),
    pubkey: chat.pubkey,
    heading: element.heading,
    messages: element._m,
    on: {
      details,
      act: (action) => {
        if (action === 'details') details();
        else if (action === 'search') {
          void element._showItem(searchItem(element._m), chat, conversation);
        } else if (isQuickAction(action)) {
          void element._configure(quickChange(action, element._settings));
        }
      },
    },
  });
};
