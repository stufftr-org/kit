/**
 * <str-notice>: something the reader should know, on the page where it matters: `text` (or
 * children), an optional `label` over it, and `kind`: `info` (default), `success`, `warning`,
 * `error`, or `beta`, a warning with a text of its own that every app not finished yet can use.
 *
 * `hideable` offers Hide: it sets `hidden` and fires `str-hide` (`{ hidden: true }`). A manifest
 * keeps that with `persist`; in plain HTML `remember` keeps it on this device, by `label` and
 * `text`: a new text shows again. Parts: `message`, `button`.
 */

import { css, html, nothing, type PropertyValues } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { DEFAULT_NOTICE_MESSAGES, type NoticeMessages } from './noticeMessages';
import { StrElement } from './strElement';
import { strStyles } from './styles';

export type NoticeKind = 'info' | 'success' | 'warning' | 'error' | 'beta';

/** The texts of hidden notices (`remember`), on this device */
const HIDDEN_KEY = 'stufftr-hidden-notices';

/** Storage can be missing or refused (private mode): then nothing is remembered */
const readHidden = (): string[] => {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? '[]');
    return Array.isArray(kept) ? kept.filter((text) => typeof text === 'string') : [];
  } catch {
    return [];
  }
};

const rememberHidden = (text: string): void => {
  try {
    const others = readHidden().filter((hidden) => hidden !== text);
    localStorage.setItem(HIDDEN_KEY, JSON.stringify([...others, text]));
  } catch {
    // Hidden for this visit
  }
};

@customElement('str-notice')
export class StrNotice extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: block;
      }
      :host([hidden]) {
        display: none;
      }
      .str-message {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--str-space-2) var(--str-space-3);
        margin: 0;
      }
      .content {
        flex: 1 1 12rem;
        min-width: 0;
      }
      strong {
        display: block;
      }
    `,
  ];

  @property() text = '';
  /** Its heading */
  @property() label = '';
  @property() kind: NoticeKind = 'info';
  /** Offers Hide */
  @property({ type: Boolean }) hideable = false;
  /** Hidden once, it stays hidden on this device until its text changes */
  @property({ type: Boolean }) remember = false;
  @property({ type: Boolean, reflect: true }) override hidden = false;
  @property({ attribute: false }) messages?: Partial<NoticeMessages>;

  get _m(): NoticeMessages {
    return { ...DEFAULT_NOTICE_MESSAGES, ...this.messages };
  }

  /** Its text; `beta` has one of its own */
  get _said(): string {
    return this.text || (this.kind === 'beta' ? this._m.beta : '');
  }

  /** What it is remembered by */
  get _whole(): string {
    return [this.label, this._said].filter(Boolean).join(' ');
  }

  override willUpdate(changed: PropertyValues<this>): void {
    const isNew = ['remember', 'text', 'label', 'kind', 'messages'].some((name) =>
      changed.has(name as keyof StrNotice)
    );
    if (this.remember && isNew) this.hidden = readHidden().includes(this._whole);
  }

  _hide(): void {
    if (this.remember) rememberHidden(this._whole);
    this.hidden = true;
    this.dispatchEvent(new CustomEvent('str-hide', { detail: { hidden: true } }));
  }

  override render() {
    const tone = this.kind === 'beta' ? 'warning' : this.kind;
    return html`<div
      class="str-message str-${tone}"
      part="message"
      role=${this.kind === 'error' ? 'alert' : 'note'}
    >
      <div class="content">
        ${this.label ? html`<strong>${this.label}</strong>` : nothing} ${this._said} <slot></slot>
      </div>
      ${
        this.hideable
          ? html`<button
              type="button"
              class="str-button str-text str-small"
              part="button"
              @click=${() => this._hide()}
            >
              ${this._m.hide}
            </button>`
          : nothing
      }
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-notice': StrNotice;
  }
}
