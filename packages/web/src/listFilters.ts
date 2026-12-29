/**
 * <str-list-filters>: the scope of a list (a feed, an agenda) as the reader sees and changes it, to
 * see beyond a community, and "Reset to the community" (#700). It says which posts are shown: a line
 * per filter ("or" between them), each with its conditions ("and"), and the place all are at. × takes
 * one value away; "+ Filter" adds one: also what somebody is going to, and a post type. What few need
 * (kinds, times, what the page sets for all, `within`) is behind "Details". The list keeps what the reader changed as its own override
 * (`ScopeOverride`), not in the page's state; this element shows it and fires `str-scope-change`
 * (detail `{ override, spamOff }`) for each change.
 *
 * `scope` is the list's own (its props), `filters` what can be added to it, `locked` what the reader
 * can't change. A town is found by name with the venue field's search where its stub is registered
 * (`@stufftr/plugin-venue/stub`). While the list is widened, the spam filter (#571's, `filterSpam`)
 * is on: a chip the reader can turn off. Parts: `container`, `button`, `input`.
 */

import { encodeGeohash } from '@stufftr/core/helpers/geohash';
import {
  type ListPlace,
  listRefsOf,
  type PostFilter,
  strings,
} from '@stufftr/manifest/listFilters';
import {
  ADDED_FILTERS,
  type AddedFilter,
  type AddedValue,
  addCondition,
  canNarrow,
  isChanged,
  type ListScope,
  placeOf,
  removeCondition,
  removePlace,
  replaceCondition,
  type ScopeCondition,
  type ScopeFilter,
  type ScopeOverride,
  scopeDetails,
  scopeLines,
  withOverride,
} from '@stufftr/manifest/listScope';
import { getField, loadField } from '@stufftr/plugins/fields';
import type { PostField } from '@stufftr/plugins/types';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/removable-chip';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { html as staticHtml, unsafeStatic } from 'lit/static-html.js';
import {
  answerSelect,
  peopleOf,
  postTypeSuggestions,
  type Who,
  whoSelect,
} from './listFilterInputs';
import { DEFAULT_LIST_FILTERS_MESSAGES, type ListFiltersMessages } from './listFiltersMessages';
import { listFiltersStyles } from './listFiltersStyles';
import { answersOf, filterText, GOING } from './listFilterText';

export interface ScopeChangeDetail {
  override?: ScopeOverride;
  spamOff: boolean;
}

/** The venue field's search, for towns only */
const TOWN_FIELD: PostField = {
  id: 'town',
  type: 'geo',
  uiPlugin: 'venue',
  mapTo: [],
  input: { levels: ['city'] },
};

/** A town the venue field found, as a list's place */
const placeOfTown = (value: unknown): ListPlace | undefined => {
  const { lat, lon, name, names } = (value ?? {}) as Record<string, unknown>;
  if (typeof lat !== 'number' || typeof lon !== 'number') return undefined;
  const short = typeof name === 'string' ? name.split(',')[0] : undefined;
  const called = strings(names).length > 0 ? strings(names) : strings(short);
  return { near: encodeGeohash(lat, lon, 6), names: called };
};

@customElement('str-list-filters')
export class StrListFilters extends StrElement {
  static override styles = [...strStyles, listFiltersStyles];

  /** The list's scope as its props give it */
  @property({ attribute: false }) scope: ListScope = {};
  @property({ attribute: false }) override?: ScopeOverride;
  /** What the page sets for all filters, told among the details */
  @property({ attribute: false }) within?: PostFilter;
  /** What the reader can add (an agenda has `calendar` and `rsvp`) */
  @property({ attribute: false }) filters: readonly AddedFilter[] = ADDED_FILTERS;
  @property({ attribute: false }) locked: ReadonlySet<ScopeFilter> = new Set();
  @property({ type: Boolean, attribute: 'spam-off' }) spamOff = false;
  @property({ attribute: false }) messages: Partial<ListFiltersMessages> = {};

