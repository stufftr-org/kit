/**
 * Dialogs inside the conversation (an action's view, adding people, asking before an action), and
 * the offer to upgrade
 */

import '@stufftr/ui/web/confirm-dialog';
import '@stufftr/ui/web/dialog';
import '@stufftr/ui/web/prompt-dialog';
import { html, type TemplateResult } from 'lit';
import type { Chat } from '../chat';
import type { ChatMessages } from '../chatMessages';
import type { OpenedConversation } from '../openConversation';
import type { Conversation, TransportId } from '../types';
import { securityChoice } from './chatHeader';
import './peopleElement';

export const actionDialog = (panel: { label: string; view: HTMLElement }, close: () => void) =>
  html`<str-dialog open heading=${panel.label} @close=${close}>${panel.view}</str-dialog>`;

/** What the chat asks before an action (leaving it, a less secure transport) */
export interface ChatQuestion {
  message: string;
  /** The primary button's text */
  confirm: string;
  /** The action destroys something */
  danger?: boolean;
  /** Runs once the user confirms */
  run: () => void;
}

/** Asks `question`; `close` forgets it, also before the action runs */
export const questionDialog = (question: ChatQuestion, m: ChatMessages, close: () => void) =>
  html`<str-confirm-dialog
    open
    message=${question.message}
    confirm-label=${question.confirm}
    cancel-label=${m.cancel}
    variant=${question.danger ? 'danger' : 'default'}
    @str-confirm=${() => {
      close();
      question.run();
    }}
    @str-cancel=${close}
  ></str-confirm-dialog>`;

/** Adds people to a group. Its styles: `formStyles` */
export const addPeopleDialog = (
  { chat, conversation }: { chat: Chat; conversation: Conversation },
  picked: readonly string[],
  m: ChatMessages,
  on: { people: (pubkeys: string[]) => void; add: () => void; close: () => void }
) => html`<str-dialog open heading=${m.addPerson} @close=${on.close}>
  <form
    class="form"
    @submit=${(e: SubmitEvent) => {
      e.preventDefault();
      if (picked.length > 0) on.add();
    }}
  >
    <str-chat-people
      exportparts="input, menu, avatar"
      .chat=${chat}
      .conversation=${conversation}
      .messages=${m}
      @chat-people=${(e: CustomEvent<string[]>) => on.people(e.detail)}
    ></str-chat-people>
    <button
      type="submit"
      class="str-button str-filled"
      part="button primary"
      ?disabled=${picked.length === 0}
    >
      ${m.add}
    </button>
  </form>
</str-dialog>`;

/** The chat's name for the user alone */
export const renameDialog = (
  value: string,
  m: ChatMessages,
  on: { save: (value: string) => void; close: () => void }
) => html`<str-prompt-dialog
  open
  heading=${m.renameChat}
  label=${m.chatName}
  hint=${m.chatNameHint}
  .value=${value}
  confirm-label=${m.saveName}
  cancel-label=${m.cancel}
  @str-submit=${(e: CustomEvent<{ value: string }>) => on.save(e.detail.value)}
  @str-cancel=${on.close}
></str-prompt-dialog>`;

export const upgradeOffer = (
  m: ChatMessages,
  isSwitching: boolean,
  on: { use: () => void; close: () => void }
) => html`<div
  class="notice str-message str-success"
>
  <p role="status">${isSwitching ? m.starting : m.upgradeText}</p>
  <button
    type="button"
    class="str-button str-tonal str-small"
    part="button"
    ?disabled=${isSwitching}
    @click=${on.use}
  >
    ${m.upgrade}
  </button>
  <button type="button" class="str-button str-text str-small" part="button" @click=${on.close}>
    ${m.notNow}
  </button>
</div>`;

/** Shown when no conversation is open yet (loading, security choice, sign-in, or error) */
export const withoutConversation = (
  opened: OpenedConversation,
  opening: boolean,
  guestNeedsSignIn: boolean,
  m: ChatMessages,
  chat: Chat | undefined,
  on: { signIn: () => TemplateResult; use: (transport: TransportId) => void }
) => {
  if (opened.type === 'choose') return securityChoice(opened, chat, m, on);
  if (opening) return html`<div class="str-loading">${m.loading}</div>`;
  if (guestNeedsSignIn) return on.signIn();
  return html`<div class="str-empty">
    ${opened.type === 'error' ? m.failed(opened.error.message) : m.nothingOpen}
  </div>`;
};

/** Leaving a channel leaves its community, also from the details of one that is closed: say so */
export const leaveQuestion = (
  { closed, community }: Conversation,
  how: 'leave' | 'delete',
  m: ChatMessages
): string => {
  if (how === 'delete') return closed === 'removed' ? m.deleteHereConfirm : m.deleteChannelConfirm;
  return community ? m.leaveCommunityConfirm(community.title || m.community) : m.leaveConfirm;
};
