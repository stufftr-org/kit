/**
 * <str-tab>: one tab of `<str-tabs>`, with its content inside it. `tabId` names it in its tabs'
 * `selected` (default its place, `tab-<n>`); `label`, `icon` (an icon's name or an emoji) and
 * `disabled` show in the tab row. Only the selected tab's content shows (`active`, set by its
 * tabs). Fires `str-tab-change` (bubbling) when its label, icon or id changed.
 */

import { css, html, type PropertyValues } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { StrElement } from './strElement';

@customElement('str-tab')
export class StrTab extends StrElement {
  static override styles = css`
    :host {
      display: block;
      min-width: 0;
    }
    :host(:not([active])) {
      display: none;
    }
  `;

  @property({ attribute: 'tab-id' }) tabId = '';
  @property() label = '';
  @property() icon = '';
  @property({ type: Boolean }) disabled = false;
  /** Shown: set by its `<str-tabs>` */
  @property({ type: Boolean, reflect: true }) active = false;

  override updated(changed: PropertyValues): void {
    if (['tabId', 'label', 'icon', 'disabled'].some((name) => changed.has(name))) {
      this.dispatchEvent(new CustomEvent('str-tab-change', { bubbles: true }));
    }
  }

  override render() {
    return html`<slot></slot>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-tab': StrTab;
  }
}
