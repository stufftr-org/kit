/** Builds the `RowContext` for `<str-chat>` so `chatElement.ts` stays focused on state and layout */

import { copyText } from '../browser/forward';
import type { Chat } from '../chat';
import { actionForMessage, type NavCommand, stepMessage } from '../keyboardNav';
import { deletion, reaction, reshare } from '../messages';
import { joinSelectedText, toggleSelected } from '../selection';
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
    ...(element._navId ? { focusedId: element._navId } : {}),
    selecting: element._selected !== undefined,
    ...(element._selected ? { selectedIds: element._selected } : {}),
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
      select: (id) => {
        element._selected = toggleSelected(element._selected ?? new Set(), id);
      },
      person: (pubkey) => showPersonDetails(element, chat, pubkey),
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

/** Handles keyboard navigation commands (↑ / ↓ / Enter / Esc) for `<str-chat>` (#637) */
export function handleNavCommand(element: NostrChat, command: NavCommand): void {
  const { _chat: chat, _open: open, _transport: transport } = element;
  if (command === 'cancel' || !chat || !open || !transport) {
    element._navId = undefined;
    return;
  }
  const hidden = new Set(element._settings.hiddenMessages ?? []);
  const entries = timeline(chat.messages(open.id), chat.pubkey).filter(
    (e) => !hidden.has(e.message.id)
  );
  if (command === 'up' || command === 'down') {
    element._navId = stepMessage(entries, element._navId, command);
    const id = element._navId;
    if (id) {
      void element.updateComplete.then(() =>
        element.shadowRoot
          ?.querySelector(`[data-id="${CSS.escape(id)}"]`)
          ?.scrollIntoView({ block: 'nearest' })
      );
    }
    return;
  }
  const entry = entries.find((e) => e.message.id === element._navId);
  element._navId = undefined;
  if (!entry) return;
  const action = actionForMessage(entry, {
    pubkey: chat.pubkey,
    level: transport.level,
    hasAttachments: chat.attachments(entry.message).length > 0,
  });
  if (action === 'edit') {
    element._replyTo = undefined;
    element._editing = entry;
    element._text = entry.text;
  } else {
    element._editing = undefined;
    element._replyTo = entry;
  }
}

/** Runs batch actions for the multi-message selection bar (#549) */
export function selectionActions(
  element: NostrChat,
  chat: Chat,
  level: SecurityLevel,
  entries: ReadonlyMap<string, ReturnType<typeof timeline>[number]>
) {
  return {
    copy: () => {
      const text = joinSelectedText(entries, element._selected ?? new Set(), chat.nicknames());
      void copyText(text);
      element._selected = undefined;
    },
    forward: () => {
      const picked = [...entries.values()].filter((e) => element._selected?.has(e.message.id));
      element._selected = undefined;
      if (picked.length === 0) return;
      void import('./forwardElement').then(() => {
        const view = document.createElement('str-chat-forward');
        element._showPanel(
          element._m.forward,
          Object.assign(view, { chat, entries: picked, level, messages: element._m })
        );
      });
    },
    deleteForMe: () => {
      const ids = [...(element._selected ?? [])];
      element._selected = undefined;
      if (ids.length === 0) return;
      void element._configure({
        hiddenMessages: hideMessages(element._settings.hiddenMessages, ids),
      });
    },
    cancel: () => {
      element._selected = undefined;
    },
  };
}

/** Opens the person details dialog for `pubkey` (#576) */
export function showPersonDetails(element: NostrChat, chat: Chat, pubkey: string): void {
  void import('./personDetails').then(() => {
    const view = document.createElement('str-chat-person');
    view.addEventListener('chat-open-id', (e) => {
      const id = (e as CustomEvent<string>).detail;
      const target = chat.conversation(id);
      if (target) void element._show({ type: 'open', conversation: target });
    });
    element._showPanel(
      element._m.personDetails,
      Object.assign(view, { chat, pubkey, messages: element._m })
    );
  });
}
