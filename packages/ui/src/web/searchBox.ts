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

import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import { avatar } from './avatar';
import { DEFAULT_SEARCH_BOX_MESSAGES, type SearchBoxMessages } from './searchBoxMessages';
import { searchBoxStyles } from './searchBoxStyles';
import './searchList';
import type { SearchListItem, SearchListPick } from './searchList';
import { StrElement } from './strElement';
import { strStyles } from './styles';

export { DEFAULT_SEARCH_BOX_MESSAGES, type SearchBoxMessages } from './searchBoxMessages';

/** Something a search found */
export interface SearchResult {
  /** Unique in its search */
  id: string;
  label: string;
  /** Tells it apart from others of the same name */
  note?: string;
  picture?: string;
  /** Said at the row's end, instead of the search's label (e.g. "Following") */
  mark?: string;
}

export interface BoxSearch<Found extends SearchResult = SearchResult> {
  id: string;
  /** What it finds, e.g. "People" */
  label: string;
  /** Asked once typing pauses, from 2 characters on; `show`: what it found so far */
  search: (query: string, show?: (found: readonly Found[]) => void) => Promise<readonly Found[]>;
  /** What the reader has already, asked at once, also with nothing typed */
  near?: (query: string) => Promise<readonly Found[]>;
  /** The one thing `query` names (e.g. a pasted key) */
  exact?: (query: string) => Found | undefined;
}

/** What `str-search-pick` carries */
export interface SearchPick {
  /** The id of the search that found it */
  search: string;
  result: SearchResult;
}

/** Wait this long after typing before asking the searches */
const SEARCH_DELAY_MS = 350;
const SHOWN = 12;
/** Of each search, when there are several */
const SHOWN_OF_EACH = 6;

interface Row extends SearchPick {
  item: SearchListItem;
}

type Found = Readonly<Record<string, readonly SearchResult[]>>;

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
  /** By the search's id */
  @state() _near: Found = {};
  @state() _found: Found = {};
  /** How many searches haven't answered yet */
  @state() _waiting = 0;
  @state() _error = '';

  _timer?: ReturnType<typeof setTimeout>;
  /** Counts lookups, so an older, slower one doesn't replace a newer one's results */
  _lookups = 0;

  get _m(): SearchBoxMessages {
    return { ...DEFAULT_SEARCH_BOX_MESSAGES, ...this.messages };
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this._timer);
  }

  _pick({ search, result }: SearchPick): void {
    this.dispatchEvent(
      new CustomEvent<SearchPick>('str-search-pick', {
        detail: { search, result },
        bubbles: true,
        composed: true,
      })
    );
    this._query = '';
    this._lookUp();
  }

  _lookUp(): void {
    const lookup = ++this._lookups;
    const query = this._query;
    const isCurrent = () => lookup === this._lookups;
    clearTimeout(this._timer);
    this._error = '';
    this._found = {};
    // The searches don't wait for what is near
    const asks = query.trim().length >= 2;
    this._waiting = asks ? this.searches.length : 0;
    if (asks) {
      this._timer = setTimeout(() => {
        for (const search of this.searches) void this._ask(search, query, isCurrent);
      }, SEARCH_DELAY_MS);
    }
    for (const { id, near } of this.searches) {
      void near?.(query)
        .catch(() => [])
        .then((found) => {
          if (isCurrent()) this._near = { ...this._near, [id]: found };
        });
    }
  }

  /** One that fails finds nothing: what the others find still shows */
  async _ask(search: BoxSearch, query: string, isCurrent: () => boolean): Promise<void> {
    const show = (found: readonly SearchResult[]) => {
      if (isCurrent()) this._found = { ...this._found, [search.id]: found };
    };
    try {
      show(await search.search(query, show));
    } catch (error) {
      if (isCurrent())
        this._error = this._m.searchFailed(error instanceof Error ? error.message : String(error));
    }
    if (isCurrent()) this._waiting -= 1;
  }

  _onInput(text: string): void {
    this._query = text;
    this._open = true;
    for (const { id, exact } of this.searches) {
      const result = exact?.(text);
      if (result) {
        this._pick({ search: id, result });
        return;
      }
    }
    this._lookUp();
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

  get _rows(): readonly Row[] {
    const several = this.searches.length > 1;
    return this.searches.flatMap(({ id: search, label }) => {
      const seen = new Set<string>();
      return [...(this._near[search] ?? []), ...(this._found[search] ?? [])]
        .filter(({ id }) => !seen.has(id) && !!seen.add(id))
        .slice(0, several ? SHOWN_OF_EACH : SHOWN)
        .map((result) => {
          const mark = result.mark ?? (several ? label : '');
          const content = html`${avatar(result.label, result.picture)}
            <span class="found">
              <span class="label">${result.label}</span>
              ${result.note ? html`<span class="detail">${result.note}</span>` : nothing}
            </span>
            ${mark ? html`<span class="mark">${mark}</span>` : nothing}`;
          const item = { id: `${search} ${result.id}`, label: result.label, content };
          return { search, result, item };
        });
    });
  }

  /** Searching, a failed search, or nothing found, under what was found so far */
  _status(count: number) {
    const m = this._m;
    const isEmpty = count === 0 && this._query.trim().length >= 2;
    const text = this._waiting > 0 ? m.searching : this._error || (isEmpty ? m.nothingFound : '');
    return text ? html`<div class="note">${text}</div>` : nothing;
  }

  override render() {
    const label = this.placeholder ?? this._m.placeholder(this.searches.map((s) => s.label));
    const rows = this._rows;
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
          if (row) this._pick(row);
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
