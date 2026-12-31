/**
 * @stufftr/calendar - <str-calendar-suggestions> (`StrCalendarSuggestions`)
 *
 * "Suggested, not checked" (ADR-0035): the events others suggest for the calendar at `address`, and
 * those whose authors ask for it (NIP-52), without what is in it. By people its owner follows first,
 * the others folded. The owner adds one, or declines it: without telling anybody, with an answer or
 * with a 👎, which everybody sees here.
 *
 * Dispatches 'str-list-change' with { detail: { list } } after an event was added.
 */

import '@stufftr/plugin-profile/web';
import { asError, type Result } from '@stufftr/core/helpers/result';
import { addToList, type BookmarkList, itemFor } from '@stufftr/list';
import { knownPublicKey, onKnownPublicKeyChange } from '@stufftr/signer';
import { strExportParts } from '@stufftr/ui';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import {
  type CalendarSuggestions,
  declineSuggestion,
  fetchSuggestions,
  hideSuggestion,
} from '../suggestionRelays';
import type { Suggestion } from '../suggestions';
import './calendarEvent';
import { DEFAULT_SUGGESTION_MESSAGES, type SuggestionMessages } from './suggestionMessages';

@customElement('str-calendar-suggestions')
export class StrCalendarSuggestions extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host,
      ul {
        display: flex;
        flex-direction: column;
        gap: var(--str-space-3);
      }
      ul {
        margin: 0;
        padding: 0;
        list-style: none;
      }
      li {
        display: flex;
        flex-direction: column;
        gap: var(--str-space-2);
      }
      h3 {
        margin: 0;
      }
      .by {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--str-space-2);
      }
      .note {
        white-space: pre-line;
        overflow-wrap: anywhere;
      }
      summary {
        cursor: pointer;
        padding: var(--str-space-2) 0;
      }
    `,
  ];

  /** The calendar's address (`31924:<pubkey>:<d-tag>`) */
  @property() address = '';
  /** Relays besides the owner's own */
  @property({ type: Array }) relays?: string[];
  @property({ attribute: false }) messages?: Partial<SuggestionMessages>;

  /** null: there is no such calendar */
  @state() _found?: CalendarSuggestions | null;
  @state() _error = '';
  @state() _status = '';
  @state() _busy = false;
  /** The event the owner writes an answer about */
  @state() _answering?: string;
  _loads = 0;
  _stopKnown?: () => void;

  get _m(): SuggestionMessages {
    return { ...DEFAULT_SUGGESTION_MESSAGES, ...this.messages };
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // What the owner declined, and their buttons, show once it is known who reads
    this._stopKnown = onKnownPublicKeyChange(() => {
      if (this._found) void this._load();
    });
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._stopKnown?.();
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('address') || changed.has('relays')) {
      this._found = undefined;
      void this._load();
    }
  }

  async _load(): Promise<void> {
    const load = ++this._loads;
    this._error = '';
    try {
      const found = await fetchSuggestions(this.address, { relays: this.relays });
      if (load === this._loads) this._found = found ?? null;
    } catch (error) {
      if (load === this._loads) this._error = this._m.failed(asError(error).message);
    }
  }

  /** Waits for what the owner did with a suggestion; `change` says what becomes of it here */
  async _act<T>(
    suggestion: Suggestion,
    done: Promise<Result<T>>,
    change: (data: T) => Suggestion | undefined
  ): Promise<void> {
    this._busy = true;
    this._error = '';
    this._status = '';
    const result = await done;
    this._busy = false;
    if (!result.success) {
      this._error = this._m.failed(result.error.message);
      return;
    }
    this._answering = undefined;
    const next = change(result.data);
    if (!this._found) return;
    const suggestions = this._found.suggestions.flatMap((s) =>
      s.address === suggestion.address ? (next ?? []) : [s]
    );
    this._found = { ...this._found, suggestions };
  }

  _add(calendar: BookmarkList, suggestion: Suggestion): void {
    const item = itemFor(suggestion.address);
    void this._act(suggestion, addToList(calendar, item, { relays: this.relays }), (list) => {
      this._status = this._m.added;
      const init = { detail: { list }, bubbles: true, composed: true };
      this.dispatchEvent(new CustomEvent('str-list-change', init));
      return undefined;
    });
  }

  _hide(calendar: BookmarkList, suggestion: Suggestion): void {
    void this._act(
      suggestion,
      hideSuggestion(calendar, suggestion, this._m.keptAs),
      () => undefined
    );
  }

  _decline(calendar: BookmarkList, suggestion: Suggestion, text?: string): void {
    const declined = text ? { text } : {};
    const options = { relays: this.relays, text };
    void this._act(suggestion, declineSuggestion(calendar, suggestion, options), () => ({
      ...suggestion,
      declined,
    }));
  }

  _renderAnswer(calendar: BookmarkList, suggestion: Suggestion) {
    const m = this._m;
    return html`<form
      class="str-toolbar"
      @submit=${(e: Event) => {
        e.preventDefault();
        const text = (e.target as HTMLFormElement).querySelector('input')?.value.trim();
        if (text) this._decline(calendar, suggestion, text);
      }}
    >
      <input class="str-input" part="input" aria-label=${m.answerLabel} placeholder=${m.answerLabel} />
      <button class="str-button str-small" part="button" ?disabled=${this._busy}>${m.sendAnswer}</button>
      <button
        type="button"
        class="str-button str-text str-small"
        part="button"
        @click=${() => {
          this._answering = undefined;
        }}
      >
        ${m.cancel}
      </button>
    </form>`;
  }

  _renderActions(calendar: BookmarkList, suggestion: Suggestion) {
    if (knownPublicKey() !== calendar.pubkey || suggestion.declined) return nothing;
    if (this._answering === suggestion.address) return this._renderAnswer(calendar, suggestion);
    const m = this._m;
    // An event's author who asks gets no comment to answer to: a 👎 on the event says it
    const isAnswerable = suggestion.from.some(({ event }) => !this._isRequest(suggestion, event));
    const button = (label: string, run: () => void, look = 'str-text') =>
      html`<button type="button" class="str-button str-small ${look}" part="button" ?disabled=${this._busy} @click=${run}>${label}</button>`;
    return html`<div class="str-toolbar">
      ${button(m.add, () => this._add(calendar, suggestion), 'str-primary')}
      ${button(m.decline, () => this._hide(calendar, suggestion), '')}
      ${
        isAnswerable
          ? button(m.answer, () => {
              this._answering = suggestion.address;
            })
          : nothing
      }
      <button
        type="button"
        class="str-button str-text str-small"
        part="button"
        title=${m.thumbsDown}
        aria-label=${m.thumbsDown}
        ?disabled=${this._busy}
        @click=${() => this._decline(calendar, suggestion)}
      >
        👎
      </button>
    </div>`;
  }

  _isRequest({ address }: Suggestion, event: Suggestion['from'][number]['event']): boolean {
    return address.startsWith(`${event.kind}:${event.pubkey}:`);
  }

  _renderFrom(suggestion: Suggestion) {
    const m = this._m;
    const comments = suggestion.from.filter(({ event }) => !this._isRequest(suggestion, event));
    const people = [...new Set(comments.map(({ event }) => event.pubkey))];
    const { declined } = suggestion;
    return html`
      ${comments.length < suggestion.from.length ? html`<div class="str-hint">${m.request}</div>` : nothing}
      ${
        people.length > 0
          ? html`<div class="by">
              <span class="str-hint">${m.by}</span>
              <str-profile-view .value=${people.map((pubkey) => ({ pubkey }))}></str-profile-view>
            </div>`
          : nothing
      }
      ${comments.map(({ note }) => (note ? html`<div class="note">${note}</div>` : nothing))}
      ${declined?.text ? html`<div class="note str-hint">${m.ownerSaid(declined.text)}</div>` : nothing}
    `;
  }

  _renderList(calendar: BookmarkList, suggestions: Suggestion[]) {
    return html`<ul>
      ${suggestions.map(
        (suggestion) => html`<li>
          <str-calendar-event
            exportparts=${strExportParts}
            .address=${suggestion.address}
            .relays=${this.relays}
          ></str-calendar-event>
          ${this._renderFrom(suggestion)} ${this._renderActions(calendar, suggestion)}
        </li>`
      )}
    </ul>`;
  }

  _renderFolded(label: string, calendar: BookmarkList, suggestions: Suggestion[]) {
    if (suggestions.length === 0) return nothing;
    return html`<details>
      <summary>${label}</summary>
      ${this._renderList(calendar, suggestions)}
    </details>`;
  }

  _renderFound({ calendar, suggestions, followed }: CalendarSuggestions) {
    const m = this._m;
    if (suggestions.length === 0) return html`<div class="str-hint">${m.none}</div>`;
    const open = suggestions.filter(({ declined }) => !declined);
    const isFollowed = ({ from }: Suggestion) =>
      from.some(({ event }) => followed.has(event.pubkey));
    const others = open.filter((s) => !isFollowed(s));
    const declined = suggestions.filter((s) => s.declined);
    return html`
      ${this._renderList(calendar, open.filter(isFollowed))}
      ${this._renderFolded(m.others(others.length), calendar, others)}
      ${this._renderFolded(m.declined(declined.length), calendar, declined)}
    `;
  }

  override render() {
    const m = this._m;
    const found = this._found;
    return html`
      <h3 part="header">${m.heading}</h3>
      ${this._error ? html`<div class="str-message str-error" part="error" role="alert">${this._error}</div>` : nothing}
      ${this._status ? html`<div class="str-hint" role="status">${this._status}</div>` : nothing}
      ${found === null ? html`<div class="str-hint">${m.noCalendar}</div>` : nothing}
      ${found ? this._renderFound(found) : nothing}
      ${found === undefined && !this._error ? html`<div class="str-hint">${m.loading}</div>` : nothing}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-calendar-suggestions': StrCalendarSuggestions;
  }
}
