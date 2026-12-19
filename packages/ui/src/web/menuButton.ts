/**
 * <str-menu-button>: a "⋯" button that opens a menu of its children (`str-menu-item` buttons or
 * links, styled by the page or component they belong to). The menu opens under the button
 * (above it in the lower half of the window), placed against the window (fixed), so a card or a
 * scrolling box around it doesn't cut it off;
 * it closes on a choice, a click elsewhere, Escape, scrolling and resizing. An item whose click
 * calls `preventDefault()` keeps it open (e.g. to say "Copied" in it). `label` names the button
 * (default "More"), `icon` is what it shows (or an `icon` slot, e.g. an SVG). Fires `str-open`
 * when it opens (e.g. to load what its items show). Parts: `button`, `menu`.
 */

import { css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { DEFAULT_MENU_BUTTON_MESSAGES, type MenuButtonMessages } from './menuButtonMessages';
import { StrElement } from './strElement';
import { strStyles } from './styles';

export { DEFAULT_MENU_BUTTON_MESSAGES, type MenuButtonMessages } from './menuButtonMessages';

/** The menu's place next to the button: towards the larger part of the window */
export const menuPlace = (
  button: Pick<DOMRect, 'top' | 'bottom' | 'left' | 'right'>,
  width: number,
  height: number
): string => {
  const above = button.bottom > height / 2 && button.top > height - button.bottom;
  const room = above ? button.top : height - button.bottom;
  const vertical = above ? `bottom: ${height - button.top + 4}px` : `top: ${button.bottom + 4}px`;
  const horizontal =
    button.right < width / 2
      ? `left: ${Math.max(8, button.left)}px`
      : `right: ${Math.max(8, width - button.right)}px`;
  return `${vertical}; ${horizontal}; max-height: ${room - 12}px; overflow-y: auto`;
};

@customElement('str-menu-button')
export class StrMenuButton extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        position: relative;
        display: inline-block;
      }
      .str-menu {
        position: fixed;
        z-index: 1000;
      }
    `,
  ];

  /** The button's accessible name instead of "More" */
  @property() label?: string;
  /** What the button shows */
  @property() icon = '⋯';
  @property({ attribute: false }) messages?: Partial<MenuButtonMessages>;

  @state() _open = false;
  /** Where the menu opens, as its style: at the button's edges nearest the window's */
  @state() _place = '';

  _onOutside = (e: Event) => {
    if (!e.composedPath().includes(this)) this._open = false;
  };

  _onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') this._open = false;
  };

  _close = () => {
    this._open = false;
  };

  _toggle(button: HTMLElement): void {
    const box = button.getBoundingClientRect();
    this._place = menuPlace(box, window.innerWidth, window.innerHeight);
    this._open = !this._open;
    if (this._open) this.dispatchEvent(new CustomEvent('str-open'));
  }

  override updated(changed: Map<string, unknown>): void {
    if (!changed.has('_open')) return;
    if (this._open) this._listen();
    else this._unlisten();
  }

  _listen(): void {
    document.addEventListener('click', this._onOutside, true);
    document.addEventListener('keydown', this._onKey);
    window.addEventListener('scroll', this._close, true);
    window.addEventListener('resize', this._close);
  }

  _unlisten(): void {
    document.removeEventListener('click', this._onOutside, true);
    document.removeEventListener('keydown', this._onKey);
    window.removeEventListener('scroll', this._close, true);
    window.removeEventListener('resize', this._close);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._unlisten();
  }

  override render() {
    const label = this.label ?? { ...DEFAULT_MENU_BUTTON_MESSAGES, ...this.messages }.more;
    return html`<button
        type="button"
        class="str-icon-button"
        part="button"
        aria-label=${label}
        title=${label}
        aria-haspopup="menu"
        aria-expanded=${this._open ? 'true' : 'false'}
        @click=${(e: Event) => this._toggle(e.currentTarget as HTMLElement)}
      >
        <slot name="icon">${this.icon}</slot>
      </button>
      ${
        this._open
          ? html`<div
              class="str-menu"
              part="menu"
              role="menu"
              style=${this._place}
              @click=${(e: Event) => {
                if (!e.defaultPrevented) this._open = false;
              }}
            >
              <slot></slot>
            </div>`
          : nothing
      }`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-menu-button': StrMenuButton;
  }
}
