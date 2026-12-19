/**
 * <str-date-picker>: a day, typed or chosen in a calendar. `value`, `min` and `max` are calendar
 * dates (`2026-12-15`, no time zone). With `label`, `hint`, `error`, `required`, `disabled`.
 * `dialog` opens the calendar in a dialog instead of a dropdown. Fires `str-change` (detail
 * `{ value }`, `''` when cleared). Parts: `label`, `input`, `hint`, `error`, `menu`.
 */

import { html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { dateToDay, dayToDate } from '../calendarDate';
import { DATE_PICKER_TEXT_KEYS, type DatePickerMessages } from './datePickerMessages';
import { fieldStyles, renderFieldText } from './ignite/field';
import { igniteScope } from './ignite/scope';
import { libraryTexts } from './ignite/texts';
import { StrElement } from './strElement';
import { strStyles } from './styles';

export { type DatePickerMessages, DEFAULT_DATE_PICKER_MESSAGES } from './datePickerMessages';

@customElement('str-date-picker')
export class StrDatePicker extends StrElement {
  static override styles = [...strStyles, fieldStyles];

  @property() value = '';
  @property() min = '';
  @property() max = '';
  @property() label = '';
  @property() placeholder = '';
  @property() hint = '';
  /** What's wrong with the value; shown instead of the hint */
  @property() error = '';
  @property({ type: Boolean }) required = false;
  @property({ type: Boolean }) disabled = false;
  @property({ type: Boolean }) dialog = false;
  @property({ attribute: false }) messages?: Partial<DatePickerMessages>;

  _scope = igniteScope(this, 'datePicker');

  _change(value: string): void {
    if (value === this.value) return;
    this.value = value;
    this.dispatchEvent(new CustomEvent('str-change', { detail: { value } }));
  }

  _onChange(e: CustomEvent<Date | null>): void {
    e.stopPropagation();
    this._change(dateToDay(e.detail));
  }

  /** The browser's own date input until the library has loaded */
  _renderPlain() {
    return html`<label class="str-field">
      ${this.label ? html`<span class="str-label" part="label">${this.label}</span>` : nothing}
      <input
        class="str-input"
        part="input"
        type="date"
        .value=${this.value}
        min=${this.min || nothing}
        max=${this.max || nothing}
        ?required=${this.required}
        ?disabled=${this.disabled}
        @change=${(e: Event) => this._change((e.target as HTMLInputElement).value)}
      />
      ${renderFieldText(this)}
    </label>`;
  }

  override render() {
    if (!this._scope.ready) return this._renderPlain();
    return this._scope.render(html`<igc-date-picker
      outlined
      exportparts="label: label, input: input, calendar-content: menu"
      label=${this.label || nothing}
      placeholder=${this.placeholder || nothing}
      mode=${this.dialog ? 'dialog' : 'dropdown'}
      .value=${dayToDate(this.value) ?? null}
      .min=${dayToDate(this.min) ?? null}
      .max=${dayToDate(this.max) ?? null}
      ?required=${this.required}
      ?disabled=${this.disabled}
      .invalid=${this.error !== ''}
      .resourceStrings=${libraryTexts(DATE_PICKER_TEXT_KEYS, this.messages)}
      @igcChange=${this._onChange}
    >
      ${renderFieldText(this, 'helper-text')}
    </igc-date-picker>`);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-date-picker': StrDatePicker;
  }
}
