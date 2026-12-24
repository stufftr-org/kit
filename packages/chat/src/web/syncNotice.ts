/**
 * <str-chat-sync>: in the chat list, says when the user's sync waits for them (e.g. after signing in
 * again), as their private chats are there. Its Unlock asks the signer (or passkey) at once, and
 * shows <str-post-sync> in place for the progress, an error, or what needs the user's choice
 * (recovery phrase, strict mode, a changed vault), until the sync is ready; `show()` does the same
 * when sync was turned on elsewhere (the list's sync offer). Parts: `button`.
 */

import { StrElement, strStyles } from '@stufftr/ui/web';
import { css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { historySync, onHistorySync, waitingSync } from '../browser/history';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from '../chatMessages';

/** Unlocks that need the user's input in <str-post-sync> first */
const NEEDS_INPUT = new Set(['recoveryPhrase', 'setupStrong']);

@customElement('str-chat-sync')
export class StrChatSync extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      .notice {
        display: flex;
        align-items: center;
        gap: var(--str-space-2);
        margin: var(--str-space-2) var(--str-space-3);
      }
      span {
        flex: 1;
      }
      str-post-sync {
        display: block;
        margin: var(--str-space-2) var(--str-space-3);
      }
    `,
  ];

  /** The account whose chats are listed */
  @property() pubkey = '';
  @property({ attribute: false }) messages: ChatMessages = DEFAULT_CHAT_MESSAGES;

  /** Shown in place, not in a dialog: that would cover the signer's questions */
  @state() _open = false;
  _stop?: () => void;

  override connectedCallback(): void {
    super.connectedCallback();
    this._stop = onHistorySync(() => {
      const state = historySync(this.pubkey)?.state().state;
      if (!state || state === 'ready' || state === 'off') this._open = false;
      this.requestUpdate();
    });
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._stop?.();
  }

  /** One press: what needs no choice (the signer, a passkey) starts here, in the user's gesture */
  async show(): Promise<void> {
    const sync = waitingSync(this.pubkey);
    const { state, action } = sync?.state() ?? {};
    if (state === 'needsUserAction' && !NEEDS_INPUT.has(action ?? '')) void sync?.unlock?.();
    await import('@stufftr/local/web/sync');
    this._open = true;
  }

  override render() {
    const m = this.messages;
    // Once opened, it stays while the unlock runs ("Connecting…"), until ready
    const sync = this._open ? historySync(this.pubkey) : waitingSync(this.pubkey);
    if (!sync) return nothing;
    if (this._open) return html`<str-post-sync .sync=${sync}></str-post-sync>`;
    return html`<div class="notice str-message str-info" role="status">
      <span>${m.syncWaits}</span>
      <button
        type="button"
        class="str-button str-tonal str-small"
        part="button"
        @click=${() => void this.show()}
      >
        ${m.syncOpen}
      </button>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-sync': StrChatSync;
  }
}
