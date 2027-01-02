/** A message in the conversation: its bubble, reactions and menu */

import { clock } from '@stufftr/core/helpers/dayTime';
import type { CustomEmoji } from '@stufftr/core/nostr/customEmoji';
import { tagValue } from '@stufftr/core/nostr/tags';
import { isDryRun } from '@stufftr/signer';
import { avatar, icon } from '@stufftr/ui/web';
import { copyText } from '@stufftr/ui/web/copy';
import '@stufftr/ui/web/menu-button';
import type { EmojiPick } from '@stufftr/ui/web/emoji-picker';
import { html, nothing } from 'lit';
import { classMap } from 'lit/directives/class-map.js';
import { type MessageAction, messageActionsFor } from '../actions';
import { readersOf } from '../browser/history';
import type { ChatMessages } from '../chatMessages';
import { expiresAt } from '../disappearing';
import { hide, repliedTo, typedContent } from '../messages';
import { nameOf, pictureOf } from '../people';
import { otherReactions, questionOf } from '../questions';
import { isOneToOne } from '../security';
import type { TimelineEntry } from '../timeline';
import type { ChatMessage, MessageDraft, Result } from '../types';
import { type BodyContext, emojiPicture, hiddenText, messageBody } from './messageBody';
import { messageItems } from './messageItems';
import { repliesBadge } from './threadView';

const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

export interface RowContext extends BodyContext {
  canWrite: boolean;
  /** Also where only others write */
  canReact: boolean;
  /** The user's own emoji, for reactions */
  customEmoji?: readonly CustomEmoji[];
  /** The conversation's entries by message id, for quotes */
  entries: ReadonlyMap<string, TimelineEntry>;
  pinnedIds?: ReadonlySet<string>;
  focusedId?: string;
  selecting?: boolean;
  selectedIds?: ReadonlySet<string>;
  /** The open thread's first message */
  thread?: string;
  on: {
    react: (message: ChatMessage, emoji: string, image?: string) => void;
    reply: (entry: TimelineEntry) => void;
    edit: (entry: TimelineEntry) => void;
    remove: (message: ChatMessage) => void;
    hideForMe: (message: ChatMessage) => void;
    togglePin: (message: ChatMessage) => void;
    select?: (id: string) => void;
    person?: (pubkey: string) => void;
    details: (entry: TimelineEntry) => void;
    /** Hides everything a person sends; undefined for a guest */
    block?: (pubkey: string) => void;
    /** Sends the user's choice not to see the message */
    send: (draft: MessageDraft) => void;
    shareAgain: (message: ChatMessage) => void;
    retry: (message: ChatMessage) => void;
    act: (action: MessageAction, message: ChatMessage) => void;
    /** Shows an element in a dialog */
    show: (label: string, view: HTMLElement) => void;
    report: (result: Result<unknown>) => void;
    /** Goes to a message of the conversation */
    jump: (id: string) => void;
    /** Opens the thread of a message; undefined where there are none, or in one */
    thread?: (id: string) => void;
  };
}

const item = (label: string, run: () => void, danger = false) =>
  html`<button
    type="button"
    class="str-menu-item ${danger ? 'str-danger' : ''}"
    role="menuitem"
    @click=${run}
  >
    ${label}
  </button>`;

/** All emoji, in the chat's dialog: the menu closes with a choice, so it can't hold them */
const pickReaction = (message: ChatMessage, { messages: m, on, customEmoji = [] }: RowContext) => {
  void import('@stufftr/ui/web/emoji-picker');
  const picker = document.createElement('str-emoji-picker');
  picker.custom = customEmoji;
  picker.addEventListener('str-emoji', (e) => {
    const { emoji, image } = (e as CustomEvent<EmojiPick>).detail;
    on.react(message, emoji, image);
    picker.dispatchEvent(new Event('close'));
  });
  on.show(m.reactMore, picker);
};

const quickReactions = (message: ChatMessage, context: RowContext) => {
  const { messages: m, on } = context;
  return html`<div class="quick">
    ${QUICK_REACTIONS.map(
      (emoji) =>
        html`<button
          type="button"
          class="str-icon-button"
          aria-label=${m.react(emoji)}
          @click=${() => on.react(message, emoji)}
        >
          ${emoji}
        </button>`
    )}
    <button
      type="button"
      class="str-icon-button"
      aria-label=${m.reactMore}
      title=${m.reactMore}
      @click=${() => pickReaction(message, context)}
    >
      ${icon('add')}
    </button>
  </div>`;
};

