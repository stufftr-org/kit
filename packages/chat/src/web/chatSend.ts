/**
 * What <str-chat> sends from its input: the text (a reply, an edit, mentions) with the files
 * waiting with it, and the form it gets from `input` (inline JSON or a manifest's address).
 */

import { fetchManifestByATag } from '@stufftr/manifest/lookup';
import { type MediaPluginConfig, maxFiles } from '@stufftr/plugin-media';
import { toPubkey } from '@stufftr/signer';
import { html, nothing, type TemplateResult } from 'lit';
import { addDraftFiles, draftFilesIn, loadDraftFiles, setDraftFiles } from '../browser/draftFiles';
import { sendWithFiles } from '../browser/sendFile';
import { sendFileLater, shouldWait } from '../browser/waitingFiles';
import { type ChatForm, chatFormOf, formParts, parseChatForm, showsPlugin } from '../chatForm';
import type { ChatMessages } from '../chatMessages';
import type { NavCommand } from '../keyboardNav';
import { edit, textMessage } from '../messages';
import { nameOf } from '../people';
import { movedTo } from '../removeFromGroup';
import { isOneToOne, transportName } from '../security';
import type { Conversation, MessageDraft, SecurityLevel } from '../types';
import type { NostrChat } from './chatElement';
import { withEmojiTags } from './customEmoji';
import { requestNote } from './requestNote';
import { tabNotice } from './tabNotice';
import './formElement';
import { goTo } from './threadView';

type Moved = NonNullable<ReturnType<typeof movedTo>>;

const draftOf = (chat: NostrChat, text: string): MessageDraft => {
  const { _editing: editing, _replyTo: to } = chat;
  if (editing) return edit(editing.message, text);
  const mentions = (text.match(/n(?:pub|profile)1[02-9ac-hj-np-z]+/g) ?? []).flatMap(
    (person) => toPubkey(person) ?? []
  );
  return textMessage(text, { ...(to ? { replyTo: to.message } : {}), mentions });
};

/** Files for the open chat's draft, or its thread's; too large ones are named under the text box */
async function addFiles(element: NostrChat, files: readonly File[]): Promise<void> {
  const { _chat: chat, _open: open, _threadRoot: root } = element;
  const field = formParts(element._form).files;
  if (!chat || !open || !field) return;
  element._fileProblem = '';
  element._filesState = 'adding';
  try {
    const tooLarge = await addDraftFiles(chat, open.id, files, {
      thread: root?.id,
      config: field.input as MediaPluginConfig | undefined,
      max: maxFiles(field),
    });
    if (tooLarge.length > 0) element._fileProblem = element._m.tooLarge(tooLarge);
  } catch (e) {
    // E.g. no room left on the device
    element._fileProblem = element._m.failed(e instanceof Error ? e.message : String(e));
  } finally {
    element._filesState = undefined;
  }
}

/** Shows the files of the draft that is open now, once they are loaded from this device */
export async function showFiles(element: NostrChat): Promise<void> {
  const { _chat: chat, _open: open, _threadRoot: root } = element;
  const files = draftFilesIn(element._settings, root?.id);
  if (chat && open && files.length > 0) await loadDraftFiles(chat, open.id, root?.id);
  // Another chat or thread was opened meanwhile: it shows its own
  if (element._open?.id === open?.id && element._threadRoot?.id === root?.id)
    element._files = files;
}

async function removeFile(element: NostrChat, url: string): Promise<void> {
  const { _chat: chat, _open: open, _threadRoot: root, _files: files } = element;
  const rest = files.filter((file) => file.url !== url);
  if (chat && open) await setDraftFiles(chat, open.id, rest, root?.id);
}

