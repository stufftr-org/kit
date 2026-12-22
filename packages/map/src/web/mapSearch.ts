/**
 * <str-map-search>: the search field of a map (`.store`, a `MapStore`) and its results:
 * the map's own places while typing, OpenStreetMap (and Google, when on) on Enter. On <str-map>
 * already; use it alone to put the search elsewhere. Parts: `input`, `button`, `menu`.
 */

import { icon, StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/search-list';
import type { SearchListPick } from '@stufftr/ui/web/search-list';
import { html, nothing, unsafeCSS } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { mapCss } from '../browser/mapCss';
import { DEFAULT_MAP_MESSAGES, type MapMessages } from '../mapMessages';
import type { MapStore, SearchGroup } from '../mapStore';
import type { SearchHit } from '../placeSearch';
import { searchResults, searchStatus } from '../searchResults';

@customElement('str-map-search')
export class StrMapSearch extends StrElement {
  static override styles = [...strStyles, unsafeCSS(mapCss)];

  @property({ attribute: false }) store?: MapStore;
  @property({ attribute: false }) messages?: Partial<MapMessages>;
  @state() _open = false;
  _stop?: () => void;

  get _m(): MapMessages {
    return { ...DEFAULT_MAP_MESSAGES, ...this.messages };
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this._follow();
  }

  override disconnectedCallback(): void {
    this._stop?.();
    super.disconnectedCallback();
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('store')) this._follow();
  }

  _follow(): void {
    this._stop?.();
    this._stop = this.store?.subscribe(() => this.requestUpdate());
  }

  _type(event: Event): void {
    this._open = true;
    this.store?.setQuery((event.target as HTMLInputElement).value);
  }

  _submit(event: Event): void {
    event.preventDefault();
    this._open = true;
    this.store?.submitSearch();
  }

  _pick(hit: SearchHit): void {
    this._open = false;
    void this.store?.pick(hit);
  }

  /** What the groups say while they have nothing to list, and what Enter would do */
  _renderStatus(groups: readonly SearchGroup[], canSubmit: boolean) {
    const lines = searchStatus(groups, canSubmit, this._m);
    return lines.length > 0 ? lines.map((line) => html`<p role="status">${line}</p>`) : nothing;
  }

  _renderResults(groups: readonly SearchGroup[], canSubmit: boolean) {
    const found = searchResults(groups, this._m);
    const items = found.map(({ id, hit, group }) => ({
      id,
      label: hit.item.name,
      content: html`<span class="str-map-result"
        ><span>${hit.item.name}<small>${hit.item.address ?? hit.item.category}</small></span
        ><span class="str-badge">${group}</span></span
      >`,
    }));
    return html`<str-search-list
      class="str-map-results"
      part="menu"
      for="q"
      no-preselect
      ?open=${this._open}
      .items=${items}
      .below=${this._renderStatus(groups, canSubmit)}
      @str-search-list-pick=${(e: CustomEvent<SearchListPick>) => {
        const picked = found[e.detail.index];
        if (picked) this._pick(picked.hit);
      }}
      @str-search-list-close=${() => {
        this._open = false;
      }}
    ></str-search-list>`;
  }

  override render() {
    const state = this.store?.get();
    if (!state) return nothing;
    const m = this._m;
    return html`<search class="str-map-search">
      <form @submit=${this._submit}>
        <input
          id="q"
          class="str-input"
          part="input"
          type="text"
          enterkeyhint="search"
          autocomplete="off"
          aria-label=${m.searchLabel}
          placeholder=${m.searchPlaceholder}
          .value=${state.query}
          @input=${this._type}
          @focus=${() => {
            this._open = true;
          }}
        />
        ${
          state.query
            ? html`<button type="button" class="str-icon-button" part="button" aria-label=${m.clearSearch} title=${m.clearSearch} @click=${() => this.store?.clearSearch()}>${icon('close')}</button>`
            : nothing
        }
        <button class="str-button str-filled" part="button primary">${m.search}</button>
      </form>
      ${this._renderResults(state.groups, state.canSubmit)}
    </search>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-map-search': StrMapSearch;
  }
}
