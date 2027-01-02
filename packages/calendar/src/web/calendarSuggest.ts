/**
 * @stufftr/calendar - <str-calendar-suggest>
 *
 * Suggests a calendar event for somebody's calendar (ADR-0035): the reader picks one of the calendars
 * of people they follow, or pastes an address, and may say why. It is a public comment on the
 * calendar; its owner sees it in `<str-calendar-suggestions>`. The "⋯" menu of an event opens it.
 */

import { asError } from '@stufftr/core/helpers/result';
import { linkAddressOf } from '@stufftr/core/nostr/address';
import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import { type BookmarkList, hasItem, itemFor, itemFromText } from '@stufftr/list';
import { type MenuActionContext, registerAction } from '@stufftr/plugins/actions';
import '@stufftr/plugin-profile/web';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { isCalendarAddress } from '../importKept';
import { isCalendarEventAddress } from '../rsvp';
import { fetchCalendar, fetchFollowedCalendars, suggestEvent } from '../suggestionRelays';
import { DEFAULT_SUGGESTION_MESSAGES, type SuggestionMessages } from './suggestionMessages';

/** How many calendars show at once; typing finds the others */
const SHOWN = 20;

@customElement('str-calendar-suggest')
export class StrCalendarSuggest extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: flex;
        flex-direction: column;
        gap: var(--str-space-2);
      }
      .calendars {
        display: flex;
        flex-direction: column;
        max-height: 16rem;
        overflow: auto;
      }
      .calendars label {
        display: flex;
        align-items: center;
        gap: var(--str-space-2);
        padding: var(--str-space-1);
        cursor: pointer;
      }
      .calendars str-profile-view {
        margin-left: auto;
      }
      textarea {
        resize: vertical;
      }
    `,
  ];

  /** The event to suggest */
  @property({ attribute: false }) event?: DisplayableEvent;
  /** Relays besides the user's own */
  @property({ type: Array }) relays?: string[];
  @property({ attribute: false }) messages?: Partial<SuggestionMessages>;

  @state() _calendars?: BookmarkList[];
  @state() _query = '';
  @state() _chosen?: BookmarkList;
  @state() _note = '';
  @state() _busy = false;
  @state() _error = '';
  @state() _done = '';
  _loads = 0;

  get _m(): SuggestionMessages {
    return { ...DEFAULT_SUGGESTION_MESSAGES, ...this.messages };
  }

  get _target(): string {
    return (this.event && linkAddressOf(this.event)) ?? '';
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('event') || changed.has('relays')) void this._load();
  }

  async _load(): Promise<void> {
    const load = ++this._loads;
    this._calendars = undefined;
    this._chosen = undefined;
    this._done = '';
    const found = await fetchFollowedCalendars(this._target, { relays: this.relays }).catch(
      () => []
    );
    if (load === this._loads) this._calendars = found;
  }

  /** A pasted address is looked up; anything else finds by name */
  async _find(text: string): Promise<void> {
    this._query = text;
    this._error = '';
    this._chosen = undefined;
    const address = itemFromText(text, 'calendars')?.value ?? '';
    if (!isCalendarAddress(address)) return;
    const load = ++this._loads;
    this._busy = true;
    const found = await fetchCalendar(address, { relays: this.relays }).catch(() => undefined);
    if (load !== this._loads) return;
    this._busy = false;
    if (!found) this._error = this._m.notFound;
    else if (hasItem(found, itemFor(this._target))) this._error = this._m.inCalendar;
    else {
      this._calendars = [found, ...(this._calendars ?? []).filter((c) => c.address !== address)];
      this._chosen = found;
      this._query = '';
    }
  }

  async _suggest(calendar: BookmarkList): Promise<void> {
    this._busy = true;
    this._error = '';
    const options = { relays: this.relays, note: this._note };
    const result = await suggestEvent(calendar, this._target, options);
    this._busy = false;
    if (result.success) this._done = this._m.suggested(this._titleOf(calendar));
    else this._error = this._m.failed(asError(result.error).message);
  }

  _titleOf(calendar: BookmarkList): string {
    return calendar.title || this._m.untitled;
  }

  _renderCalendars() {
    const m = this._m;
    if (!this._calendars) return html`<div class="str-hint">${m.loading}</div>`;
    const query = this._query.trim().toLowerCase();
    const found = this._calendars.filter((c) => this._titleOf(c).toLowerCase().includes(query));
    if (found.length === 0) return html`<div class="str-hint">${m.noCalendars}</div>`;
    return html`<div class="calendars" role="radiogroup" aria-label=${m.whichCalendar}>
      ${found.slice(0, SHOWN).map(
        (calendar) => html`<label>
          <input
            type="radio"
            name="calendar"
            .checked=${calendar.address === this._chosen?.address}
            @change=${() => {
              this._chosen = calendar;
            }}
          />
          <span>${this._titleOf(calendar)}</span>
          <str-profile-view .value=${[{ pubkey: calendar.pubkey }]}></str-profile-view>
        </label>`
      )}
    </div>`;
  }

  override render() {
    const m = this._m;
    if (this._done) return html`<div class="str-message" role="status">${this._done}</div>`;
    const chosen = this._chosen;
    return html`
      <div class="str-label">${m.whichCalendar}</div>
      <input
        class="str-input"
        part="input"
        type="search"
        placeholder=${m.find}
        aria-label=${m.find}
        .value=${this._query}
        @input=${(e: Event) => void this._find((e.target as HTMLInputElement).value)}
      />
      ${this._renderCalendars()}
      <textarea
        class="str-input"
        part="input"
        rows="2"
        placeholder=${m.note}
        aria-label=${m.note}
        .value=${this._note}
        @input=${(e: Event) => {
          this._note = (e.target as HTMLTextAreaElement).value;
        }}
      ></textarea>
      <div class="str-hint">${m.hint}</div>
      ${this._error ? html`<div class="str-message str-error" part="error" role="alert">${this._error}</div>` : nothing}
      <div class="str-toolbar">
        <button
          type="button"
          class="str-button str-primary"
          part="button primary"
          ?disabled=${!chosen || this._busy}
          @click=${() => chosen && void this._suggest(chosen)}
        >
          ${m.suggest}
        </button>
      </div>
    `;
  }
}

registerAction({
  id: 'event-suggest',
  place: 'event-menu',
  label: DEFAULT_SUGGESTION_MESSAGES.menuItem,
  tagName: 'str-calendar-suggest',
  publicOnly: true,
  offered: ({ event }: MenuActionContext) => isCalendarEventAddress(linkAddressOf(event) ?? ''),
});

declare global {
  interface HTMLElementTagNameMap {
    'str-calendar-suggest': StrCalendarSuggest;
  }
}
