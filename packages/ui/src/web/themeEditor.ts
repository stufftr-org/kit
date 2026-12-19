/**
 * <str-theme-editor>: edits a theme (`StrTheme`): design system, light or dark, size, font, font
 * size, roundness, shadows, spacing, the seed colors, and the whole theme as JSON (parts, dark
 * seeds); `presets` are themes to start from, Reset clears it. Copies the theme as JSON and as
 * CSS. With `apply` the theme is on the page while the editor is (a live preview). Fires
 * `str-theme-change` (`{ theme }`) on each change: the caller applies or keeps it. Parts:
 * `container`, `actions`, `button`, `label`, `input`, `hint`, `error`, `content`.
 */

import { html, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { SeedName } from '../palette';
import { parseTheme, type StrTheme, themeCss } from '../theme';
import {
  parseThemeJson,
  setThemeSeed,
  setThemeValue,
  type ThemeValueKey,
  themeControls,
  themeFonts,
  themeJson,
} from '../themeEdit';
import { applyTheme } from './applyTheme';
import './copy';
import './segmented';
import { StrElement } from './strElement';
import { strStyles } from './styles';
import { DEFAULT_THEME_EDITOR_MESSAGES, type ThemeEditorMessages } from './themeEditorMessages';
import { themeEditorStyles } from './themeEditorStyles';
import {
  codeTemplate,
  colorsTemplate,
  controlsTemplate,
  presetsTemplate,
  type ThemeEditorHandlers,
  type ThemePreset,
} from './themeEditorTemplates';

export { DEFAULT_THEME_EDITOR_MESSAGES, type ThemeEditorMessages } from './themeEditorMessages';
export type { ThemePreset } from './themeEditorTemplates';

/** `detail` of `str-theme-change` */
export interface ThemeChangeDetail {
  theme: StrTheme;
}

let editors = 0;

@customElement('str-theme-editor')
export class StrThemeEditor extends StrElement {
  static override styles = [...strStyles, themeEditorStyles];

  @property({ attribute: false }) theme: StrTheme = {};
  /** Themes to start from, each a button */
  @property({ attribute: false }) presets: readonly ThemePreset[] = [];
  /** Font family lists the font field suggests */
  @property({ attribute: false }) fonts: readonly string[] = themeFonts;
  /** Puts the theme on the page while the editor is on it (`applyTheme`) */
  @property({ type: Boolean }) apply = false;
  /** Leaves out the theme as JSON and CSS */
  @property({ type: Boolean, attribute: 'hide-code' }) hideCode = false;
  @property({ attribute: false }) messages?: Partial<ThemeEditorMessages>;

  /** The JSON as typed, while it is being edited */
  @state() _json?: string;
  @state() _jsonError?: 'json' | 'object';

  _remove?: () => void;
  readonly _listId = `str-theme-fonts-${++editors}`;

  readonly _on: ThemeEditorHandlers = {
    value: (key: ThemeValueKey, value: string | number | undefined) =>
      this._change(setThemeValue(this.theme, key, value)),
    seed: (name: SeedName, color: string) => this._change(setThemeSeed(this.theme, name, color)),
    preset: (theme: StrTheme) => this._change(parseTheme(theme)),
  };

  get _m(): ThemeEditorMessages {
    return { ...DEFAULT_THEME_EDITOR_MESSAGES, ...this.messages };
  }

  _change(theme: StrTheme, fromJson = false): void {
    this.theme = theme;
    if (!fromJson) {
      this._json = undefined;
      this._jsonError = undefined;
    }
    this.dispatchEvent(
      new CustomEvent<ThemeChangeDetail>('str-theme-change', {
        detail: { theme },
        bubbles: true,
        composed: true,
      })
    );
  }

  _jsonInput(text: string): void {
    this._json = text;
    const read = parseThemeJson(text);
    this._jsonError = read.ok ? undefined : read.error;
    if (read.ok) this._change(read.theme, true);
  }

  /** Done editing the JSON: show the theme's own again, if it was valid */
  _jsonDone(): void {
    if (!this._jsonError) this._json = undefined;
  }

  _applyTheme(): void {
    this._remove?.();
    this._remove = this.apply && this.isConnected ? applyTheme(this.theme) : undefined;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.hasUpdated) this._applyTheme();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._remove?.();
    this._remove = undefined;
  }

  protected override updated(changed: PropertyValues<this>): void {
    if (changed.has('theme') || changed.has('apply')) this._applyTheme();
  }

  override render() {
    const m = this._m;
    const values = themeControls(this.theme);
    return html`<div class="str-theme-editor" part="container">
      ${presetsTemplate(this.presets, m, this._on)}
      ${controlsTemplate(values, this.fonts, this._listId, m, this._on)}
      ${colorsTemplate(values.seeds, m, this._on)}
      ${
        this.hideCode
          ? nothing
          : codeTemplate(
              {
                json: this._json ?? themeJson(this.theme),
                copy: themeJson(this.theme),
                jsonError: this._jsonError,
                css: themeCss(this.theme),
              },
              m,
              { input: (text) => this._jsonInput(text), done: () => this._jsonDone() }
            )
      }
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-theme-editor': StrThemeEditor;
  }
  interface HTMLElementEventMap {
    'str-theme-change': CustomEvent<ThemeChangeDetail>;
  }
}