  @state() _adding?: AddedFilter;
  @state() _value = '';
  @state() _join: 'and' | 'or' = 'or';
  @state() _who: Who = 'other';
  @state() _answers: readonly string[] = GOING;
  @state() _signedOut = false;

  get _m(): ListFiltersMessages {
    return { ...DEFAULT_LIST_FILTERS_MESSAGES, ...this.messages };
  }

  get _shown(): ListScope {
    return withOverride(this.scope, this.override);
  }

  get _open(): AddedFilter[] {
    return this.filters.filter((name) => !this.locked.has(name));
  }

  _change(override: ScopeOverride | undefined, spamOff = this.spamOff): void {
    this.dispatchEvent(
      new CustomEvent<ScopeChangeDetail>('str-scope-change', {
        detail: { ...(override && isChanged(override) ? { override } : {}), spamOff },
      })
    );
  }

  _add(value: AddedValue | undefined): void {
    if (!this._adding || !value) return;
    this._change(addCondition(this._shown, this._adding, value, this._join));
    this._adding = undefined;
    this._value = '';
    this._join = 'or';
  }

  get _needsPeople(): boolean {
    return this._adding === 'authors' || this._adding === 'rsvp';
  }

  /** Adds what is filled in; people once the reader is known, if it is about them */
  async _submit(): Promise<void> {
    const typed = this._value.trim();
    if (!this._needsPeople) return this._add(typed);
    const authors = await peopleOf(this._who, typed);
    this._signedOut = !authors && this._who !== 'other';
    if (authors) this._add(this._adding === 'rsvp' ? { authors, status: this._answers } : authors);
  }

  _chip(condition: ScopeCondition, value: unknown, remove?: () => void) {
    const m = this._m;
    return html`<str-removable-chip
      label=${m.names[condition.name]}
      value=${filterText(condition, value, m)}
      title=${typeof value === 'string' ? value : listRefsOf(value).join(' ')}
      ?locked=${!remove || this.locked.has(condition.name)}
      .messages=${{ remove: m.remove }}
      exportparts="button"
      @str-remove=${remove}
    ></str-removable-chip>`;
  }

  /** Beside whose answers count: which, to change at once */
  _answersOf(index: number, { name, key }: ScopeCondition, value: unknown) {
    if (name !== 'rsvp' || this.locked.has(name)) return nothing;
    return answerSelect(answersOf(value), this._m, (status) => {
      const next = { ...(value as object), status };
      this._change(replaceCondition(this._shown, index, key, value, next));
    });
  }

  _word(word: string) {
    return html`<span class="str-hint">${word}</span>`;
  }

  /** The filters, one under another, and the place */
  _lines() {
    const m = this._m;
    const scope = this._shown;
    const lines = scopeLines(scope);
    const place = placeOf(scope);
    return html`${lines.map(
      ({ index, conditions }, line) => html`<div class=${lines.length > 1 ? 'line' : 'only'}>
        ${line > 0 ? this._word(m.or) : nothing}
        ${conditions.map(
          (condition, nth) =>
            html`${nth > 0 ? this._word(m.and) : nothing}${condition.values.map(
              (value) =>
                html`${this._chip(condition, value, () =>
                  this._change(removeCondition(scope, index, condition.key, value))
                )}${this._answersOf(index, condition, value)}`
            )}`
        )}
      </div>`
    )}${
      place
        ? html`<div class=${lines.length > 1 ? 'line' : 'only'}>
            ${lines.length > 0 ? this._word(lines.length > 1 ? m.andAll : m.and) : nothing}
            ${this._chip({ name: 'area', key: 'place', values: [place] }, place, () =>
              this._change(removePlace(scope))
            )}
          </div>`
        : nothing
    }`;
  }

  /** What the lines don't tell, folded away */
  _details() {
    const m = this._m;
    const details = scopeDetails(this._shown, this.within);
    if (details.length === 0) return nothing;
    return html`<details>
      <summary>${m.details}</summary>
      <div class="add">
        ${details.map((detail) => detail.values.map((value) => this._chip(detail, value)))}
      </div>
    </details>`;
  }

