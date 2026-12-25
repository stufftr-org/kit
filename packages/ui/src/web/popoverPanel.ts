/**
 * <str-popover-panel>: a panel beside its button, in the page's top layer (a popover), so a card
 * or a scrolling column around the button doesn't cut it off. The element is the panel: its
 * children are the content, and the caller's classes, `part` and `role` on it stay the caller's.
 *
 * `open` shows it; `anchor` is the id of its button (in the same document or shadow root). It
 * opens below the button, or above it when it doesn't fit below and there's more room there, as
 * tall as that room allows (`placePanel` of the main entry), with its right edge at the
 * button's (`align="end"`, default), its left edge (`start`) or towards the larger part of the
 * window (`auto`); it follows the button when the page scrolls or the window is resized.
 *
 * `light-dismiss`: Escape (focus then goes back to the button) and a click outside the panel and
 * its button close it, firing `str-popover-panel-close`: the caller sets `open` to false. Browsers
 * without popovers show it where the caller's styles put it.
 */

import { html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { type PanelAlign, placePanel } from '../panelPlace';
import { popoverPanelStyles } from './popoverPanelStyles';
import { StrElement } from './strElement';
import { strStyles } from './styles';

@customElement('str-popover-panel')
export class StrPopoverPanel extends StrElement {
  static override styles = [...strStyles, popoverPanelStyles];

  @property({ type: Boolean, reflect: true }) open = false;
  /** The id of the panel's button */
  @property() anchor = '';
  @property() align: PanelAlign = 'end';
  /** Escape and a click outside close it (`str-popover-panel-close`) */
  @property({ type: Boolean, attribute: 'light-dismiss' }) lightDismiss = false;

  _resizes?: ResizeObserver;

  get _anchorElement(): HTMLElement | null {
    const root = this.getRootNode() as Document | ShadowRoot;
    return this.anchor && 'getElementById' in root ? root.getElementById(this.anchor) : null;
  }

  get _canPop(): boolean {
    return typeof this.showPopover === 'function';
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (this._canPop && !this.hasAttribute('popover')) this.setAttribute('popover', 'manual');
    if (this.open) this._show();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._listen(false);
  }

  override updated(changed: Map<string, unknown>): void {
    if (!this.isConnected) return;
    if (changed.has('open')) {
      if (this.open) this._show();
      else this._hide();
      return;
    }
    if (!this.open) return;
    // Open, and given another button, side or dismissing (review 6471350205)
    if (changed.has('lightDismiss')) this._listen(true);
    if (changed.has('anchor') || changed.has('align')) this.place();
  }

  _show(): void {
    if (this._canPop && !this.matches(':popover-open')) this.showPopover();
    this._listen(true);
    this.place();
  }

  _hide(): void {
    this._listen(false);
    if (this._canPop && this.matches(':popover-open')) this.hidePopover();
  }

  _listen(on: boolean): void {
    const method = on ? 'addEventListener' : 'removeEventListener';
    window[method]('scroll', this.place, true);
    window[method]('resize', this.place);
    if (on && this.lightDismiss) {
      document.addEventListener('click', this._onOutside, true);
      document.addEventListener('keydown', this._onKey);
    } else {
      document.removeEventListener('click', this._onOutside, true);
      document.removeEventListener('keydown', this._onKey);
    }
    this._resizes?.disconnect();
    this._resizes = undefined;
    if (on && typeof ResizeObserver === 'function') {
      // Its content changed size (e.g. loaded): placed again
      this._resizes = new ResizeObserver(() => this.place());
      this._resizes.observe(this);
    }
  }

  /** Puts the panel beside its button (it does so itself when opened, scrolled and resized) */
  place = (): void => {
    const button = this._anchorElement;
    if (!this.open || !button || !this._canPop) return;
    this.style.maxHeight = '';
    const { width, height } = this.getBoundingClientRect();
    const place = placePanel(
      button.getBoundingClientRect(),
      { width: window.innerWidth, height: window.innerHeight },
      { align: this.align, panel: { width, height } }
    );
    for (const edge of ['top', 'bottom', 'left', 'right'] as const) {
      const offset = place[edge];
      this.style[edge] = offset === undefined ? 'auto' : `${offset}px`;
    }
    this.style.maxHeight = `${place.maxHeight}px`;
  };

  _close(): void {
    this.dispatchEvent(
      new CustomEvent('str-popover-panel-close', { bubbles: true, composed: true })
    );
  }

  _onOutside = (e: Event): void => {
    const path = e.composedPath();
    const button = this._anchorElement;
    if (path.includes(this) || (button && path.includes(button))) return;
    this._close();
  };

  _onKey = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    e.preventDefault();
    const focused = (this.getRootNode() as Document | ShadowRoot).activeElement;
    if (focused && this.contains(focused)) this._anchorElement?.focus();
    this._close();
  };

  override render() {
    return html`<slot></slot>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-popover-panel': StrPopoverPanel;
  }
}