const replyItems = (entry: TimelineEntry, { messages: m, on, canWrite }: RowContext) => {
  if (!canWrite) return nothing;
  const { id } = entry.message;
  return html`${item(m.reply, () => on.reply(entry))}
  ${on.thread ? item(m.replyInThread, () => on.thread?.(id)) : nothing}`;
};

const menu = (entry: TimelineEntry, context: RowContext) => {
  const { messages: m, on, chat, canWrite, canReact, level } = context;
  const { message, text } = entry;
  const own = message.pubkey === chat.pubkey;
  const isText = !typedContent(message) && chat.attachments(message).length === 0;
  return html`<str-menu-button label=${m.messageMenu}>
    ${canReact ? quickReactions(message, context) : nothing}
    ${replyItems(entry, context)}
    ${text ? item(m.copy, () => void copyText(text)) : nothing}
    ${on.select ? item(m.select, () => on.select?.(message.id)) : nothing}
    ${item(context.pinnedIds?.has(message.id) ? m.unpinMessage : m.pinMessage, () => on.togglePin(message))}
    ${messageItems(entry, context).map(({ label, run }) => item(label, run))}
    ${canWrite && typedContent(message) ? item(m.shareAgain, () => on.shareAgain(message)) : nothing}
    ${messageActionsFor(message, level).map((a) => item(a.label, () => on.act(a, message)))}
    ${canWrite && own && isText && level !== 'public' ? item(m.edit, () => on.edit(entry)) : nothing}
    ${canWrite && !own && context.conversation.transport === 'nip28' ? item(m.hide, () => on.send(hide(message))) : nothing}
    ${on.block && !own ? item(m.block(nameOf(message.pubkey, chat.nicknames())), () => on.block?.(message.pubkey)) : nothing}
    ${item(m.showDetails, () => on.details(entry))}
    ${item(m.deleteForMe, () => on.hideForMe(message), true)}
    ${canWrite && own ? item(m.delete, () => on.remove(message), true) : nothing}
  </str-menu-button>`;
};

const quoted = ({ hidden, deleted, text }: TimelineEntry, m: ChatMessages): string => {
  if (hidden) return hiddenText(hidden, m);
  return deleted ? m.deleted : text.slice(0, 120);
};

const quote = (message: ChatMessage, context: RowContext) => {
  const id = repliedTo(message) ?? '';
  // In a thread, a reply to its first message says nothing new
  const to = id === context.thread ? undefined : context.entries.get(id);
  return to
    ? html`<button type="button" class="quote" @click=${() => context.on.jump(to.message.id)}>
        ${nameOf(to.message.pubkey, context.chat.nicknames())}: ${quoted(to, context.messages)}
      </button>`
    : nothing;
};

/** ⏱ on a message that disappears, with when */
const timer = (message: ChatMessage, { conversation, messages: m }: RowContext) => {
  const at = expiresAt(message, conversation);
  return at
    ? html`<span title=${m.disappearsAt(new Date(at * 1000).toLocaleString())}>⏱</span>`
    : nothing;
};

/** ✓ a relay took it; ✓✓ someone read it, if they share that (#626) */
const sent = (message: ChatMessage, { messages: m, chat }: RowContext) => {
  const readers = readersOf(chat.pubkey, message).map((p) => nameOf(p, chat.nicknames()));
  const label = readers.length > 0 ? m.readBy(readers) : m.sent;
  return html`<span role="img" title=${label} aria-label=${label}
    >${readers.length > 0 ? '✓✓' : '✓'}</span
  >`;
};