  _choose(name: AddedFilter | undefined): void {
    this._adding = name;
    this._join = 'or';
    this._value = '';
    this._signedOut = false;
    this._who = name === 'rsvp' ? 'me' : 'other';
    if (name === 'area') void loadField('venue').then(() => this.requestUpdate());
  }

  /** The search for a town by name, once the venue field's input is there */
  _townSearch() {
    const tag = this._adding === 'area' ? getField('venue')?.inputTagName : undefined;
    if (!tag || !customElements.get(tag)) return undefined;
    const element = unsafeStatic(tag);
    return staticHtml`<${element}
      .field=${TOWN_FIELD}
      .searchOnly=${true}
      @str-value-changed=${(e: CustomEvent<{ value?: unknown }>) => {
        e.stopPropagation();
        this._add(placeOfTown(e.detail.value));
      }}
    ></${element}>`;
  }

  _joinSelect(adding: AddedFilter) {
    const m = this._m;
    if (!canNarrow(this._shown, adding)) return nothing;
    return html`<select
      class="str-input"
      part="input"
      aria-label=${m.join}
      @change=${(e: Event) => {
        this._join = (e.target as HTMLSelectElement).value as 'and' | 'or';
      }}
    >
      ${(['or', 'and'] as const).map((join) => html`<option value=${join} ?selected=${join === this._join}>${m[join]}</option>`)}
    </select>`;
  }

  _form() {
    const m = this._m;
    const adding = this._adding;
    if (!adding) {
      return html`<button type="button" class="str-button str-text" part="button" @click=${() => this._choose(this._open[0])}>${m.addFilter}</button>`;
    }
    const cancel = html`<button type="button" class="str-button str-text" part="button" @click=${() => this._choose(undefined)}>${m.cancel}</button>`;
    const what = html`${this._joinSelect(adding)}<select
        class="str-input"
        part="input"
        aria-label=${m.addFilter}
        .value=${adding}
        @change=${(e: Event) => this._choose((e.target as HTMLSelectElement).value as AddedFilter)}
      >
        ${this._open.map((name) => html`<option value=${name} ?selected=${name === adding}>${m.names[name]}</option>`)}
      </select>`;
    const town = this._townSearch();
    if (town) return html`<div class="add">${what}${town}${cancel}</div>`;
    return html`<form class="add" @submit=${(e: Event) => {
      e.preventDefault();
      void this._submit();
    }}>
      ${what}${this._needsPeople ? this._peopleInputs(adding) : nothing}
      ${adding === 'postType' ? postTypeSuggestions('post-types') : nothing}
      ${this._needsPeople && this._who !== 'other' ? nothing : this._textInput(adding)}
      <button type="submit" class="str-button str-filled" part="button primary">${m.add}</button>
      ${cancel}
      ${this._signedOut ? html`<span class="str-hint" role="status">${m.signIn}</span>` : nothing}
    </form>`;
  }

  _peopleInputs(adding: AddedFilter) {
    const m = this._m;
    return html`${whoSelect(this._who, m, (who) => {
      this._who = who;
    })}${
      adding === 'rsvp'
        ? answerSelect(this._answers, m, (answers) => {
            this._answers = answers;
          })
        : nothing
    }`;
  }

  _textInput(adding: AddedFilter) {
    const m = this._m;
    return html`<input
        class="str-input"
        part="input"
        list=${adding === 'postType' ? 'post-types' : nothing}
        aria-label=${m.names[adding]}
        placeholder=${m.placeholders[adding]}
        .value=${this._value}
        @input=${(e: Event) => {
          this._value = (e.target as HTMLInputElement).value;
        }}
      />`;
  }

  override render() {
    const m = this._m;
    const changed = isChanged(this.override);
    const shown = scopeLines(this._shown).length > 0 || placeOf(this._shown);
    if (!shown && !changed && this._open.length === 0) return nothing;
    return html`<div class="bar" part="container" role="group" aria-label=${m.label}>
      ${this._lines()}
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
      ${this._details()}
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-list-filters': StrListFilters;
  }
}
