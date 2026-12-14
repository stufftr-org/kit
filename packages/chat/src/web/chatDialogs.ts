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
