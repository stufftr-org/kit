/**
 * <str-import-entry>: an entry of a calendar file opened in `<str-calendar-import>`'s list. What it
 * is, the event published already, where the file says something else (each to take over or not),
 * and what can be done with it. Draws only: `act` is called with what the user picks.
 */

import { siteOf, webUrl } from '@stufftr/core/helpers/url';
import { addressOfEvent } from '@stufftr/core/nostr/address';
import type { SignedEvent } from '@stufftr/signer';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/tick-list';
import { html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { DEFAULT_EVENT_DUPLICATE_MESSAGES } from '../duplicateMessages';
import { duplicateTitle } from '../duplicates';
import {
  chooseField,
  type ImportChoice,
  type ImportDifference,
  type ImportEntry,
  importStep,
  takenOf,
} from '../importEntries';
import { type CalendarImportMessages, DEFAULT_CALENDAR_IMPORT_MESSAGES } from './importMessages';
import { importStyles } from './importStyles';

export type EntryAct =
  | { type: 'choose'; choice: ImportChoice }
  /** Publish, update or suggest this one */
  | { type: 'run' }
  /** Calendars and an answer for this one */
  | { type: 'addTo' }
  | { type: 'form' }
  | { type: 'keep' }
  | { type: 'skip' }
  | { type: 'open'; address: string };

@customElement('str-import-entry')
export class StrImportEntry extends StrElement {
  static override styles = [...strStyles, importStyles];

  @property({ attribute: false }) entry?: ImportEntry;
  @property({ attribute: false }) choice: ImportChoice = {};
  @property({ type: Boolean }) skipped = false;
  @property({ type: Boolean }) busy = false;
  @property({ attribute: false }) act?: (act: EntryAct) => void;
  @property({ attribute: false }) messages: CalendarImportMessages =
    DEFAULT_CALENDAR_IMPORT_MESSAGES;

  _button(label: string, act: EntryAct, primary = false) {
    return html`<button
      type="button"
      class="str-button str-small ${primary ? 'str-filled' : ''}"
      part=${primary ? 'button primary' : 'button'}
      ?disabled=${this.busy}
      @click=${() => this.act?.(act)}
    >
      ${label}
    </button>`;
  }

  _event(event: SignedEvent, why = '') {
    const address = addressOfEvent(event) ?? '';
    return html`<button
        type="button"
        class="str-button str-text str-small"
        part="button"
        @click=${() => this.act?.({ type: 'open', address })}
      >
        ${duplicateTitle(event, DEFAULT_EVENT_DUPLICATE_MESSAGES)}</button
      >${why ? ` (${why})` : ''}`;
  }

  _note(difference: ImportDifference, entry: ImportEntry): string {
    const m = this.messages;
    if (difference.isFixed) return difference.id === 'when' ? m.fixedDate : m.fixedField;
    return entry.copy && !difference.isFileChange ? m.bothChanged : '';
  }

  _renderDifferences(entry: ImportEntry) {
    const m = this.messages;
    if (entry.differences.length === 0) return html`<p class="str-hint">${m.same}</p>`;
    const taken = takenOf(entry, this.choice);
    const items = entry.differences.map((difference) => ({
      id: difference.id,
      label: difference.label,
      description: [m.change(difference.theirs, difference.ours), this._note(difference, entry)]
        .filter(Boolean)
        .join(' · '),
      checked: taken.includes(difference.id),
      disabled: difference.isFixed || this.busy,
    }));
    return html`<str-tick-list
      .label=${m.differences}
      .items=${items}
      @change=${(e: CustomEvent<{ id: string; checked: boolean }>) => {
        const { id, checked } = e.detail;
        this.act?.({ type: 'choose', choice: chooseField(entry, this.choice, id, checked) });
      }}
    ></str-tick-list>`;
  }

  _renderFound(entry: ImportEntry) {
    const m = this.messages;
    const { event, status, isOwn } = entry;
    if (status === 'missing') return html`<p class="str-message str-warning">${m.missing}</p>`;
    if (!event) return nothing;
    return html`
      <div>${isOwn ? m.yours : m.theirs} ${this._event(event)}</div>
      ${this.choice.asNew ? nothing : this._renderDifferences(entry)}
    `;
  }

  /** The entry's page, e.g. the Facebook event */
  _renderPage({ draft }: ImportEntry) {
    const page = webUrl(draft.formData.source);
    return page
      ? html`<a href=${page} target="_blank" rel="noopener noreferrer">${this.messages.page(siteOf(page))}</a>`
      : nothing;
  }

  _renderOthers({ others }: ImportEntry) {
    if (others.length === 0) return nothing;
    const { why } = DEFAULT_EVENT_DUPLICATE_MESSAGES;
    return html`<div>
      ${this.messages.maybe}
      <ul>
        ${others.map(({ event, reasons }) => html`<li>${this._event(event, why(reasons))}</li>`)}
      </ul>
    </div>`;
  }

  _renderButtons(entry: ImportEntry) {
    const m = this.messages;
    const { choice } = this;
    const step = importStep(entry, choice);
    const update = entry.isOwn ? m.update : m.suggest;
    const { asNew } = choice;
    const isChanged = entry.status === 'changed';
    return html`<div class="str-toolbar" part="actions">
      ${step === 'publish' ? this._button(m.publishOne, { type: 'run' }, true) : nothing}
      ${step === 'update' ? this._button(update, { type: 'run' }, true) : nothing}
      ${step === 'add' ? this._button(m.addOne, { type: 'addTo' }, true) : nothing}
      ${
        entry.status === 'elsewhere'
          ? this._button(asNew ? m.sameEvent : m.otherEvent, {
              type: 'choose',
              choice: { ...choice, asNew: !asNew },
            })
          : nothing
      }
      ${entry.isOwn || step !== 'add' ? this._button(m.inForm, { type: 'form' }) : nothing}
      ${isChanged ? this._button(m.keepPublished, { type: 'keep' }) : nothing}
      ${this._button(this.skipped ? m.unskip : m.skip, { type: 'skip' })}
    </div>`;
  }

  override render() {
    const { entry } = this;
    if (!entry) return nothing;
    return html`<div class="entry">
      ${this._renderPage(entry)} ${this._renderFound(entry)} ${this._renderOthers(entry)} ${this._renderButtons(entry)}
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-import-entry': StrImportEntry;
  }
}
