/**
 * <str-section>: a part of a page with its own anchor (#696, Q35): `label` and `icon` (an icon's
 * name or an emoji) name it, its `id` is its anchor. Sections nest. On a long page (no navigation
 * around it) it shows its label as a heading, one level deeper per section it is in. Inside a
 * navigation (`<str-tabs>`, `<str-section-menu>`) the navigation shows the label and only its
 * chosen section (`nav`, `active`, set by it). `hidden` leaves it out, with its entry in a
 * navigation. Fires `str-section-change` (bubbling) when its label, icon, id or `hidden` changed.
 * Parts: `header`, `content`.
 */

import { html, nothing, type PropertyValues } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { iconOrText } from './icon';
import { sectionStyles } from './sectionStyles';
import { StrElement } from './strElement';
import { strStyles } from './styles';

/** The deepest heading a section shows (`h6`) */
const MAX_LEVEL = 6;

/** How many sections `element` is in */
export function sectionDepth(element: Element): number {
  let depth = 0;
  for (let at = element.parentElement; at; at = at.parentElement) {
    if (at.localName === 'str-section') depth++;
  }
  return depth;
}

@customElement('str-section')
export class StrSection extends StrElement {
  static override styles = [...strStyles, sectionStyles];

  @property() label = '';
  @property() icon = '';
  @property({ type: Boolean }) disabled = false;
  /** Left out, with its entry in a navigation */
  @property({ type: Boolean, reflect: true }) override hidden = false;
  /** Placed in a navigation, which shows its label: set by the navigation */
  @property({ type: Boolean, reflect: true }) nav = false;
  /** The navigation's chosen section: set by the navigation */
  @property({ type: Boolean, reflect: true }) active = false;

  override updated(changed: PropertyValues): void {
    if (['id', 'label', 'icon', 'disabled', 'hidden'].some((name) => changed.has(name))) {
      this.dispatchEvent(new CustomEvent('str-section-change', { bubbles: true }));
    }
  }

  override render() {
    const level = Math.min(MAX_LEVEL, sectionDepth(this) + 2);
    const heading =
      this.nav || !this.label
        ? nothing
        : html`<div class="heading level-${level}" part="header" role="heading" aria-level=${level}>
            ${this.icon ? html`<span class="icon">${iconOrText(this.icon)}</span>` : nothing}
            <span>${this.label}</span>
          </div>`;
    return html`${heading}<div part="content"><slot></slot></div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-section': StrSection;
  }
}
