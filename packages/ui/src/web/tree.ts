/**
 * <str-tree>: items in a tree, one of them picked, e.g. the elements of a page in an editor. Plain
 * data: `items` (`{ id, label, note?, badges?, children? }`; a note shows before the label in a
 * quieter style, a badge after it), `selected` (the picked item's id) and `label` (the tree's
 * name for screen readers). Every item is expanded. Fires `str-select` (detail `{ selected }`)
 * when the user picks another item. Drawn by Ignite UI's tree (ADR-0021), with its keyboard
 * navigation; until that has loaded, as a list of buttons. Parts: `container`, `item`.
 */

import { html, nothing, type TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { igniteScope } from './ignite/scope';
import { StrElement } from './strElement';
import { strStyles } from './styles';
import { treeStyles } from './treeStyles';

export interface TreeBadge {
  text: string;
  tone?: 'warning' | 'error' | 'tertiary';
  /** Said on hover and to screen readers */
  title?: string;
}

export interface TreeItem {
  id: string;
  label: string;
  /** Before the label, quieter (e.g. the slot an item is in) */
  note?: string;
  badges?: readonly TreeBadge[];
  children?: readonly TreeItem[];
}

const badge = ({ text, tone, title }: TreeBadge): TemplateResult =>
  html`<span class="str-badge ${tone ? `str-${tone}` : ''}" title=${title ?? nothing}
    >${text}${title ? html`<span class="hidden-text">: ${title}</span>` : nothing}</span
  >`;

const content = (item: TreeItem): TemplateResult =>
  html`<span class="item">
    ${item.note ? html`<span class="note">${item.note}</span>` : nothing}
    <span class="label" title=${item.label}>${item.label}</span>
    ${(item.badges ?? []).map(badge)}
  </span>`;

@customElement('str-tree')
export class StrTree extends StrElement {
  static override styles = [...strStyles, treeStyles];

  @property({ attribute: false }) items: readonly TreeItem[] = [];
  @property() selected = '';
  /** The tree's accessible name */
  @property() label = '';

  _scope = igniteScope(this, 'tree');

  _pick(selected: string): void {
    if (!selected || selected === this.selected) return;
    this.selected = selected;
    this.dispatchEvent(
      new CustomEvent('str-select', { detail: { selected }, bubbles: true, composed: true })
    );
  }

  _onActive(e: CustomEvent<{ value?: unknown }>): void {
    e.stopPropagation();
    const value = e.detail?.value;
    if (typeof value === 'string') this._pick(value);
  }

  _item(item: TreeItem): TemplateResult {
    return html`<igc-tree-item
      part="item"
      .value=${item.id}
      ?active=${item.id === this.selected}
      expanded
    >
      <span slot="label">${content(item)}</span>
      ${(item.children ?? []).map((child) => this._item(child))}
    </igc-tree-item>`;
  }

  /** Until the library has loaded */
  _fallback(items: readonly TreeItem[]): TemplateResult {
    return html`<ul>
      ${items.map(
        (item) => html`<li>
          <button
            type="button"
            class="str-button str-text str-small ${item.id === this.selected ? 'str-selected' : ''}"
            part="item"
            aria-current=${item.id === this.selected ? 'true' : 'false'}
            @click=${() => this._pick(item.id)}
          >${content(item)}</button>
          ${item.children?.length ? this._fallback(item.children) : nothing}
        </li>`
      )}
    </ul>`;
  }

  override render() {
    if (!this._scope.ready) {
      return html`<nav part="container" aria-label=${this.label || nothing}>
        ${this._fallback(this.items)}
      </nav>`;
    }
    return this._scope.render(html`<igc-tree
      part="container"
      selection="none"
      aria-label=${this.label || nothing}
      @igcActiveItem=${this._onActive}
    >
      ${this.items.map((item) => this._item(item))}
    </igc-tree>`);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-tree': StrTree;
  }
}
