/**
 * <str-search-list>: the results of a search as you type, under the caller's text field, picked
 * with the keyboard or the mouse. The caller searches; the list shows `items` and handles the
 * keys, the same in every place:
 *
 * - ↑/↓ move the active option (wrapping); Enter picks it; Escape asks to close
 *   (`str-search-list-close`: the caller sets `open` to false). Focus stays in the field.
 * - The field (`for`: its id in the same document or shadow root) gets `aria-controls`,
 *   `aria-expanded`, `aria-activedescendant` and `aria-autocomplete="list"` (an `<input>` also
 *   `role="combobox"`); the element is the `listbox`, each item an `option`.
 * - The first option is active until ↑/↓ choose another; with `no-preselect`, none is, so Enter
 *   stays the field's (e.g. to search) until the user chooses one.
 *
 * Plain data: `items` (`{ id, label, detail?, content? }`, `content` drawn instead of label and
 * detail), `above` and `below` (shown above and below the options, e.g. "Searching…" or a
 * Create button), `open`. It shows while open and there's something to show. Fires
 * `str-search-list-pick` (`{ item, index }`) on Enter or a click. `pickActive()` picks the active
 * option (e.g. on Tab), returning whether there was one.
 *
 * It draws into the light DOM, so its options are in the same tree as the field (as
 * `aria-activedescendant` needs) and the caller's styles reach them: the caller's classes and
 * `part` on the element stay its own, `option-class` is added to each option.
 */

import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { addLightStyles } from './lightStyles';
import { searchListStyles } from './searchListStyles';
import { StrElement } from './strElement';

export interface SearchListItem {
  /** Unique in the list; the active option stays active while its id is listed */
  id: string;
  label: string;
  /** Secondary text, under the label */
  detail?: string;
  /** Drawn instead of label and detail (e.g. an avatar and two lines) */
  content?: unknown;
}

/** What `str-search-list-pick` carries */
export interface SearchListPick {
  item: SearchListItem;
  index: number;
}

let lists = 0;

/** The option ↑/↓ move to from `from` (-1: none), wrapping */
const stepIndex = (from: number, count: number, down: boolean): number => {
  if (from < 0) return down ? 0 : count - 1;
  return (from + (down ? 1 : count - 1)) % count;
};

const shows = (content: unknown): boolean =>
  content !== undefined && content !== null && content !== nothing && content !== '';

@customElement('str-search-list')
export class StrSearchList extends StrElement {
  /** The id of the text field the list belongs to */
  @property({ attribute: 'for' }) htmlFor = '';
  @property({ attribute: false }) items: readonly SearchListItem[] = [];
  @property({ type: Boolean }) open = false;
  /** No option is active until ↑/↓ choose one */
  @property({ type: Boolean, attribute: 'no-preselect' }) noPreselect = false;
  /** Classes added to each option (the caller's styles) */
  @property({ attribute: 'option-class' }) optionClass = '';
  /** Shown above the options */
  @property({ attribute: false }) above?: unknown;
  /** Shown below the options */
  @property({ attribute: false }) below?: unknown;

  /** The option chosen with ↑/↓ */
  @state() _chosen?: string;

  _field?: HTMLElement;

  protected override createRenderRoot(): HTMLElement {
    return this;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    addLightStyles(this, searchListStyles);
    if (!this.id) this.id = `str-search-list-${++lists}`;
    this.setAttribute('role', 'listbox');
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._attach(undefined);
  }

  get _visible(): boolean {
    return this.open && (this.items.length > 0 || shows(this.above) || shows(this.below));
  }

  /** The active option's index, -1 for none */
  get _active(): number {
    const chosen = this.items.findIndex((item) => item.id === this._chosen);
    if (chosen >= 0) return chosen;
    return this.noPreselect || this.items.length === 0 ? -1 : 0;
  }

  _optionId(index: number): string {
    return `${this.id}-${index}`;
  }

  override willUpdate(): void {
    this.hidden = !this._visible;
  }

  override updated(changed: Map<string, unknown>): void {
    const root = this.getRootNode() as Document | ShadowRoot;
    const field =
      this.htmlFor && 'getElementById' in root ? root.getElementById(this.htmlFor) : null;
    this._attach(field ?? undefined);
    this._describeField();
    if (changed.has('_chosen') && this._active >= 0) {
      this.querySelector(`[id="${this._optionId(this._active)}"]`)?.scrollIntoView?.({
        block: 'nearest',
      });
    }
  }

  /** Listens to the field's keys (before the caller's own handler, which sees them handled) */
  _attach(field: HTMLElement | undefined): void {
    if (field === this._field) return;
    this._field?.removeEventListener('keydown', this._onKey, true);
    this._field = field;
    field?.addEventListener('keydown', this._onKey, true);
  }

  _describeField(): void {
    const field = this._field;
    // Another list of the same field (shown at other times) may describe it now
    if (!field || (!this._visible && field.getAttribute('aria-controls') !== this.id)) return;
    const expanded = this._visible && this.items.length > 0;
    if (field instanceof HTMLInputElement && !field.hasAttribute('role')) {
      field.setAttribute('role', 'combobox');
    }
    if (!field.hasAttribute('aria-autocomplete')) field.setAttribute('aria-autocomplete', 'list');
    field.setAttribute('aria-controls', this.id);
    field.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    const active = this._active;
    if (expanded && active >= 0)
      field.setAttribute('aria-activedescendant', this._optionId(active));
    else field.removeAttribute('aria-activedescendant');
  }

  _onKey = (e: KeyboardEvent): void => {
    if (e.isComposing || e.altKey || e.ctrlKey || e.metaKey || !this._visible) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this.dispatchEvent(
        new CustomEvent('str-search-list-close', { bubbles: true, composed: true })
      );
      return;
    }
    const count = this.items.length;
    if (count === 0) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      this._chosen = this.items[stepIndex(this._active, count, e.key === 'ArrowDown')]?.id;
    } else if (e.key === 'Enter' && this.pickActive()) {
      e.preventDefault();
    }
  };

  /** Picks the active option, if there is one */
  pickActive(): boolean {
    const index = this._active;
    const item = this.items[index];
    if (!this._visible || !item) return false;
    this._pick(item, index);
    return true;
  }

  _pick(item: SearchListItem, index: number): void {
    this._chosen = undefined;
    this.dispatchEvent(
      new CustomEvent<SearchListPick>('str-search-list-pick', {
        detail: { item, index },
        bubbles: true,
        composed: true,
      })
    );
  }

  _renderItem(item: SearchListItem, index: number, active: number) {
    const body = shows(item.content)
      ? item.content
      : html`<span class="str-search-text"
          ><span class="str-search-label">${item.label}</span>${
            item.detail ? html`<span class="str-search-detail">${item.detail}</span>` : nothing
          }</span
        >`;
    return html`<div
      role="option"
      id=${this._optionId(index)}
      class="str-search-option ${this.optionClass} ${index === active ? 'str-active' : ''}"
      aria-selected=${index === active ? 'true' : 'false'}
      @mousedown=${(e: Event) => e.preventDefault()}
      @click=${() => this._pick(item, index)}
    >${body}</div>`;
  }

  override render() {
    if (!this._visible) return nothing;
    const active = this._active;
    return html`${this.above ?? nothing}${this.items.map((item, i) =>
      this._renderItem(item, i, active)
    )}${this.below ?? nothing}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-search-list': StrSearchList;
  }
}
