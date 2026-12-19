/**
 * <str-combo>: one or more options of a list, found by typing. `options`: `{ value, label?,
 * group? }` (or just texts). `value` is the chosen options' values, with `single` the one chosen
 * (`''` for none). With `label`, `placeholder`, `hint`, `error`, `required`, `disabled`, `loading`.
 * Fires `str-change` (detail `{ value }`, the same shape). Parts: `label`, `input`, `hint`,
 * `error`, `menu`, `option`.
 */

import { html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { COMBO_TEXT_KEYS, type ComboMessages } from './comboMessages';
import { fieldStyles, renderFieldText } from './ignite/field';
import { igniteScope } from './ignite/scope';
import { libraryTexts } from './ignite/texts';
import { StrElement } from './strElement';
import { strStyles } from './styles';

export { type ComboMessages, DEFAULT_COMBO_MESSAGES } from './comboMessages';

export interface ComboOption {
  value: string;
  label?: string;
  group?: string;
}

/** The options with their labels, texts among them as options */
export const comboOptions = (
  options: readonly (ComboOption | string)[]
): (ComboOption & { label: string })[] =>
  options.map((option) =>
    typeof option === 'string'
      ? { value: option, label: option }
      : { ...option, label: option.label ?? option.value }
  );

/** The chosen values as a list, whichever shape `value` has */
export const comboValues = (value: string | readonly string[] | undefined): string[] =>
  Array.isArray(value) ? [...value] : value ? [value as string] : [];

@customElement('str-combo')
export class StrCombo extends StrElement {
  static override styles = [...strStyles, fieldStyles];

  @property({ type: Array }) options: readonly (ComboOption | string)[] = [];
  @property({ attribute: false }) value: string | readonly string[] = [];
  @property({ type: Boolean }) single = false;
  @property() label = '';
  @property() placeholder = '';
  @property() hint = '';
  /** What's wrong with the value; shown instead of the hint */
  @property() error = '';
  @property({ type: Boolean }) required = false;
  @property({ type: Boolean }) disabled = false;
  @property({ type: Boolean }) loading = false;
  @property({ attribute: false }) messages?: Partial<ComboMessages>;

  _scope = igniteScope(this, 'combo');
  /** The options as the library wants them: the same list until `options` changes */
  _data: ReturnType<typeof comboOptions> = [];

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('options')) this._data = comboOptions(this.options);
  }

  _change(values: readonly string[]): void {
    const value = this.single ? (values[0] ?? '') : [...values];
    this.value = value;
    this.dispatchEvent(new CustomEvent('str-change', { detail: { value } }));
  }

  _onChange(e: CustomEvent<{ newValue: string[] }>): void {
    e.stopPropagation();
    this._change(e.detail.newValue);
  }

  /** The browser's own list until the library has loaded */
  _renderPlain() {
    const chosen = comboValues(this.value);
    return html`<label class="str-field">
      ${this.label ? html`<span class="str-label" part="label">${this.label}</span>` : nothing}
      <select
        class="str-input"
        part="input"
        ?multiple=${!this.single}
        ?required=${this.required}
        ?disabled=${this.disabled}
        @change=${(e: Event) =>
          this._change(
            [...(e.target as HTMLSelectElement).selectedOptions].flatMap((o) => o.value || [])
          )}
      >
        ${this.single ? html`<option value="">${this.placeholder}</option>` : nothing}
        ${this._data.map(
          (o) =>
            html`<option value=${o.value} ?selected=${chosen.includes(o.value)}>${o.label}</option>`
        )}
      </select>
      ${renderFieldText(this)}
    </label>`;
  }

  override render() {
    if (!this._scope.ready) return this._renderPlain();
    return this._scope.render(html`<igc-combo
      outlined
      exportparts="label: label, input: input, list-wrapper: menu, item: option"
      value-key="value"
      display-key="label"
      group-key=${this._data.some((o) => o.group) ? 'group' : nothing}
      group-sorting="none"
      label=${this.label || nothing}
      placeholder=${this.placeholder || nothing}
      .data=${this._data}
      .value=${comboValues(this.value)}
      ?single-select=${this.single}
      ?required=${this.required}
      ?disabled=${this.disabled}
      ?loading=${this.loading}
      .invalid=${this.error !== ''}
      .resourceStrings=${libraryTexts(COMBO_TEXT_KEYS, this.messages)}
      @igcChange=${this._onChange}
    >
      ${renderFieldText(this, 'helper-text')}
    </igc-combo>`);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-combo': StrCombo;
  }
}
