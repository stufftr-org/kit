/**
 * <str-list-filters>: the scope of a list (a feed, an agenda) as chips the reader can remove and
 * add to, to see beyond a community, and "Reset to the community" (#700). The list keeps what the
 * reader changed as its own override (`ScopeOverride`), not in the page's state; this element
 * shows it and fires `str-scope-change` (detail `{ override, spamOff }`) for each change.
 * `scope` is the list's own (its props), `filters` the scope filters the list has, `locked` those
 * the reader can't change. While the list is widened, the spam filter (#571's, `filterSpam`) is
 * on: a chip the reader can turn off. Parts: `container`, `button`, `input`.
 */

import { parseAddress } from '@stufftr/core/nostr/address';
import {
  activeFilters,
  addFilter,
  isChanged,
  type ListScope,
  removeFilter,
  SCOPE_FILTERS,
  type ScopeFilter,
  type ScopeOverride,
  withOverride,
} from '@stufftr/manifest/listScope';
import { knownPublicKey } from '@stufftr/signer';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/removable-chip';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { DEFAULT_LIST_FILTERS_MESSAGES, type ListFiltersMessages } from './listFiltersMessages';
import { listFiltersStyles } from './listFiltersStyles';

export interface ScopeChangeDetail {
  override?: ScopeOverride;
  spamOff: boolean;
}

/** A filter value in short: a list's or a calendar's name (its `d` tag), a key's start, a topic */
export function filterText(name: ScopeFilter, value: string, m: ListFiltersMessages): string {
  if (name === 'topic') return `#${value}`;
  const { kind, pubkey, d } = parseAddress(value) ?? {};
  if (kind === 3 && pubkey === knownPublicKey()) return m.youFollow;
  if (d) return d;
  return value.length > 16 ? `${value.slice(0, 12)}…` : value;
}

@customElement('str-list-filters')
export class StrListFilters extends StrElement {
  static override styles = [...strStyles, listFiltersStyles];

  /** The list's scope as its props give it */
  @property({ attribute: false }) scope: ListScope = {};
  @property({ attribute: false }) override?: ScopeOverride;
  /** The scope filters this list has (an agenda has `calendar`) */
  @property({ attribute: false }) filters: readonly ScopeFilter[] = SCOPE_FILTERS;
  @property({ attribute: false }) locked: ReadonlySet<ScopeFilter> = new Set();
  @property({ type: Boolean, attribute: 'spam-off' }) spamOff = false;
  @property({ attribute: false }) messages: Partial<ListFiltersMessages> = {};

  @state() _adding?: ScopeFilter;
  @state() _value = '';

  get _m(): ListFiltersMessages {
    return { ...DEFAULT_LIST_FILTERS_MESSAGES, ...this.messages };
  }

  get _open(): ScopeFilter[] {
    return this.filters.filter((name) => !this.locked.has(name));
  }

  _change(override: ScopeOverride | undefined, spamOff = this.spamOff): void {
    this.dispatchEvent(
      new CustomEvent<ScopeChangeDetail>('str-scope-change', {
        detail: { ...(override && isChanged(override) ? { override } : {}), spamOff },
      })
    );
  }

  _remove(name: ScopeFilter, value: string): void {
    this._change(removeFilter(this.scope, this.override, name, value));
  }

  _add(e: Event): void {
    e.preventDefault();
    const value = this._value.trim();
    if (!this._adding || !value) return;
    this._change(addFilter(this.scope, this.override, this._adding, value));
    this._adding = undefined;
    this._value = '';
  }

  _chips() {
    const m = this._m;
    const shown = activeFilters(withOverride(this.scope, this.override)).filter((f) =>
      this.filters.includes(f.name)
    );
    return shown.flatMap(({ name, values }) =>
      values.map(
        (value) => html`<str-removable-chip
          label=${m.names[name]}
          value=${filterText(name, value, m)}
          title=${value}
          ?locked=${this.locked.has(name)}
          .messages=${{ remove: m.remove }}
          exportparts="button"
          @str-remove=${() => this._remove(name, value)}
        ></str-removable-chip>`
      )
    );
  }

  _form() {
    const m = this._m;
    const adding = this._adding;
    if (!adding) {
      return html`<button type="button" class="str-button str-text" part="button" @click=${() => {
        this._adding = this._open[0];
      }}>${m.addFilter}</button>`;
    }
    return html`<form @submit=${this._add}>
      <select
        class="str-input"
        part="input"
        aria-label=${m.addFilter}
        .value=${adding}
        @change=${(e: Event) => {
          this._adding = (e.target as HTMLSelectElement).value as ScopeFilter;
        }}
      >
        ${this._open.map((name) => html`<option value=${name} ?selected=${name === adding}>${m.names[name]}</option>`)}
      </select>
      <input
        class="str-input"
        part="input"
        aria-label=${m.names[adding]}
        placeholder=${m.placeholders[adding]}
        .value=${this._value}
        @input=${(e: Event) => {
          this._value = (e.target as HTMLInputElement).value;
        }}
      />
      <button type="submit" class="str-button str-filled" part="button primary">${m.add}</button>
      <button type="button" class="str-button str-text" part="button" @click=${() => {
        this._adding = undefined;
      }}>${m.cancel}</button>
    </form>`;
  }

  override render() {
    const m = this._m;
    const changed = isChanged(this.override);
    const chips = this._chips();
    if (chips.length === 0 && !changed && this._open.length === 0) return nothing;
    return html`<div class="bar" part="container" role="group" aria-label=${m.label}>
      ${chips}
      ${
        changed
          ? html`<span class="str-chip ${this.spamOff ? '' : 'str-selected'}">
              ${this.spamOff ? m.spamOff : m.spam}
              <button
                type="button"
                class="str-icon-button"
                part="button"
                aria-pressed=${String(!this.spamOff)}
                aria-label=${this.spamOff ? m.spam : m.spamOff}
                @click=${() => this._change(this.override, !this.spamOff)}
              >${this.spamOff ? '+' : '×'}</button>
            </span>`
          : nothing
      }
      ${this._open.length > 0 ? this._form() : nothing}
      ${
        changed
          ? html`<button type="button" class="str-button str-outlined" part="button" @click=${() => this._change(undefined, false)}>
              ${m.reset}
            </button>`
          : nothing
      }
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-list-filters': StrListFilters;
  }
}
