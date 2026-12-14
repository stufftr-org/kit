/** Builds the `RowContext` for `<str-chat>` so `chatElement.ts` stays focused on state and layout */

import type { Chat } from '../chat';
import { deletion, reaction, reshare } from '../messages';
import { hideMessages, togglePinnedMessage } from '../settings';
import { timeline } from '../timeline';
import type { Conversation, SecurityLevel } from '../types';
import type { NostrChat } from './chatElement';
import { showMessage } from './messageList';
import type { RowContext } from './messageRow';

export function buildRowContext(
  element: NostrChat,
  chat: Chat,
  conversation: Conversation,
  level: SecurityLevel
): RowContext {
  const hidden = new Set(element._settings.hiddenMessages ?? []);
  const entries = timeline(chat.messages(conversation.id), chat.pubkey).filter(
    (e) => !hidden.has(e.message.id)
  );
  return {
    chat,
    conversation,
    level,
    plugins: element._viewPlugins,
    messages: element._m,
    trusted: entries.some((e) => e.message.pubkey === chat.pubkey),
    canWrite: element.mode !== 'read',
    entries: new Map(entries.map((e) => [e.message.id, e])),
    pinnedIds: new Set(element._settings.pinnedMessages ?? []),
    on: {
      react: (message, emoji, image) => void element._send(reaction(message, emoji, image)),
      reply: (entry) => {
        element._editing = undefined;
        element._replyTo = entry;
      },
      edit: (entry) => {
        element._replyTo = undefined;
        element._editing = entry;
        element._text = entry.text;
      },
      send: (draft) => void element._send(draft),
      remove: (message) => void element._send(deletion(message)),
      hideForMe: (message) =>
        void element._configure({
          hiddenMessages: hideMessages(element._settings.hiddenMessages, [message.id]),
        }),
      togglePin: (message) =>
        void element._configure({
          pinnedMessages: togglePinnedMessage(element._settings.pinnedMessages, message.id),
        }),
      shareAgain: (message) => {
        const again = reshare(message);
        if (again) void element._send(again);
      },
      retry: (message) => void chat.retry(conversation.id, message).then((r) => element._report(r)),
      act: (action, message) => element._act(action, message),
      show: (label, view) => element._showPanel(label, view),
      report: (result) => element._report(result),
      jump: (id) => showMessage(element, id),
    },
  };
}
