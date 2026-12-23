/** Builds the `RowContext` for `<str-chat>` so `chatElement.ts` stays focused on state and layout */

import '@stufftr/ui/web/snackbar';
import { copyText } from '@stufftr/ui/web/copy';
import { html, nothing } from 'lit';
import type { Chat } from '../chat';
import { actionForMessage, type NavCommand, stepMessage } from '../keyboardNav';
import { deletion, reaction, reshare } from '../messages';
import { joinSelectedText, toggleSelected } from '../selection';
import { hideMessages, togglePinnedMessage } from '../settings';
import { type TimelineEntry, timeline } from '../timeline';
import type { Conversation, SecurityLevel } from '../types';
import { actionDialog, chatRenameDialog, inviteDialog } from './chatDialogs';
import type { NostrChat } from './chatElement';
import type { RowContext } from './messageRow';
import { pinnedBar } from './pinnedBar';
import { jumpTo, openThread } from './threadView';

/** The messages in view: the channel's, or the open thread's, without those the user deleted */
function shownEntries(element: NostrChat, chat: Chat, id: string): TimelineEntry[] {
  const hidden = new Set([
    ...(element._settings.hiddenMessages ?? []),
    ...element._pendingDelete.pendingIds(id),
  ]);
  const thread = element._threadRoot?.id;
  return timeline(chat.messages(id), chat.pubkey, {
    ...(thread ? { thread } : {}),
    revealed: element._revealed,
  }).filter((e) => !hidden.has(e.message.id));
}

export function buildRowContext(
  element: NostrChat,
  chat: Chat,
  conversation: Conversation,
  level: SecurityLevel
): RowContext {
  const entries = shownEntries(element, chat, conversation.id);
  const thread = element._threadRoot?.id;
  const { threads } = element._transport?.capabilities ?? {};
  return {
    chat,
    conversation,
    level,
    plugins: element._viewPlugins,
    messages: element._m,
    trusted: entries.some((e) => e.message.pubkey === chat.pubkey),
    canWrite: element.mode !== 'read' && !conversation.closed,
    reveal: (id) => {
      element._revealed = new Set([...element._revealed, id]);
    },
    entries: new Map(entries.map((e) => [e.message.id, e])),
    pinnedIds: new Set(element._settings.pinnedMessages ?? []),
    ...(element._navId ? { focusedId: element._navId } : {}),
    ...(thread ? { thread } : {}),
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
      hideForMe: (message) => element._queueDeleteForMe([message.id]),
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
      jump: (id) => void jumpTo(element, id),
      ...(threads && !thread ? { thread: (id: string) => openThread(element, id) } : {}),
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
  const entries = shownEntries(element, chat, open.id);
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
      if (text) void copyText(text);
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
      element._queueDeleteForMe(ids);
    },
    cancel: () => {
      element._selected = undefined;
    },
  };
}

/** Commits a flushed pending delete batch to `chat.configure` (#548) */
export async function commitPendingDelete(
  element: NostrChat,
  conversationId: string,
  ids: readonly string[]
): Promise<void> {
  const chat = element._chat;
  if (!chat || ids.length === 0) return;
  const current = await chat.settings(conversationId);
  await chat.configure(conversationId, {
    hiddenMessages: hideMessages(current.hiddenMessages, ids),
  });
  if (element._open?.id === conversationId) {
    element._settings = await chat.settings(conversationId);
  }
}

/** Undo snackbar for pending delete-for-me (#548) */
export const deleteUndoSnackbar = (element: NostrChat) => html`<str-snackbar
  .open=${element._undoCount > 0}
  .message=${element._m.deletedForMe(element._undoCount)}
  .action=${element._m.undo}
  undo-shortcut
  @action=${() => element._undoDeleteForMe()}
  @dismiss=${() => element._flushPendingDelete()}
></str-snackbar>`;

/** Renders the active dialog (action panel, rename/nickname, or invite) for `<str-chat>` */
export const renderChatDialogs = (element: NostrChat) => {
  if (element._panel) {
    return actionDialog(element._panel, () => {
      element._panel = undefined;
    });
  }
  if (element._renaming) {
    const target = element._renaming;
    const value =
      target.kind === 'chat'
        ? (element._settings.title ?? '')
        : (element._chat?.nicknames()[target.pubkey] ?? '');
    return chatRenameDialog(target, value, element._m, {
      save: (next) => {
        element._renaming = undefined;
        if (target.kind === 'chat') void element._configure({ title: next.trim() });
        else void element._chat?.setNickname(target.pubkey, next);
      },
      close: () => {
        element._renaming = undefined;
      },
    });
  }
  return element._inviting
    ? inviteDialog(element._m, {
        add: (people) => void element._invite(people),
        close: () => {
          element._inviting = false;
        },
      })
    : nothing;
};

/** Renders the pinned messages banner for `<str-chat>` */
export const renderPinnedBar = (
  element: NostrChat,
  entries: ReadonlyMap<string, ReturnType<typeof timeline>[number]>
) =>
  pinnedBar({
    pinnedIds: element._settings.pinnedMessages ?? [],
    entries,
    index: element._pinIndex,
    messages: element._m,
    on: {
      jump: (id) => void jumpTo(element, id),
      next: () => {
        element._pinIndex += 1;
      },
      unpin: (id) =>
        void element._configure({
          pinnedMessages: togglePinnedMessage(element._settings.pinnedMessages, id),
        }),
    },
  });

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