async function sendFromInput(
  element: NostrChat,
  text: string,
  files: readonly File[] = []
): Promise<void> {
  const draft = text ? withEmojiTags(draftOf(element, text), element._customEmoji) : undefined;
  element._cancel();
  element._setDraft('', true);
  if (files.length === 0) {
    if (draft) await element._send(draft);
    return;
  }
  const id = element._open?.id;
  const thread = element._threadRoot?.id;
  const chat = await element._writer();
  if (!chat || !id) return;
  element._fileProblem = '';
  if (shouldWait()) {
    // Offline or waiting for wifi: the files go later, each on its own, the text now
    for (const file of files) await sendFileLater(chat, id, file, thread);
    await setDraftFiles(chat, id, [], thread);
    if (draft) await element._send(draft);
    return;
  }
  element._filesState = 'uploading';
  const result = await sendWithFiles(chat, id, files, draft);
  element._report(result);
  // Not sent: the photos stay in the draft, and the text comes back to them
  if (result.success) await setDraftFiles(chat, id, [], thread);
  else if (element._open?.id === id && !element._text) element._setDraft(text, true);
  element._filesState = undefined;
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

/** In the input's place where the user can't write */
export const closedNote = (
  { closed, community }: Pick<Conversation, 'closed' | 'community'>,
  m: ChatMessages
) => {
  const text = {
    deleted: m.channelDeleted,
    removed: community ? m.noLongerIn : m.noLongerInChat,
    noAccess: m.noAccess,
    readOnly: m.readOnly,
  };
  return html`<div class="notice str-message" role="status">${text[closed ?? 'readOnly']}</div>`;
};

/** Blocks a person, or not anymore; the chat says what went wrong */
export async function setBlocked(
  element: NostrChat,
  person: string,
  isBlocked: boolean
): Promise<void> {
  const result = await element._chat?.block(person, isBlocked);
  if (result) element._report(result);
}

/** In the input's place in the user's chat with a person they blocked */
export function blockedNote(element: NostrChat, conversation: Conversation) {
  const { _chat: chat, _m: m } = element;
  const person = conversation.members.find((p) => chat?.isBlocked(p));
  if (!person || !isOneToOne(conversation)) return undefined;
  return html`<div class="notice str-message" role="status">
    ${m.blocked}
    <button
      type="button"
      class="str-button str-outlined str-small"
      part="button"
      @click=${() => void setBlocked(element, person, false)}
    >
      ${m.unblock}
    </button>
  </div>`;
}

/**
 * In a group that goes on without somebody: what is written here still reaches them, so the note
 * stands in the input's place until the user says to write here anyway (#1081)
 */
function movedNote(element: NostrChat, moved: Moved, asked?: { id: string; context: string }) {
  const { _chat: chat, _m: m } = element;
  const name = nameOf(moved.without, chat?.nicknames());
  const button = (label: string, look: string, press: () => void) =>
    html`<button type="button" class="str-button ${look} str-small" part="button" @click=${press}>
      ${label}
    </button>`;
  const writeHere = async (id: string) => {
    element._writesAnyway = id;
    await element.updateComplete;
    const input = element.renderRoot.querySelector('str-chat-input');
    await input?.updateComplete;
    input?.focus();
  };
  return html`<div class="notice str-message" role="status">
    <p>${m.groupMovedNote(name)} ${m.movedStillReads(name)}</p>
    ${asked?.context ? html`<p>${asked.context}</p>` : nothing}
    <div class="str-toolbar">
      ${button(m.openMoved, 'str-outlined', () => goTo(element, moved.conversation))}
      ${asked ? button(m.writeAnyway, 'str-text', () => void writeHere(asked.id)) : nothing}
    </div>
  </div>`;
}

function inputPart(
  element: NostrChat,
  conversation: Conversation,
  level: SecurityLevel,
  context: string,
  people: readonly string[]
) {
  const m = element._m;
  return html`<str-chat-input
      exportparts="input, button, primary, hint"
      .text=${element._text}
      .context=${context}
      .files=${element._files}
      .problem=${element._fileProblem}
      .people=${people.filter((p) => p !== element._chat?.pubkey)}
      .form=${element._form}
      .mentions=${showsPlugin(element._viewPlugins, 'profile')}
      .security=${`${transportName(conversation.transport, m)} · ${m.levels[level]}`}
      .securityHint=${m.levelHints[level]}
      ?uploading=${element._filesState === 'uploading'}
      ?adding=${element._filesState === 'adding'}
      ?navigating=${!!element._navId}
      ?files-button=${element.filesButton}
      ?questions=${!element.input && !!element._transport?.capabilities.reactions}
      ?forms=${!element.input}
      .customEmoji=${element._customEmoji}
      .messages=${m}
      @chat-text=${(e: CustomEvent<string>) => element._setDraft(e.detail)}
      @chat-nav=${(e: CustomEvent<NavCommand>) => element._onNav(e.detail)}
      @chat-send=${({
        detail,
      }: CustomEvent<{ draft?: MessageDraft; text?: string; files?: File[] }>) =>
        detail.draft
          ? void element._send(detail.draft)
          : void sendFromInput(element, detail.text ?? '', detail.files)}
      @chat-files-add=${(e: CustomEvent<File[]>) => void addFiles(element, e.detail)}
      @chat-file-remove=${(e: CustomEvent<string>) => void removeFile(element, e.detail)}
      @chat-cancel=${() => element._cancel()}
    ></str-chat-input>`;
}

/** The app's own form in the input's place; `isWriting`: a reply or an edit, which need the input */
const withForm = (element: NostrChat, input: TemplateResult, isWriting: boolean) =>
  element.form
    ? html`<str-chat-form
        class="own-form"
        exportparts="button, primary, input, error"
        auto
        .address=${element.form}
        .messages=${element._m}
        ?aside=${isWriting}
        @chat-answer=${(e: CustomEvent<MessageDraft>) => void element._send(e.detail)}
        >${input}</str-chat-form
      >`
    : input;

/** Renders the waiting-files banner and <str-chat-input> for an open conversation */
export function chatInputView(
  element: NostrChat,
  conversation: Conversation,
  level: SecurityLevel
) {
  const m = element._m;
  const chat = element._chat;
  // What was written stays: it's back once this tab has the chat
  const elsewhere = chat ? tabNotice(chat, conversation.transport, m) : nothing;
  if (elsewhere !== nothing) return elsewhere;
  if (element._settings.request === 'pending') return requestNote(element, conversation);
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
  const moved = chat && movedTo(chat, conversation);
  // An edit is of a message they have already
  const isAsked = moved && !editing && element._writesAnyway !== conversation.id;
  return html`${moved ? movedNote(element, moved, isAsked ? { id: conversation.id, context } : undefined) : nothing}
    <str-chat-waiting
      .chat=${element._chat}
      .conversation=${conversation.id}
      .messages=${m}
    ></str-chat-waiting>
    ${isAsked ? nothing : withForm(element, inputPart(element, conversation, level, context, people), !!context)}`;
}
