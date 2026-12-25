/**
 * <str-tree>: items in a tree, one of them picked, e.g. the elements of a page in an editor, or
 * channels under their community. Plain data: `items` (`TreeItem`), `selected` (the picked item's
 * id) and `label` (the tree's name for screen readers). Fires `str-select` (detail `{ selected }`)
 * when the user picks another item, and with `selected: ''` when they deselect (Esc, or a second
 * click on the picked item; not with `required`), and `str-fold` (detail `{ id, folded }`) when
 * they fold an item or open it: the page sets the item's `folded`. An item with `addable` has a "+" that fires `str-tree-add` (detail
 * `{ id }`; UI finding 7 on #691), one with `actions` a "⋯" menu that fires `str-tree-action`
 * (detail `{ id, action }`). Drawn by Ignite UI's tree (ADR-0021), with its keyboard
 * navigation; until that has loaded, as a list of buttons. Parts: `container`, `item`, `button`.
 */

import { html, nothing, type TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import './menuButton';
import { icon, iconOrText } from './icon';
import { igniteScope } from './ignite/scope';
import type { MenuItem } from './menuButton';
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
  /** Before the label: an icon's name (`strIcons`) or an emoji */
  icon?: string;
  /** A picture before the label; with `''` the label's first letter stands for it */
  picture?: string;
  /** Something to count, e.g. unread messages: a folded item adds those of the items in it */
  count?: number;
  /** Its children are hidden */
  folded?: boolean;
  /** Only holds others: it can't be picked, a click folds or opens it */
  group?: boolean;
  /** Holds other items: a "+" beside it adds one */
  addable?: boolean;
  /** What its "⋯" menu offers */
  actions?: readonly MenuItem[];
  children?: readonly TreeItem[];
}

const badge = ({ text, tone, title }: TreeBadge): TemplateResult =>
  html`<span class="str-badge ${tone ? `str-${tone}` : ''}" title=${title ?? nothing}
    >${text}${title ? html`<span class="hidden-text">: ${title}</span>` : nothing}</span
  >`;

const sum = (item: TreeItem): number =>
  (item.children ?? []).reduce((all, child) => all + sum(child), item.count ?? 0);

/** What an item counts as shown: with the items in it only while they are hidden */
export const treeCount = (item: TreeItem): number => (item.folded ? sum(item) : (item.count ?? 0));

const picture = ({ picture: src, label }: TreeItem): TemplateResult | typeof nothing => {
  if (src === undefined) return nothing;
  return src
    ? html`<img class="str-avatar" part="avatar" src=${src} alt="" loading="lazy" referrerpolicy="no-referrer" />`
    : html`<span class="str-avatar" part="avatar" aria-hidden="true">${[...label][0]?.toUpperCase()}</span>`;
};

const count = (item: TreeItem, m: TreeMessages): TemplateResult | typeof nothing => {
  const n = treeCount(item);
  return n > 0
    ? html`<span class="str-badge str-primary" part="badge" role="img" aria-label=${m.count(n)}>${n}</span>`
    : nothing;
};

const content = (item: TreeItem, m: TreeMessages): TemplateResult =>
  html`<span class="item">
    ${picture(item)}
    ${item.icon ? html`<span class="icon" aria-hidden="true">${iconOrText(item.icon)}</span>` : nothing}
    ${item.note ? html`<span class="note">${item.note}</span>` : nothing}
    <span class="label" title=${item.label}>${item.label}</span>
    ${(item.badges ?? []).map(badge)} ${count(item, m)}
  </span>`;

@customElement('str-tree')
export class StrTree extends StrElement {
  static override styles = [...strStyles, treeStyles];

  @property({ attribute: false }) items: readonly TreeItem[] = [];
  @property() selected = '';
  /** The tree's accessible name */
  @property() label = '';
  /** Something stays picked: Esc and a second click don't deselect */
  @property({ type: Boolean }) required = false;
  @property({ attribute: false }) messages?: Partial<TreeMessages>;

