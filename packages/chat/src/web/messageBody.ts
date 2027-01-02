/**
 * What a message shows: an app's view, a plugin's value, files, or text. In private chats nothing
 * loads from other servers unless the user asks, or already writes with these people.
 */

import { type CustomEmoji, splitCustomEmoji } from '@stufftr/core/nostr/customEmoji';
import { linkRules, viewLink } from '@stufftr/plugin-links';
import { renderMarkdown } from '@stufftr/plugin-markdown';
import '@stufftr/plugin-links/web';
import { toPubkey } from '@stufftr/signer';
import { html, nothing, type TemplateResult } from 'lit';
import { guard } from 'lit/directives/guard.js';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import type { Chat } from '../chat';
import { showsPlugin } from '../chatForm';
import type { ChatMessages } from '../chatMessages';
import { fieldValueOf, loadsNothing } from '../fieldMessages';
import { askedForm } from '../forms';
import { joinRequestOf } from '../joinRequests';
import { manifestIn } from '../manifestIn';
import { typedContent } from '../messages';
import { messageViewFor } from '../messageViews';
import { nameOf } from '../people';
import { questionOf } from '../questions';
import type { TimelineEntry } from '../timeline';
import type {
  ChatMessage,
  Conversation,
  HiddenReason,
  MessageDraft,
  SecurityLevel,
} from '../types';
import './fileElement';
import './formElement';
import './joinRequestElement';
import './lazyElement';
import './manifestCard';
import { fieldView, manifestView } from './plugins';
import { questionChoices } from './questionBody';

export interface BodyContext {
  chat: Chat;
  conversation: Conversation;
  level: SecurityLevel;
  plugins: readonly string[];
  /** The user writes here too, so files may load by themselves */
  trusted: boolean;
  messages: ChatMessages;
  /** Shows a message someone else took away */
  reveal?: (id: string) => void;
  /** Sends the user's answer to a question; undefined where they can't react */
  answer?: (drafts: readonly MessageDraft[]) => void;
  /** Sends the user's answer to a form; undefined where they can't write */
  fillIn?: (draft: MessageDraft) => void;
}

/** A custom emoji (NIP-30) */
export const emojiPicture = (emoji: string, image: string) =>
  html`<img class="str-custom-emoji" src=${image} alt=${emoji} title=${emoji} referrerpolicy="no-referrer" />`;

const MENTION = /(?:nostr:|@)*(n(?:pub|profile)1[02-9ac-hj-np-z]+)/g;

