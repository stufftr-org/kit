/**
 * A thread in <str-chat>: its first message and the replies, in the same view, with a bar to go
 * back to the channel, and a menu to mute, join or leave it
 */

import '@stufftr/ui/web/menu-button';
import { html } from 'lit';
import type { Chat } from '../chat';
import { chatEntryId } from '../chatEntryTarget';
import { conversationName } from '../people';
import { now } from '../rumor';
import { type ThreadAction, threadActions, threadChange } from '../threadActions';
import { isJoined } from '../threads';
import { threadOf } from '../threadTags';
import { type TimelineEntry, timeline } from '../timeline';
import type { ChatMessage, Conversation } from '../types';
import type { NostrChat } from './chatElement';
import { showDetails } from './details';
import { showMessage } from './messageList';

/** The open thread's first message; none while it isn't on this device: the channel shows then */
export const threadRoot = (element: NostrChat): ChatMessage | undefined => {
  const { thread, _chat: chat, _open: open, _transport: transport } = element;
  if (!thread || !chat || !open || !transport?.capabilities.threads) return undefined;
  return chat.messages(open.id).find((m) => m.id === thread && !threadOf(m));
};

/** Says what the reader opened in the chat itself (`''`: they left it), for what binds `conversation` */
export function tellOpen(element: NostrChat, conversation: string): void {
  const { thread } = element;
  const detail = { conversation: conversation && chatEntryId({ conversation, thread }) };
  element.dispatchEvent(new CustomEvent('str-chat-open', { detail }));
}

/** Goes to another chat, which the reader opened in this one */
export function goTo(element: NostrChat, conversation: Conversation): void {
  element.thread = undefined;
  tellOpen(element, conversation.id);
  void element._show({ type: 'open', conversation });
}

/**
 * Follows a menu beside the chat (`StrAppNav`'s "Details"): a chat left there closes, a message
 * found there shows. In `<str-chat-panel>` the panel does it. Returns the stop
 */
export function followMenu(element: NostrChat): () => void {
  if ((element.getRootNode() as ShadowRoot).host?.localName === 'str-chat-panel') return () => {};
  const left = (e: Event) => {
    if ((e as CustomEvent<Conversation>).detail.id !== element._open?.id) return;
    element._opened = { type: 'none' };
    tellOpen(element, '');
  };
  // Its chat may be opening with the same press
  const found = (e: Event) =>
    setTimeout(() => element.showMessage((e as CustomEvent<string>).detail));
  document.addEventListener('chat-left', left);
  document.addEventListener('chat-message', found);
  return () => {
    document.removeEventListener('chat-left', left);
    document.removeEventListener('chat-message', found);
  };
}

/** Opens a thread, or goes back to the channel (undefined; '' in the event, which has no undefined) */
export function openThread(element: NostrChat, thread: string | undefined): void {
  if (thread === element.thread) return;
  element.thread = thread;
  element.dispatchEvent(new CustomEvent('chat-thread', { detail: thread ?? '' }));
  if (element._open) tellOpen(element, element._open.id);
}

/** Goes to a message, into its thread or out of the open one when it isn't shown here */
export async function jumpTo(element: NostrChat, id: string): Promise<void> {
  const { _chat: chat, _open: open } = element;
  const message = chat?.messages(open?.id ?? '').find((m) => m.id === id);
  const thread = message && threadOf(message);
  // The first message shows in both: the reader stays where they are
  if (message && id !== element.thread) openThread(element, thread);
  await element.updateComplete;
  showMessage(element, id);
}

/** What is typed here: the thread's own draft, or the chat's */
export const draftHere = (element: NostrChat): string => {
  const { _settings: settings, _threadRoot: root } = element;
  return (root ? settings.threads?.[root.id]?.draft : settings.draft) ?? '';
};

export const threadBar = (
  element: NostrChat,
  chat: Chat,
  conversation: Conversation,
  root: ChatMessage
) => {
  const { _m: m, _settings: settings } = element;
  const replies = chat.messages(conversation.id).filter((e) => threadOf(e) === root.id);
  const choice = settings.threads?.[root.id] ?? {};
  const joined = isJoined(root, replies, chat.pubkey, choice);
  const act = (action: ThreadAction) => {
    const change = threadChange(action, choice, now());
    if (change) void element._configure({ threads: { [root.id]: change } });
    if (action !== 'details') return;
    // Those of its first message
    const entry = timeline(chat.messages(conversation.id), chat.pubkey).find(
      (e) => e.message.id === root.id
    );
    const of = { panel: 'chat:message', conversation: conversation.id } as const;
    if (entry) showDetails(element, { ...of, entry });
  };
  const name = conversationName(conversation, chat.pubkey, m.you, {
    title: settings.title,
    nicknames: chat.nicknames(),
  });
  return html`<div class="header" part="header">
    <button
      type="button"
      class="str-icon-button"
      part="button"
      aria-label=${m.backToChannel}
      title=${m.backToChannel}
      @click=${() => openThread(element, undefined)}
    >
      ←
    </button>
    <div class="names">
      <div class="name" part="title">${m.thread}</div>
      <div class="about">${choice.muted ? '🔕 ' : ''}${name}</div>
    </div>
    <str-menu-button label=${m.threadMenu}>
      ${threadActions(choice, joined, m).map(
        ({ id, label }) =>
          html`<button
            type="button"
            class="str-menu-item"
            role="menuitem"
            @click=${() => act(id)}
          >
            ${label}
          </button>`
      )}
    </str-menu-button>
  </div>`;
};

/** 💬 with how many replies the message's thread has; it opens the thread */
export const repliesBadge = (
  { message, replies }: TimelineEntry,
  label: string,
  open: (id: string) => void
) =>
  html`<button
    type="button"
    class="str-chip replies"
    part="chip"
    aria-label=${label}
    title=${label}
    @click=${() => open(message.id)}
  >
    💬 ${replies}
  </button>`;