const status = ({ message, edited, hidden }: TimelineEntry, context: RowContext) => {
  const { messages: m, on, chat } = context;
  return html`
  <div class="meta">
    ${message.hidden && !hidden ? html`<span>${hiddenText(message.hidden, m)}</span>` : nothing}
    ${edited ? html`<span>${m.edited}</span>` : nothing} ${timer(message, context)}
    <time datetime=${new Date(message.created_at * 1000).toISOString()}
      >${clock(message.created_at)}</time
    >
    ${
      message.pubkey !== chat.pubkey
        ? nothing
        : message.state === 'failed'
          ? html`<button
              type="button"
              class="str-button str-danger str-small"
              @click=${() => on.retry(message)}
            >
              ${isDryRun() ? m.notSentTesting : m.notSent} · ${m.retry}
            </button>`
          : message.state === 'sending'
            ? html`<span title=${m.sending} aria-label=${m.sending}>◌</span>`
            : sent(message, context)
    }
  </div>
`;
};

const reactions = (entry: TimelineEntry, context: RowContext) => {
  const { message, replies } = entry;
  const question = questionOf(message);
  const all = question ? otherReactions(question, entry.reactions) : entry.reactions;
  const open = replies > 0 ? context.on.thread : undefined;
  return all.length === 0 && !open
    ? nothing
    : html`<div class="reactions">
        ${all.map(
          ({ emoji, image, pubkeys }) =>
            html`<button
              type="button"
              class="str-chip"
              part="chip"
              title=${pubkeys.map((p) => nameOf(p, context.chat.nicknames())).join(', ')}
              aria-pressed=${pubkeys.includes(context.chat.pubkey)}
              ?disabled=${!context.canReact || pubkeys.includes(context.chat.pubkey)}
              @click=${() => context.on.react(message, emoji, image)}
            >
              ${image && context.level === 'public' ? emojiPicture(emoji, image) : emoji}
              ${pubkeys.length > 1 ? pubkeys.length : nothing}
            </button>`
        )}
        ${open ? repliesBadge(entry, context.messages.replies(replies), open) : nothing}
      </div>`;
};

const authorAvatar = (
  pubkey: string,
  name: string,
  first: boolean,
  onPerson?: (pubkey: string) => void
) => {
  if (!first) return html`<span class="indent"></span>`;
  const img = avatar(name, pictureOf(pubkey));
  return onPerson
    ? html`<button
        type="button"
        class="author-trigger"
        aria-label=${name}
        @click=${() => onPerson(pubkey)}
      >
        ${img}
      </button>`
    : img;
};

const authorHeading = (pubkey: string, name: string, onPerson?: (pubkey: string) => void) =>
  onPerson
    ? html`<button type="button" class="author author-trigger" @click=${() => onPerson(pubkey)}>
        ${name}
      </button>`
    : html`<div class="author">${name}</div>`;

/** The title of a forum post: a chat message (kind 9) with a `subject` */
const heading = ({ message, hidden, deleted }: TimelineEntry) => {
  const title = message.kind === 9 && !hidden && !deleted && tagValue(message.tags, 'subject');
  return title ? html`<div class="heading" part="heading">${title.slice(0, 200)}</div>` : nothing;
};

/** `first`: the author's first message in a row, which shows who they are */
export const messageRow = (entry: TimelineEntry, first: boolean, context: RowContext) => {
  const { message } = entry;
  const own = message.pubkey === context.chat.pubkey;
  const isGroup = !isOneToOne(context.conversation);
  const name = nameOf(message.pubkey, context.chat.nicknames());
  const focused = context.focusedId === message.id;
  const selected = !!context.selectedIds?.has(message.id);
  const showAuthor = !own && isGroup;
  return html`<div
    class=${classMap({ row: true, own, first, focused })}
    data-id=${message.id}
    aria-selected=${focused || selected ? 'true' : 'false'}
  >
    ${
      context.selecting && !entry.deleted
        ? html`<input
            type="checkbox"
            class="select-box str-checkbox"
            aria-label=${context.messages.selectMessage}
            .checked=${selected}
            @change=${() => context.on.select?.(message.id)}
          />`
        : nothing
    }
    ${showAuthor ? authorAvatar(message.pubkey, name, first, context.on.person) : nothing}
    <div class="column">
      <div class="bubble" part="card">
        ${showAuthor && first ? authorHeading(message.pubkey, name, context.on.person) : nothing}
        ${quote(message, context)} ${heading(entry)} ${messageBody(entry, context)} ${status(entry, context)}
      </div>
      ${reactions(entry, context)}
    </div>
    ${entry.deleted || context.selecting ? nothing : menu(entry, context)}
  </div>`;
};
