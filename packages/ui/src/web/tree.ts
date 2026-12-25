/**
 * <str-tree>: items in a tree, one of them picked, e.g. the elements of a page in an editor. Plain
 * data: `items` (`{ id, label, note?, badges?, children? }`; a note shows before the label in a
 * quieter style, a badge after it), `selected` (the picked item's id) and `label` (the tree's
 * name for screen readers). Every item is expanded. Fires `str-select` (detail `{ selected }`)
 * when the user picks another item, and with `selected: ''` when they deselect: Esc, or a second
 * click on the picked item. An item with `addable` has a "+" that fires `str-tree-add` (detail
 * `{ id }`; UI finding 7 on #691). Drawn by Ignite UI's tree (ADR-0021), with its keyboard
 * navigation; until that has loaded, as a list of buttons. Parts: `container`, `item`, `button`.
 */

import { html, nothing, type TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { icon } from './icon';
import { igniteScope } from './ignite/scope';
import { StrElement } from './strElement';
import { strStyles } from './styles';
import { DEFAULT_TREE_MESSAGES, type TreeMessages } from './treeMessages';
import { treeStyles } from './treeStyles';

export { DEFAULT_TREE_MESSAGES, type TreeMessages } from './treeMessages';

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
  /** Holds other items: a "+" beside it adds one */
  addable?: boolean;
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
  @property({ attribute: false }) messages?: Partial<TreeMessages>;

  _scope = igniteScope(this, 'tree');
  /** The picked item as a press began: a click on it again deselects */
  _before = '';

  _pick(selected: string): void {
    if (selected === this.selected) return;
    this.selected = selected;
    this.dispatchEvent(
      new CustomEvent('str-select', { detail: { selected }, bubbles: true, composed: true })
    );
  }

  /**
   * A click on an item: on the one already picked, deselects it; else picks it (also when Ignite
   * UI still holds it active after a deselect, and so says nothing)
   */
  _clicked(id: string): void {
    this._pick(this._before === id ? '' : id);
  }

  _onKey(e: KeyboardEvent): void {
    if (e.key === 'Escape' && this.selected) {
      e.stopPropagation();
      this._pick('');
    }
  }

  /** The "+" of an item that holds others */
  _add(item: TreeItem): TemplateResult | typeof nothing {
    if (!item.addable) return nothing;
    const m = { ...DEFAULT_TREE_MESSAGES, ...this.messages };
    return html`<button
      type="button"
      class="add str-icon-button"
      part="button"
      title=${m.addTo(item.label)}
      aria-label=${m.addTo(item.label)}
      @pointerdown=${(e: Event) => e.stopPropagation()}
      @click=${(e: Event) => {
        e.stopPropagation();
        this.dispatchEvent(
          new CustomEvent('str-tree-add', {
            detail: { id: item.id },
            bubbles: true,
            composed: true,
          })
        );
      }}
    >${icon('add')}</button>`;
  }

  _onActive(e: CustomEvent<{ value?: unknown }>): void {
    e.stopPropagation();
    const value = e.detail?.value;
    if (typeof value === 'string' && value) this._pick(value);
  }

  _item(item: TreeItem): TemplateResult {
    return html`<igc-tree-item
      part="item"
      .value=${item.id}
      ?active=${item.id === this.selected}
      expanded
    >
      <span
        slot="label"
        class="row"
        @pointerdown=${() => {
          this._before = this.selected;
        }}
        @click=${() => this._clicked(item.id)}
        >${content(item)}${this._add(item)}</span
      >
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
            @click=${() => this._pick(item.id === this.selected ? '' : item.id)}
          >${content(item)}</button>
          ${this._add(item)}
          ${item.children?.length ? this._fallback(item.children) : nothing}
        </li>`
      )}
    </ul>`;
  }

  override render() {
    if (!this._scope.ready) {
      return html`<nav part="container" aria-label=${this.label || nothing} @keydown=${this._onKey}>
        ${this._fallback(this.items)}
      </nav>`;
    }
    return this._scope.render(html`<igc-tree
      part="container"
      selection="none"
      aria-label=${this.label || nothing}
      @igcActiveItem=${this._onActive}
      @keydown=${this._onKey}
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
