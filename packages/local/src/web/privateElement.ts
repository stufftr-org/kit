/**
 * <str-post-private>: marks a private event (`event`) with its space's name, and lets its author
 * make it public after a confirmation. Shows nothing for public events. Fires `made-public` with
 * the public event. Parts: `badge`, `button`, `dialog`, `header`, `primary`, `error`.
 */

import { knownPublicKey, type SignedEvent } from '@stufftr/signer';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import '@stufftr/ui/web/confirm-dialog';
import { isProtected } from '../private/protected';
import { makePublic, spaceOf } from '../private/spaces';
import { DEFAULT_SPACES_MESSAGES, type SpacesMessages } from './spacesMessages';

@customElement('str-post-private')
export class NostrPostPrivate extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: inline-flex;
        align-items: center;
        gap: var(--str-space-1);
      }
    `,
  ];

  @property({ attribute: false }) event?: SignedEvent;
  /** Relays "Make public" publishes to; default: the author's */
  @property({ type: Array }) relays?: string[];
  @property({ attribute: false }) messages: Partial<SpacesMessages> = {};

  @state() _open = false;
  @state() _busy = false;
  @state() _error = '';
  @state() _done = false;

  async _makePublic(event: SignedEvent): Promise<void> {
    this._busy = true;
    this._error = '';
    const made = await makePublic(event, this.relays);
    this._busy = false;
    if (!made.success) {
      this._error = made.error.message;
      return;
    }
    this._done = true;
    this.dispatchEvent(
      new CustomEvent('made-public', { detail: made.data, bubbles: true, composed: true })
    );
  }

  _renderDialog(event: SignedEvent, m: SpacesMessages) {
    return html`<str-confirm-dialog
      exportparts="dialog, header, button, primary"
      open
      heading=${m.makePublic}
      message=${this._done ? m.madePublic : m.confirm}
      confirm-label=${m.makePublic}
      cancel-label=${m.cancel}
      busy-label=${m.publishing}
      ?busy=${this._busy}
      ?done=${this._done}
      @str-confirm=${() => void this._makePublic(event)}
      @str-cancel=${() => {
        this._open = false;
      }}
    >
      ${
        this._error
          ? html`<p class="str-message str-error" part="error" role="alert">${this._error}</p>`
          : nothing
      }
    </str-confirm-dialog>`;
  }

  override render() {
    const { event } = this;
    if (!event || !isProtected(event)) return nothing;
    const m = { ...DEFAULT_SPACES_MESSAGES, ...this.messages };
    const isOwn = knownPublicKey() === event.pubkey;
    return html`<span class="str-badge str-info" part="badge"
        >🔒 ${m.private(spaceOf(event.id)?.name)}</span
      >
      ${
        isOwn
          ? html`<button
              type="button"
              class="str-button str-text"
              part="button"
              @click=${() => {
                this._done = false;
                this._open = true;
              }}
            >
              ${m.makePublic}
            </button>`
          : nothing
      }
      ${this._open ? this._renderDialog(event, m) : nothing}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-post-private': NostrPostPrivate;
  }
}
