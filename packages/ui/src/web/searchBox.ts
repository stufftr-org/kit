/**
 * <str-search-box>: a field that finds things as you type, with the searches it is given
 * (`searches`): people, manifests, an app's own. Each says what it finds (`label`) and gives plain
 * results; the box asks them all, lists what they find in their order and says which one was picked.
 *
 * A search may also have `near` (what the reader has already, listed on focus and while typing) and
 * `exact` (what was typed or pasted names one thing, which is picked at once).
 *
 * ↑/↓ choose, Enter picks, Esc closes (`<str-search-list>`). Fires `str-search-pick`
 * (`{ search, result }`, the search's id), then clears itself. Parts: `input`, `menu`, `avatar`.
 */

import { html, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import {
  type BoxSearch,
  exactPick,
  isSearched,
  NOTHING_SEARCHED,
  type SearchPick,
  type SearchState,
  searchLookup,
  searchRows,
} from '../searchLookup';
import { avatar } from './avatar';
import { DEFAULT_SEARCH_BOX_MESSAGES, type SearchBoxMessages } from './searchBoxMessages';
import { searchBoxStyles } from './searchBoxStyles';
import './searchList';
import type { SearchListPick } from './searchList';
import { StrElement } from './strElement';
import { strStyles } from './styles';

export type { BoxSearch, SearchPick, SearchResult } from '../searchLookup';
export { DEFAULT_SEARCH_BOX_MESSAGES, type SearchBoxMessages } from './searchBoxMessages';

@customElement('str-search-box')
export class StrSearchBox extends StrElement {
  static override styles = [...strStyles, searchBoxStyles];

  /** What it searches, in the order its results are listed */
  @property({ attribute: false }) searches: readonly BoxSearch[] = [];
  /** Default: what the searches find */
  @property() placeholder?: string;
  @property({ attribute: false }) messages: Partial<SearchBoxMessages> = {};

  @state() _query = '';
  @state() _open = false;
  @state() _results: SearchState = NOTHING_SEARCHED;

  readonly _lookup = searchLookup((results) => {
    this._results = results;
  });

  get _m(): SearchBoxMessages {
    return { ...DEFAULT_SEARCH_BOX_MESSAGES, ...this.messages };
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._lookup.stop();
  }

  /** A search that came later (e.g. people, once signed in) is asked for what is typed already */
  override updated(changed: PropertyValues): void {
    const before = changed.get('searches') as readonly BoxSearch[] | undefined;
    const ids = (searches: readonly BoxSearch[]) => searches.map(({ id }) => id).join(' ');
    if (before && this._open && ids(before) !== ids(this.searches)) this._lookUp();
  }

  _pick(detail: SearchPick): void {
    this.dispatchEvent(
      new CustomEvent<SearchPick>('str-search-pick', { detail, bubbles: true, composed: true })
    );
    this._query = '';
    this._lookUp();
  }

  _lookUp(): void {
    this._lookup.lookUp(this.searches, this._query);
  }

  _onInput(text: string): void {
    this._query = text;
    this._open = true;
    const named = exactPick(this.searches, text);
    if (named) this._pick(named);
    else this._lookUp();
  }

  _onFocus(): void {
    this._open = true;
    this._lookUp();
  }

  /** ↑/↓ open the list again after Esc; the open list handles its keys itself */
  _onKey(e: KeyboardEvent): void {
    if (e.defaultPrevented || this._open) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      this._open = true;
    }
  }

  _rows() {
    return searchRows(this.searches, this._results).map(({ search, result, mark }) => {
      const content = html`${avatar(result.label, result.picture)}
        <span class="found">
          <span class="label">${result.label}</span>
          ${result.note ? html`<span class="detail">${result.note}</span>` : nothing}
        </span>
        ${mark ? html`<span class="mark">${mark}</span>` : nothing}`;
      const item = { id: `${search} ${result.id}`, label: result.label, content };
      return { search, result, item };
    });
  }

  /** Searching, a failed search, or nothing found, under what was found so far */
  _status(count: number) {
    const m = this._m;
    const { waiting, error } = this._results;
    const isEmpty = count === 0 && isSearched(this._query);
    const said = error ? m.searchFailed(error) : isEmpty ? m.nothingFound : '';
    const text = waiting > 0 ? m.searching : said;
    return text ? html`<div class="note">${text}</div>` : nothing;
  }

  override render() {
    const label = this.placeholder ?? this._m.placeholder(this.searches.map((s) => s.label));
    const rows = this._rows();
    return html`<input
        class="str-input"
        part="input"
        id="search"
        type="search"
        autocomplete="off"
        placeholder=${label}
        aria-label=${label}
        .value=${live(this._query)}
        @input=${(e: Event) => this._onInput((e.target as HTMLInputElement).value)}
        @focus=${() => this._onFocus()}
        @blur=${() => {
          this._open = false;
        }}
        @keydown=${(e: KeyboardEvent) => this._onKey(e)}
      />
      <str-search-list
        class="results str-menu"
        part="menu"
        for="search"
        option-class="result str-menu-item"
        ?open=${this._open}
        .items=${rows.map(({ item }) => item)}
        .below=${this._status(rows.length)}
        @str-search-list-pick=${(e: CustomEvent<SearchListPick>) => {
          const row = rows.find(({ item }) => item.id === e.detail.item.id);
          if (row) this._pick({ search: row.search, result: row.result });
        }}
        @str-search-list-close=${() => {
          this._open = false;
        }}
      ></str-search-list>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-search-box': StrSearchBox;
  }
}
