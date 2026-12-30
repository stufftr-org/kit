/**
 * <str-person-scan>: "Scan a QR code" of a person (#502): with the camera, from an image, or
 * pasted; then their card (<str-person>) with Follow and, with `chat-link`, Start chat. A code
 * that names nobody is shown as text and never opened. Parts: `button`, `text`.
 */

import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/dialog-button';
import '@stufftr/plugin-qr/web/scan';
import { css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { personInText } from '../profileQr';
import './person';
import { DEFAULT_PERSON_MESSAGES, type PersonMessages } from './personMessages';

@customElement('str-person-scan')
export class StrPersonScan extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: inline-block;
      }
      .scanned {
        overflow-wrap: anywhere;
      }
      .again {
        margin-top: var(--str-space-3);
      }
    `,
  ];

  @property({ attribute: 'chat-link' }) chatLink = '';
  @property({ attribute: false }) messages: Partial<PersonMessages> = {};

  /** The camera runs only while the dialog is open */
  @state() _isOpen = false;
  @state() _text = '';

  _show(isOpen: boolean): void {
    this._isOpen = isOpen;
    this._text = '';
  }

  _scanned(m: PersonMessages) {
    const person = personInText(this._text);
    return html`${
      person
        ? html`<str-person
            person=${this._personText(this._text, person.pubkey)}
            chat-link=${this.chatLink}
            .messages=${this.messages}
          ></str-person>`
        : html`<p>${m.noPerson}</p>
            <p class="scanned" part="text">${this._text}</p>`
    }
      <button
        type="button"
        class="str-button str-text again"
        part="button"
        @click=${() => this._show(true)}
      >
        ${m.scanAgain}
      </button>`;
  }

  /** With the relays the code names, if it is an `nprofile` */
  _personText(text: string, pubkey: string): string {
    return /nprofile1[02-9ac-hj-np-z]+/i.exec(text)?.[0] ?? pubkey;
  }

  override render() {
    const m = { ...DEFAULT_PERSON_MESSAGES, ...this.messages };
    return html`<str-dialog-button
      label=${m.scan}
      exportparts="button"
      @str-open=${() => this._show(true)}
      @close=${() => this._show(false)}
    >
      ${
        this._text
          ? this._scanned(m)
          : this._isOpen
            ? html`<str-qr-scan
                @str-qr-scan=${(e: CustomEvent<string>) => {
                  this._text = e.detail;
                }}
              ></str-qr-scan>`
            : nothing
      }
    </str-dialog-button>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-person-scan': StrPersonScan;
  }
}