  _scope = igniteScope(this, 'tree');
  /** The picked item as a press began: a click on it again deselects */
  _before = '';

  get _m(): TreeMessages {
    return { ...DEFAULT_TREE_MESSAGES, ...this.messages };
  }

  _fold(id: string, folded: boolean): void {
    this.dispatchEvent(
      new CustomEvent('str-fold', { detail: { id, folded }, bubbles: true, composed: true })
    );
  }

  /** The user folded an item with Ignite UI's arrow or its keys */
  _onFold(e: CustomEvent<{ value?: unknown }>, folded: boolean): void {
    e.stopPropagation();
    if (typeof e.detail?.value === 'string') this._fold(e.detail.value, folded);
  }

  _pick(selected: string): void {
    if (selected === this.selected || (!selected && this.required)) return;
    this.selected = selected;
    this.dispatchEvent(
      new CustomEvent('str-select', { detail: { selected }, bubbles: true, composed: true })
    );
  }

  /**
   * A click on an item: on the one already picked, deselects it; else picks it (also when Ignite
   * UI still holds it active after a deselect, and so says nothing)
   */
  _clicked(e: Event, item: TreeItem): void {
    const { id } = item;
    if (item.group) {
      e.stopPropagation();
      this._fold(id, !item.folded);
    } else this._pick(this._before === id ? '' : id);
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
    return html`<button
      type="button"
      class="add str-icon-button"
      part="button"
      title=${this._m.addTo(item.label)}
      aria-label=${this._m.addTo(item.label)}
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

  /** The "⋯" of an item with actions; its keys and clicks aren't the tree's */
  _menu(item: TreeItem): TemplateResult | typeof nothing {
    if (!item.actions?.length) return nothing;
    const stop = (e: Event) => e.stopPropagation();
    return html`<str-menu-button
      class="menu"
      exportparts="button, menu"
      label=${this._m.actionsOf(item.label)}
      .items=${item.actions}
      @pointerdown=${stop}
      @click=${stop}
      @keydown=${(e: KeyboardEvent) => {
        if (e.key !== 'Escape' && e.key !== 'Tab') e.stopPropagation();
      }}
      @str-select=${(e: CustomEvent<{ selected: string }>) =>
        this.dispatchEvent(
          new CustomEvent('str-tree-action', {
            detail: { id: item.id, action: e.detail.selected },
            bubbles: true,
            composed: true,
          })
        )}
    ></str-menu-button>`;
  }

  _isGroup(id: string, items: readonly TreeItem[] = this.items): boolean {
    return items.some((i) => (i.id === id ? !!i.group : this._isGroup(id, i.children ?? [])));
  }

  _onActive(e: CustomEvent<{ value?: unknown }>): void {
    e.stopPropagation();
    const value = e.detail?.value;
    if (typeof value === 'string' && value && !this._isGroup(value)) this._pick(value);
  }

  _item(item: TreeItem): TemplateResult {
    return html`<igc-tree-item
      part="item"
      .value=${item.id}
      ?active=${item.id === this.selected}
      ?expanded=${!item.folded}
    >
      <span
        slot="label"
        class="row"
        @pointerdown=${(e: Event) => {
          this._before = this.selected;
          // Ignite UI would mark it as the picked one
          if (item.group) e.stopPropagation();
        }}
        @click=${(e: Event) => this._clicked(e, item)}
        >${content(item, this._m)}${this._add(item)}${this._menu(item)}</span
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
            aria-expanded=${item.group ? (item.folded ? 'false' : 'true') : nothing}
            @click=${(e: Event) => {
              this._before = this.selected;
              this._clicked(e, item);
            }}
          >${content(item, this._m)}</button>
          ${this._add(item)}${this._menu(item)}
          ${item.children?.length && !item.folded ? this._fallback(item.children) : nothing}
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
      @igcItemExpanded=${(e: CustomEvent) => this._onFold(e, false)}
      @igcItemCollapsed=${(e: CustomEvent) => this._onFold(e, true)}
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
