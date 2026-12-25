/**
 * <str-menu-button>: a "⋯" button that opens a menu of its children (`str-menu-item` buttons or
 * links, styled by the page or component they belong to). The menu opens under the button
 * (above it when there's more room there; `placePanel` of the main entry), placed against the
 * window (fixed), so a card or a scrolling box around it doesn't cut it off;
 * it closes on a choice, a click elsewhere, Escape, scrolling and resizing. An item whose click
 * calls `preventDefault()` keeps it open (e.g. to say "Copied" in it). `label` names the button
 * (default "More"), `icon` is what it shows (or an `icon` slot, e.g. an SVG). Fires `str-open`
 * when it opens (e.g. to load what its items show). Parts: `button`, `menu`.
 */

import { css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { panelPlaceCss, placePanel } from '../panelPlace';
import { DEFAULT_MENU_BUTTON_MESSAGES, type MenuButtonMessages } from './menuButtonMessages';
import { StrElement } from './strElement';
import { strStyles } from './styles';

export { DEFAULT_MENU_BUTTON_MESSAGES, type MenuButtonMessages } from './menuButtonMessages';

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
        overflow-y: auto;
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
    const viewport = { width: window.innerWidth, height: window.innerHeight };
    this._place = panelPlaceCss(placePanel(box, viewport, { align: 'auto' }));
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
