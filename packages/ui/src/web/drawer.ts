/**
 * <str-drawer>: a navigation drawer. It slides in from an edge over the page (`start`, `end`,
 * `top`, `bottom`; focus stays in it, Escape and a click outside close it), or stands in the page
 * with `position="inline"`. Its entries are `items` (`{ id, label, icon?, disabled? }`, the chosen
 * one `selected`), or any children. Entries in the `mini` slot show while it's closed. Fires
 * `str-select` (detail `{ selected }`) and `str-toggle` (detail `{ open }`) when the user chose an
 * entry or closed it. Parts: `container`, `content`, `item`.
 */

import { css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { iconOrText } from './icon';
import { igniteScope } from './ignite/scope';
import { StrElement } from './strElement';
import { strStyles } from './styles';

export interface DrawerItem {
  id: string;
  label: string;
  /** An icon's name (`strIcons`) or an emoji */
  icon?: string;
  disabled?: boolean;
}

export type DrawerPosition = 'start' | 'end' | 'top' | 'bottom' | 'inline';

@customElement('str-drawer')
export class StrDrawer extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: block;
      }
      igc-nav-drawer {
        height: 100%;
      }
      igc-nav-drawer-item {
        cursor: pointer;
      }
      igc-nav-drawer-item[disabled] {
        cursor: default;
      }
      .entry {
        all: unset;
        display: block;
        width: 100%;
      }
      /* The ring around the whole entry: its text's box is cut off by the library */
      igc-nav-drawer-item:has(.entry:focus-visible) {
        border-radius: var(--str-radius-xs);
        box-shadow: var(--str-focus-ring);
      }
      nav .entry:focus-visible {
        box-shadow: var(--str-focus-ring);
      }
    `,
  ];

  @property({ type: Boolean, reflect: true }) open = false;
  @property({ reflect: true }) position: DrawerPosition = 'start';
  /** Its accessible name */
  @property() label = '';
  @property({ type: Array }) items: readonly DrawerItem[] = [];
  /** The chosen entry's id */
  @property() selected = '';
  /** Choosing an entry leaves the drawer open (one that slides in closes by default) */
  @property({ type: Boolean, attribute: 'keep-open' }) keepOpen = false;

  _scope = igniteScope(this, 'drawer');

  show(): void {
    this.open = true;
  }

  close(): void {
    this.open = false;
  }

  toggle(): void {
    this.open = !this.open;
  }

  _onClosed(e: Event): void {
    e.stopPropagation();
    this._setOpen(false);
  }

  _setOpen(open: boolean): void {
    if (this.open === open) return;
    this.open = open;
    this.dispatchEvent(new CustomEvent('str-toggle', { detail: { open } }));
  }

  _select(item: DrawerItem): void {
    if (item.disabled) return;
    this.selected = item.id;
    this.dispatchEvent(new CustomEvent('str-select', { detail: { selected: item.id } }));
    if (this.position !== 'inline' && !this.keepOpen) this._setOpen(false);
  }

  _renderEntry(item: DrawerItem, choose?: () => void) {
    return html`<button
      slot=${choose ? nothing : 'content'}
      type="button"
      class="entry"
      aria-current=${item.id === this.selected ? 'page' : 'false'}
      ?disabled=${item.disabled}
      @click=${choose ?? nothing}
    >
      ${item.label}
    </button>`;
  }

  _renderItem(item: DrawerItem) {
    return html`<igc-nav-drawer-item
      exportparts="base: item"
      ?active=${item.id === this.selected}
      ?disabled=${item.disabled}
      @click=${() => this._select(item)}
    >
      ${item.icon ? html`<span slot="icon">${iconOrText(item.icon)}</span>` : nothing}
      ${this._renderEntry(item)}
    </igc-nav-drawer-item>`;
  }

  override render() {
    // Without the library the open drawer is a plain list in the page
    if (!this._scope.ready) {
      return this.open
        ? html`<nav part="container" aria-label=${this.label || nothing}>
            ${this.items.map((item) => this._renderEntry(item, () => this._select(item)))}
            <slot></slot>
          </nav>`
        : nothing;
    }
    // The library takes any `mini` slot as content and shows its strip, so only a filled one goes
    // in; the empty one waits outside for its first entry
    const mini = this.querySelector(':scope > [slot="mini"]') !== null;
    const miniSlot = (slot?: string) =>
      html`<slot name="mini" slot=${slot ?? nothing} @slotchange=${() => this.requestUpdate()}></slot>`;
    return this._scope.render(html`<igc-nav-drawer
      exportparts="base: container, main: content"
      position=${this.position === 'inline' ? 'relative' : this.position}
      label=${this.label || nothing}
      .open=${this.open}
      @igcClosed=${this._onClosed}
    >
      ${this.items.map((item) => this._renderItem(item))}
      <slot></slot>
      ${mini ? miniSlot('mini') : nothing}
    </igc-nav-drawer>${mini ? nothing : miniSlot()}`);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-drawer': StrDrawer;
  }
}
