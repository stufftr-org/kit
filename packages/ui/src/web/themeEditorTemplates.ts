/**
 * Template parts of <str-theme-editor>: its controls, the colors, and the theme as JSON and CSS.
 * Plain functions of the values shown and the handlers; the element keeps the state.
 */

import { html, nothing, type TemplateResult } from 'lit';
import { live } from 'lit/directives/live.js';
import { type SeedName, seedNames } from '../palette';
import { designSystems, type StrTheme, themeSizes } from '../theme';
import type { ThemeControls, ThemeValueKey } from '../themeEdit';
import type { ThemeEditorMessages } from './themeEditorMessages';

/** A theme to start from, offered as a button */
export interface ThemePreset {
  label: string;
  theme: StrTheme;
}

export interface ThemeEditorHandlers {
  value: (key: ThemeValueKey, value: string | number | undefined) => void;
  seed: (name: SeedName, color: string) => void;
  preset: (theme: StrTheme) => void;
}

const target = (e: Event) => e.target as HTMLInputElement | HTMLSelectElement;

/** A slider of a number, its value in its label */
const slider = (
  key: ThemeValueKey,
  label: string,
  value: number,
  range: { min: number; max: number; step: number; unit?: string },
  on: ThemeEditorHandlers
): TemplateResult => html`<label class="str-field">
  <span class="str-label" part="label">${label}: ${value}${range.unit ?? ''}</span>
  <input
    type="range"
    part="input"
    name=${key}
    min=${range.min}
    max=${range.max}
    step=${range.step}
    .value=${String(value)}
    @input=${(e: Event) => on.value(key, Number(target(e).value))}
  />
</label>`;

/** The presets and Reset */
export const presetsTemplate = (
  presets: readonly ThemePreset[],
  m: ThemeEditorMessages,
  on: ThemeEditorHandlers
): TemplateResult => html`<div class="str-toolbar" part="actions">
  ${presets.map(
    (preset) => html`<button
      type="button"
      class="str-button str-tonal str-small"
      part="button"
      @click=${() => on.preset(preset.theme)}
    >
      ${preset.label}
    </button>`
  )}
  <button
    type="button"
    class="str-button str-text str-small"
    part="button"
    @click=${() => on.preset({})}
  >
    ${m.reset}
  </button>
</div>`;

/** Design, light or dark, size, font and the sliders */
export const controlsTemplate = (
  values: ThemeControls,
  fonts: readonly string[],
  listId: string,
  m: ThemeEditorMessages,
  on: ThemeEditorHandlers
): TemplateResult => html`<div class="controls">
  <label class="str-field">
    <span class="str-label" part="label">${m.design}</span>
    <select
      class="str-input"
      part="input"
      name="design"
      @change=${(e: Event) => on.value('design', target(e).value)}
    >
      ${designSystems.map(
        (design) =>
          html`<option value=${design} ?selected=${design === values.design}>
            ${m.designs[design]}
          </option>`
      )}
    </select>
  </label>
  <div class="str-field wide">
    <span class="str-label" part="label">${m.scheme}</span>
    <str-segmented
      label=${m.scheme}
      .options=${[
        { value: '', label: m.schemeUnset },
        { value: 'auto', label: m.schemeAuto },
        { value: 'light', label: m.schemeLight },
        { value: 'dark', label: m.schemeDark },
      ]}
      .value=${values.scheme}
      @str-segmented-change=${(e: CustomEvent<{ value: string }>) =>
        on.value('scheme', e.detail.value)}
    ></str-segmented>
  </div>
  <div class="str-field">
    <span class="str-label" part="label">${m.size}</span>
    <str-segmented
      label=${m.size}
      .options=${themeSizes.map((size) => ({ value: size, label: m.sizes[size] }))}
      .value=${values.size}
      @str-segmented-change=${(e: CustomEvent<{ value: string }>) =>
        on.value('size', e.detail.value)}
    ></str-segmented>
  </div>
  <label class="str-field">
    <span class="str-label" part="label">${m.font}</span>
    <input
      class="str-input"
      part="input"
      name="font"
      list=${listId}
      .value=${live(values.font)}
      @change=${(e: Event) => on.value('font', target(e).value.trim())}
    />
    <datalist id=${listId}>
      ${fonts.map((font) => html`<option value=${font}></option>`)}
    </datalist>
    <span class="str-hint" part="hint">${m.fontHint}</span>
  </label>
  ${slider('fontSize', m.fontSize, values.fontSize, { min: 10, max: 24, step: 1, unit: 'px' }, on)}
  ${slider('roundness', m.roundness, values.roundness, { min: 0, max: 1, step: 0.05 }, on)}
  ${slider('elevation', m.elevation, values.elevation, { min: 0, max: 3, step: 0.25 }, on)}
  ${slider('spacing', m.spacing, values.spacing, { min: 0.5, max: 2, step: 0.05 }, on)}
</div>`;

