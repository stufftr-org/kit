/** Dialogs inside the conversation (an action's view, adding people), and the offer to upgrade */

import '@stufftr/ui/web/dialog';
import { html, type TemplateResult } from 'lit';
import type { OpenedConversation } from '../openConversation';
import type { TransportId } from '../types';
import { securityChoice } from './chatHeader';
import type { ChatMessages } from './chatMessages';

export const actionDialog = (panel: { label: string; view: HTMLElement }, close: () => void) =>
  html`<str-dialog open heading=${panel.label} @close=${close}>${panel.view}</str-dialog>`;

export const inviteDialog = (
  m: ChatMessages,
  on: { add: (people: string) => void; close: () => void }
) => html`<str-dialog open heading=${m.addPerson} @close=${on.close}>
  <form
    class="choice"
    @submit=${(e: SubmitEvent) => {
      e.preventDefault();
      on.add(String(new FormData(e.target as HTMLFormElement).get('people') ?? ''));
    }}
  >
    <label class="str-field">
      <span class="str-label">${m.people}</span>
      <input class="str-input" name="people" required />
      <span class="str-hint">${m.peopleHint}</span>
    </label>
    <button type="submit" class="str-button str-filled">${m.add}</button>
  </form>
</str-dialog>`;

export const renameDialog = (
  options: { heading: string; label: string; hint: string; value: string; save: string },
  on: { save: (value: string) => void; close: () => void }
) => html`<str-dialog open heading=${options.heading} @close=${on.close}>
  <form
    class="choice"
    @submit=${(e: SubmitEvent) => {
      e.preventDefault();
      on.save(String(new FormData(e.target as HTMLFormElement).get('name') ?? ''));
    }}
  >
    <label class="str-field">
      <span class="str-label">${options.label}</span>
      <input class="str-input" name="name" .value=${options.value} />
      <span class="str-hint">${options.hint}</span>
    </label>
    <button type="submit" class="str-button str-filled">${options.save}</button>
  </form>
</str-dialog>`;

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
  on: { signIn: () => TemplateResult; invite: () => void; use: (transport: TransportId) => void }
) => {
  if (opened.type === 'choose') return securityChoice(opened, m, on);
  if (opening) return html`<div class="str-loading">${m.loading}</div>`;
  if (guestNeedsSignIn) return on.signIn();
  return html`<div class="str-empty">
    ${opened.type === 'error' ? m.failed(opened.error.message) : m.nothingOpen}
  </div>`;
};
