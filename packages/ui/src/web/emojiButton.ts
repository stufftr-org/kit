/**
 * <str-emoji-button>: a button that opens an emoji picker beside it, e.g. in a text field or
 * after a post's reactions. Fires `str-emoji` (`{ emoji }`) and closes. `label` names it, its
 * children are what it shows (default 🙂). `custom`: emoji with pictures of their own, offered too. Parts: `button`, `menu`.
 */

import { css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { PictureEmoji } from '../emoji';
import { DEFAULT_EMOJI_MESSAGES, type EmojiMessages } from './emojiMessages';
import type { EmojiPick } from './emojiPicker';
import './popoverPanel';
import { StrElement } from './strElement';
import { strStyles } from './styles';

export { DEFAULT_EMOJI_MESSAGES, type EmojiMessages } from './emojiMessages';

@customElement('str-emoji-button')
export class StrEmojiButton extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: inline-block;
      }
      str-popover-panel {
        width: min(22rem, 100vw - 1rem);
        border: 0;
      }
    `,
  ];

  /** The button's accessible name instead of "Emoji" */
  @property() label?: string;
  @property({ attribute: false }) custom: readonly PictureEmoji[] = [];
  @property({ attribute: false }) messages?: Partial<EmojiMessages>;

  @state() _open = false;

  _toggle(): void {
    this._open = !this._open;
    // The picker loads with the first opening
    if (this._open) void import('./emojiPicker');
  }

  _picked(e: CustomEvent<EmojiPick>): void {
    this._open = false;
    this.dispatchEvent(new CustomEvent<EmojiPick>('str-emoji', { detail: e.detail }));
  }

  override render() {
    const label = this.label ?? { ...DEFAULT_EMOJI_MESSAGES, ...this.messages }.emoji;
    return html`<button
        id="button"
        type="button"
        class="str-icon-button"
        part="button"
        aria-label=${label}
        title=${label}
        aria-haspopup="dialog"
        aria-expanded=${this._open ? 'true' : 'false'}
        @click=${() => this._toggle()}
      >
        <slot>🙂</slot>
      </button>
      <str-popover-panel
        class="str-menu"
        part="menu"
        role="dialog"
        aria-label=${label}
        anchor="button"
        align="auto"
        light-dismiss
        ?open=${this._open}
        @str-popover-panel-close=${() => {
          this._open = false;
        }}
      >
        ${this._open ? html`<str-emoji-picker .custom=${this.custom} @str-emoji=${this._picked}></str-emoji-picker>` : nothing}
      </str-popover-panel>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-emoji-button': StrEmojiButton;
  }
}
