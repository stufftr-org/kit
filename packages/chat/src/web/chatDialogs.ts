/**
 * Dialogs inside the conversation (an action's view, adding people, asking before an action), and
 * the offer to upgrade
 */

import '@stufftr/ui/web/confirm-dialog';
import '@stufftr/ui/web/dialog';
import '@stufftr/ui/web/prompt-dialog';
import { html, type TemplateResult } from 'lit';
import type { OpenedConversation } from '../openConversation';
import type { Conversation, TransportId } from '../types';
import { securityChoice } from './chatHeader';
import type { ChatMessages } from './chatMessages';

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

export const inviteDialog = (
  m: ChatMessages,
  on: { add: (people: string) => void; close: () => void }
) => html`<str-prompt-dialog
  open
  required
  heading=${m.addPerson}
  label=${m.people}
  hint=${m.peopleHint}
  confirm-label=${m.add}
  cancel-label=${m.cancel}
  @str-submit=${(e: CustomEvent<{ value: string }>) => on.add(e.detail.value)}
  @str-cancel=${on.close}
></str-prompt-dialog>`;

export const renameDialog = (
  options: {
    heading: string;
    label: string;
    hint: string;
    value: string;
    save: string;
    cancel: string;
  },
  on: { save: (value: string) => void; close: () => void }
) => html`<str-prompt-dialog
  open
  heading=${options.heading}
  label=${options.label}
  hint=${options.hint}
  .value=${options.value}
  confirm-label=${options.save}
  cancel-label=${options.cancel}
  @str-submit=${(e: CustomEvent<{ value: string }>) => on.save(e.detail.value)}
  @str-cancel=${on.close}
></str-prompt-dialog>`;

export type RenameTarget = { kind: 'chat' } | { kind: 'nickname'; pubkey: string };

/** Builds the rename-chat or set-nickname dialog for `<str-chat>` */
export const chatRenameDialog = (
  target: RenameTarget,
  currentValue: string,
  m: ChatMessages,
  on: { save: (value: string) => void; close: () => void }
) =>
  renameDialog(
    {
      heading: target.kind === 'chat' ? m.renameChat : m.setNickname,
      label: target.kind === 'chat' ? m.chatName : m.nickname,
      hint: m.chatNameHint,
      value: currentValue,
      save: m.saveName,
      cancel: m.cancel,
    },
    on
  );

export const upgradeOffer = (m: ChatMessages, use: () => void) => html`<div
  class="notice str-message str-success"
>
  <p>${m.upgradeText}</p>
  <button type="button" class="str-button str-tonal str-small" part="button" @click=${use}>
    ${m.upgrade}
  </button>
</div>`;

/** Shown when no conversation is open yet (loading, security choice, sign-in, or error) */
export const withoutConversation = (
  opened: OpenedConversation,
  opening: boolean,
  guestNeedsSignIn: boolean,
  m: ChatMessages,
  on: { signIn: () => TemplateResult; invited: () => void; use: (transport: TransportId) => void }
) => {
  if (opened.type === 'choose') return securityChoice(opened, m, on);
  if (opening) return html`<div class="str-loading">${m.loading}</div>`;
  if (guestNeedsSignIn) return on.signIn();
  return html`<div class="str-empty">
    ${opened.type === 'error' ? m.failed(opened.error.message) : m.nothingOpen}
  </div>`;
};

/** Leaving a channel leaves its community: say so */
export const leaveQuestion = ({ closed, community }: Conversation, m: ChatMessages): string => {
  if (closed) return closed === 'deleted' ? m.deleteChannelConfirm : m.deleteHereConfirm;
  return community ? m.leaveCommunityConfirm(community.title || m.community) : m.leaveConfirm;
};
