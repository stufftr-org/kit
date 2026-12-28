/**
 * What <str-chat> sends from its input: the text (a reply, an edit, mentions) with the files
 * waiting with it, and the form it gets from `input` (inline JSON or a manifest's address).
 */

import { fetchManifestByATag } from '@stufftr/manifest/lookup';
import { toPubkey } from '@stufftr/signer';
import { html } from 'lit';
import { sendWithFiles } from '../browser/sendFile';
import { filePlace } from '../browser/stagedFiles';
import { sendFileLater, shouldWait } from '../browser/waitingFiles';
import { type ChatForm, chatFormOf, parseChatForm, showsPlugin } from '../chatForm';
import type { ChatMessages } from '../chatMessages';
import type { NavCommand } from '../keyboardNav';
import { edit, textMessage } from '../messages';
import { nameOf } from '../people';
import { transportName } from '../security';
import type { Conversation, MessageDraft, SecurityLevel } from '../types';
import type { NostrChat } from './chatElement';

const draftOf = (chat: NostrChat, text: string): MessageDraft => {
  const { _editing: editing, _replyTo: to } = chat;
  if (editing) return edit(editing.message, text);
  const mentions = (text.match(/n(?:pub|profile)1[02-9ac-hj-np-z]+/g) ?? []).flatMap(
    (person) => toPubkey(person) ?? []
  );
  return textMessage(text, { ...(to ? { replyTo: to.message } : {}), mentions });
};

async function sendFromInput(
  element: NostrChat,
  text: string,
  files: readonly File[] = []
): Promise<void> {
  const draft = text ? draftOf(element, text) : undefined;
  element._cancel();
  element._setDraft('', true);
  if (files.length === 0) {
    if (draft) await element._send(draft);
    return;
  }
  const id = element._open?.id;
  const chat = await element._writer();
  if (!chat || !id) return;
  if (shouldWait()) {
    // Offline or waiting for wifi: the files go later, each on its own, the text now
    for (const file of files) await sendFileLater(chat, id, file, element._threadRoot?.id);
    if (draft) await element._send(draft);
    return;
  }
  element._uploading = true;
  element._report(await sendWithFiles(chat, id, files, draft));
  element._uploading = false;
}

/** The input's form: `input` as JSON or a manifest's `30078:` address, else from the plugins */
export async function loadForm(
  input: string | ChatForm | undefined,
  plugins: readonly string[]
): Promise<ChatForm> {
  if (!input) return chatFormOf(plugins);
  if (typeof input !== 'string') return input;
  if (input.trim().startsWith('{')) return parseChatForm(input) ?? chatFormOf(plugins);
  const manifest = (await fetchManifestByATag(input).catch(() => undefined))?.manifest;
  return manifest ?? chatFormOf(plugins);
}

/** In the input's place where nothing can be written anymore */
export const closedNote = (closed: 'removed' | 'deleted', m: ChatMessages) =>
  html`<div class="notice str-message" role="status">
    ${closed === 'deleted' ? m.channelDeleted : m.noLongerIn}
  </div>`;

/** Renders the waiting-files banner and <str-chat-input> for an open conversation */
export function chatInputView(
  element: NostrChat,
  conversation: Conversation,
  level: SecurityLevel
) {
  const m = element._m;
  const { _replyTo: to, _editing: editing } = element;
  const context = editing
    ? m.editing
    : to
      ? `${m.replyingTo(nameOf(to.message.pubkey, element._chat?.nicknames()))}: ${to.text}`
      : '';
  const people =
    conversation.members.length > 0
      ? conversation.members
      : [...new Set(element._chat?.messages(conversation.id).map((e) => e.pubkey))];
  return html`<str-chat-waiting
      .chat=${element._chat}
      .conversation=${conversation.id}
      .messages=${m}
    ></str-chat-waiting>
    <str-chat-input
      exportparts="input, button, primary, hint"
      .text=${element._text}
      .context=${context}
      .place=${filePlace(element._chat?.pubkey ?? '', conversation.id, element._threadRoot?.id)}
      .people=${people.filter((p) => p !== element._chat?.pubkey)}
      .form=${element._form}
      .mentions=${showsPlugin(element._viewPlugins, 'profile')}
      .security=${`${transportName(conversation.transport, m)} · ${m.levels[level]}`}
      .securityHint=${m.levelHints[level]}
      ?uploading=${element._uploading}
      ?navigating=${!!element._navId}
      ?files-button=${element.filesButton}
      .messages=${m}
      @chat-text=${(e: CustomEvent<string>) => element._setDraft(e.detail)}
      @chat-nav=${(e: CustomEvent<NavCommand>) => element._onNav(e.detail)}
      @chat-send=${({
        detail,
      }: CustomEvent<{ draft?: MessageDraft; text?: string; files?: File[] }>) =>
        detail.draft
          ? void element._send(detail.draft)
          : void sendFromInput(element, detail.text ?? '', detail.files)}
      @chat-cancel=${() => element._cancel()}
    ></str-chat-input>`;
}