/** A color input for each seed */
export const colorsTemplate = (
  seeds: Record<SeedName, string>,
  m: ThemeEditorMessages,
  on: ThemeEditorHandlers
): TemplateResult => html`<fieldset class="colors">
  <legend class="str-label" part="label">${m.colors}</legend>
  ${seedNames.map(
    (name) => html`<label class="str-field color">
      <span class="str-label" part="label">${m.seeds[name]}</span>
      <input
        type="color"
        part="input"
        name=${name}
        .value=${seeds[name]}
        @input=${(e: Event) => on.seed(name, target(e).value)}
      />
    </label>`
  )}
</fieldset>`;

/** The theme as JSON (editable; `json` as typed, `copy` the theme's) and as CSS, each with a copy button */
export const codeTemplate = (
  code: { json: string; copy: string; jsonError?: 'json' | 'object'; css: string },
  m: ThemeEditorMessages,
  on: { input: (text: string) => void; done: () => void }
): TemplateResult => html`<div class="code">
  <div class="str-toolbar">
    <span class="str-label" part="label">${m.json}</span>
    <span class="str-spacer"></span>
    <str-copy part="button" .text=${code.copy} label=${m.copyJson}></str-copy>
  </div>
  <textarea
    class="str-input"
    part="input"
    name="json"
    rows="8"
    spellcheck="false"
    aria-label=${m.json}
    aria-invalid=${code.jsonError ? 'true' : 'false'}
    .value=${code.json}
    @input=${(e: Event) => on.input((e.target as HTMLTextAreaElement).value)}
    @change=${on.done}
  ></textarea>
  ${
    code.jsonError
      ? html`<p class="str-message str-error" part="error" role="alert">
          ${code.jsonError === 'json' ? m.jsonInvalid : m.jsonNotObject}
        </p>`
      : nothing
  }
  <div class="str-toolbar">
    <span class="str-label" part="label">${m.css}</span>
    <span class="str-spacer"></span>
    <str-copy part="button" .text=${code.css} label=${m.copyCss}></str-copy>
  </div>
  <pre class="str-code" part="content">${code.css || m.cssEmpty}</pre>
</div>`;

/**
 * "Use for all apps" (a target written only on request, `keep="nostr"`), and what it did: there
 * (`all`), or on this device (`here`, the user's choice)
 */
export function shareTemplate(
  shared: 'busy' | 'all' | 'here' | undefined,
  m: ThemeEditorMessages,
  share: () => void
): TemplateResult {
  const done = shared === 'all' ? m.sharedAll : shared === 'here' ? m.sharedHere : '';
  return html`<div class="share" part="actions">
    <button
      type="button"
      class="str-button str-tonal"
      part="button"
      ?disabled=${shared === 'busy'}
      @click=${share}
    >
      ${m.shareAll}
    </button>
    ${done ? html`<span class="str-message" part="hint" role="status">${done}</span>` : ''}
  </div>`;
}
