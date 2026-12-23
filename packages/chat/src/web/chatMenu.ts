/** Packages' items in the conversation's "⋯" menu, the same as posts have (Embed / Share…) */

import '@stufftr/web/local-menu-item';
import { encodeNpub } from '@stufftr/core/nostr/nip19';
import { type Action, actionsAt } from '@stufftr/plugins/actions';
import { isWithin } from '@stufftr/ui/web';
import { groupRows, historyOf } from '../browser/history';
import type { Chat } from '../chat';
import { hasPrivateSpace, isAtLeast } from '../security';
import type { ChatTransport, Conversation, SecurityLevel, TransportId } from '../types';
import type { NostrChat } from './chatElement';
import { chatHeader } from './chatHeader';
import type { ChatMessages } from './chatMessages';
import { showPersonDetails } from './chatRowContext';

/** Less secure private transports the user may switch a chat of the highest level to */
export const lowerTransports = (
  { transports }: Chat,
  level: SecurityLevel,
  minSecurity: SecurityLevel
): TransportId[] =>
  level === 'high' && isAtLeast('basic', minSecurity)
    ? transports.filter((t) => t.level === 'basic').map((t) => t.id)
    : [];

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
];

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
  {
    id: 'search',
    label: m.searchChat,
    tagName: 'str-chat-search',
    load: () => import('./searchElement'),
  },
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
      ]
    : []),
  ...(historyOf(chat.pubkey)?.shared(conversation.id)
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
  { level, capabilities }: ChatTransport
) =>
  chatHeader({
    conversation,
    level,
    settings: element._settings,
    nicknames: chat.nicknames(),
    pubkey: chat.pubkey,
    heading: element.heading,
    messages: element._m,
    canInvite: capabilities.invite,
    lower: element.allowDowngrade ? lowerTransports(chat, level, element.minSecurity) : [],
    items: menuItems(element, chat, conversation, element._m),
    on: {
      configure: (change) => void element._configure(change),
      rename: () => {
        element._renaming = { kind: 'chat' };
      },
      nickname: (pubkey) => {
        element._renaming = { kind: 'nickname', pubkey };
      },
      person: (pubkey) => showPersonDetails(element, chat, pubkey),
      invite: () => {
        element._inviting = true;
      },
      switchTo: (id) => element._switchDown(id),
      show: (item) => void element._showItem(item, chat, conversation),
      leave: () => element._leave(),
    },
  });
