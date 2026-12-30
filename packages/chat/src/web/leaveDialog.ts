/**
 * <str-chat-leave>: asks what happens to an account's chats in this browser after signing out
 * (`setLeavePrompt`): to the user's sync, kept here, or removed; first to a backup file, if
 * they want. No parts: a theme from anyone could
 * hide what a button does.
 */

import { downloadBackup } from '@stufftr/local/browser';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/dialog';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { LeaveChoice, LeaveQuestion } from '../browser/leaving';
import { profileNameOf } from '../people';
import { DEFAULT_LEAVE_MESSAGES, type LeaveMessages } from './leaveMessages';

@customElement('str-chat-leave')
export class StrChatLeave extends StrElement {
  static override styles = [...strStyles];

  @property({ attribute: false }) question?: LeaveQuestion;
  @property({ attribute: false }) messages?: Partial<LeaveMessages>;
  /** The user's answer; undefined: closed without one */
  @property({ attribute: false }) answered?: (choice?: LeaveChoice) => void;

  /** The backup file: being saved, saved, or why not */
  @state() _file: 'none' | 'saving' | 'saved' | Error = 'none';

  async _saveFile(pubkey: string): Promise<void> {
    this._file = 'saving';
    const done = await downloadBackup(pubkey);
    this._file = done.success ? 'saved' : done.error;
  }

  _fileNote(m: LeaveMessages) {
    if (this._file === 'saved')
      return html`<p class="str-message" role="status">${m.fileSaved}</p>`;
    if (!(this._file instanceof Error)) return nothing;
    return html`<p class="str-message str-error" role="alert">${this._file.message}</p>`;
  }

  _button(choice: LeaveChoice, label: string, look: string) {
    return html`<button
      type="button"
      class="str-button ${look}"
      @click=${() => this.answered?.(choice)}
    >
      ${label}
    </button>`;
  }

  override render() {
    if (!this.question) return nothing;
    const { pubkey, canSave, isFailed } = this.question;
    const m = { ...DEFAULT_LEAVE_MESSAGES, ...this.messages };
    return html`<str-dialog open heading=${m.heading} @close=${() => this.answered?.()}>
      ${isFailed ? html`<p class="str-message str-error" role="alert">${m.failed}</p>` : nothing}
      <p>${m.text(profileNameOf(pubkey))}</p>
      ${canSave ? html`<p>${m.canSave}</p>` : nothing}
      <p class="str-hint">${m.once}</p>
      ${this._fileNote(m)}
      <div class="str-dialog-actions">
        <button
          type="button"
          class="str-button"
          ?disabled=${this._file === 'saving'}
          @click=${() => void this._saveFile(pubkey)}
        >
          ${m.file}
        </button>
        ${this._button('remove', m.remove, 'str-danger')}
        ${this._button('keep', m.keep, canSave ? '' : 'str-filled')}
        ${canSave ? this._button('save', m.save, 'str-filled') : nothing}
      </div>
    </str-dialog>`;
  }
}

/** Shows it on the page until it is answered */
export async function askLeave(question: LeaveQuestion): Promise<LeaveChoice | undefined> {
  const element = document.createElement('str-chat-leave');
  const answer = new Promise<LeaveChoice | undefined>((resolve) => {
    Object.assign(element, { question, answered: resolve });
  });
  document.body.append(element);
  const choice = await answer;
  element.remove();
  return choice;
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-leave': StrChatLeave;
  }
}