/** Punctuation of a name means nothing in Markdown */
const escapeMarkdown = (text: string): string => text.replace(/[\\`*_{}[\]()#+\-.!|<>~]/g, '\\$&');

const withNames = (text: string, show: (name: string) => string): string =>
  text.replace(MENTION, (all, person: string) => {
    const pubkey = toPubkey(person);
    return pubkey ? show(nameOf(pubkey)) : all;
  });

/** The first link that has a player */
const playable = (text: string): string | undefined =>
  (text.match(/https:\/\/[^\s<>)"]+/g) ?? []).find(
    (url) => viewLink(url, linkRules()).format === 'embed'
  );

/** A text, below the card of the manifest it holds (#848) */
const textBody = (
  text: string,
  { message, emoji }: TimelineEntry,
  context: BodyContext
): TemplateResult => {
  const sent = manifestIn(text);
  const plain = plainBody(text, context, emoji);
  return sent
    ? html`<str-chat-manifest
        exportparts="card, button"
        .sent=${guard([text], () => sent)}
        .message=${message}
        .messages=${context.messages}
        >${plain}</str-chat-manifest
      >`
    : plain;
};

/** A text without formatting, its custom emoji as pictures */
const withPictures = (text: string, emoji: readonly CustomEmoji[]) =>
  splitCustomEmoji(text, emoji).map((part) =>
    typeof part === 'string' ? part : emojiPicture(`:${part.shortcode}:`, part.image)
  );

/** In a private chat a custom emoji stays its `:shortcode:`: its picture is on someone's server */
const plainBody = (
  text: string,
  context: BodyContext,
  inText: readonly CustomEmoji[] = []
): TemplateResult => {
  const isPublic = context.level === 'public';
  const emoji = isPublic ? inText : [];
  const content = showsPlugin(context.plugins, 'markdown')
    ? unsafeHTML(
        renderMarkdown(
          withNames(text, (name) => `**@${escapeMarkdown(name)}**`),
          { images: isPublic, emoji }
        )
      )
    : withPictures(
        withNames(text, (name) => `@${name}`),
        emoji
      );
  const url = showsPlugin(context.plugins, 'links') ? playable(text) : undefined;
  return html`<div class="content" part="content">${content}</div>
    ${
      url
        ? html`<str-embed .url=${url} .showUrl=${false} ?autoplay-load=${isPublic}></str-embed>`
        : nothing
    }`;
};

const resharedNote = (entry: TimelineEntry, m: ChatMessages) => {
  const from = typedContent(entry.message)?.resharedFrom;
  return from ? html`<div class="meta">${m.sharedAgain(nameOf(from.pubkey))}</div>` : nothing;
};

/** A plugin's view of the message's value, or its manifest's view of its data */
const richView = ({ message }: TimelineEntry, { plugins, messages: m }: BodyContext) => {
  const value = fieldValueOf(message);
  if (value) {
    return showsPlugin(plugins, value.plugin)
      ? {
          load: () => fieldView(value),
          what: m.plugins[value.plugin] ?? value.plugin,
          heading: value.label,
          auto: loadsNothing(value.plugin),
        }
      : undefined;
  }
  const typed = typedContent(message);
  return typed?.manifest
    ? { load: () => manifestView(message, typed), what: m.details, heading: '', auto: false }
    : undefined;
};

/** Why someone else took a message away */
export const hiddenText = (reason: HiddenReason, m: ChatMessages): string =>
  reason === 'banned' ? m.authorBanned : m.removedByModerator;

const hiddenBody = (message: ChatMessage, reason: HiddenReason, context: BodyContext) =>
  html`<div class="gone">
    ${hiddenText(reason, context.messages)}
    ${
      context.reveal
        ? html`<button
            type="button"
            class="str-button str-text str-small"
            part="button"
            @click=${() => context.reveal?.(message.id)}
          >
            ${context.messages.show}
          </button>`
        : nothing
    }
  </div>`;

export const messageBody = (entry: TimelineEntry, context: BodyContext): unknown => {
  const { chat, conversation, level, messages: m } = context;
  const { message, text } = entry;
  if (entry.hidden) return hiddenBody(message, entry.hidden, context);
  if (entry.deleted) return html`<div class="gone">${m.deleted}</div>`;
  const isPublic = level === 'public';
  const own = message.pubkey === chat.pubkey;
  const view = messageViewFor(message);
  if (view) {
    // Made once: its element keeps what the user does in it
    const shown = guard([message.id], () =>
      view({
        message,
        data: typedContent(message)?.data,
        conversation,
        level,
        pubkey: chat.pubkey,
        reply: (draft) => chat.send(conversation.id, draft),
      })
    );
    return html`${shown}${resharedNote(entry, m)}`;
  }
  const question = questionOf(message);
  if (question) {
    return html`${plainBody(question.text, context, entry.emoji)}${questionChoices(question, entry, context)}${resharedNote(entry, m)}`;
  }
  const form = askedForm(message);
  if (form) {
    return html`${plainBody(text, context)}${
      context.fillIn
        ? html`<str-chat-form
            exportparts="button, primary, input, error"
            .address=${form}
            .message=${message}
            .messages=${m}
            ?auto=${isPublic && !own}
            @chat-answer=${(e: CustomEvent<MessageDraft>) => context.fillIn?.(e.detail)}
          ></str-chat-form>`
        : nothing
    }${resharedNote(entry, m)}`;
  }
  const asked = joinRequestOf(message);
  if (asked) {
    return html`<str-chat-join-request
        exportparts="button, input, error"
        .chat=${chat}
        .conversation=${conversation}
        .message=${message}
        .messages=${m}
        >${plainBody(text, context)}</str-chat-join-request
      >${resharedNote(entry, m)}`;
  }
  const rich = richView(entry, context);
  if (rich) {
    return html`<str-chat-lazy
        .load=${rich.load}
        .text=${text}
        .what=${rich.what}
        .heading=${rich.heading}
        .messages=${m}
        ?auto=${isPublic || own || rich.auto}
      ></str-chat-lazy
      >${resharedNote(entry, m)}`;
  }
  const files = showsPlugin(context.plugins, 'media') ? chat.attachments(message) : [];
  // A file's address isn't text to read
  const caption = files.some((f) => f.url === text) ? '' : text;
  return html`${files.map(
    (attachment) =>
      html`<str-chat-file
        .chat=${chat}
        .message=${message}
        .attachment=${attachment}
        .messages=${m}
        ?auto=${own || isPublic || context.trusted}
      ></str-chat-file>`
  )}${caption ? textBody(caption, entry, context) : nothing}${resharedNote(entry, m)}`;
};
