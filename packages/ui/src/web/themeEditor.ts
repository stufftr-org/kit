/**
 * <str-theme-editor>: edits a theme (`StrTheme`): design system, light or dark, size, font, font
 * size, roundness, shadows, spacing, the seed colors, and the whole theme as JSON (parts, dark
 * seeds); `presets` are themes to start from, Reset clears it. Copies the theme as JSON and as
 * CSS. `mode="compact"`: only a switch of auto, light, dark and the presets, and Customize, which
 * opens the full editor in a panel.
 *
 * `apply` (or `apply="preview"`): the theme is on the page while the editor is (a live preview);
 * `apply="page"`: it stays when the editor leaves. `keep` names where the theme is kept (a keeper's
 * target: `device`, `private`, `nostr`, an app's own) under `keep-key`: read back when the
 * editor connects, written (shortly after) when it changes, through the driver the page connected
 * (`setThemeKeeping`, e.g. by loading `@stufftr/local/web/keep`); without one it keeps nothing. A
 * target written only on request (`nostr`) shows "Use for all apps". Fires `str-theme-change`
 * (`{ theme }`) on each change and when the kept theme was read back; `str-theme-keep-error`
 * (`{ error }`) when keeping failed.
 *
 * With `looks` it is the app's theme picker: a page in the app offers its presets there
 * (`embedded`: the editor changes nothing itself), and the ones the user adds stand beside the
 * presets (`str-looks-change`, `{ looks }`) until taken out. Parts: `container`, `actions`, `button`, `label`, `input`,
 * `hint`, `error`, `content`, `card` (the compact form's panel).
 */

import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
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
import {
  addLook,
  hasLook,
  parseLooks,
  presetsFound,
  type ThemePreset,
  type ThemePresetAt,
} from '../themeLooks';
import { applyPageTheme, applyTheme } from './applyTheme';
import './copy';
import { lookPicker, onLookPickerChange, registerLookPicker } from './lookPicker';
import './popoverPanel';
import './segmented';
import { StrElement } from './strElement';
import { strStyles } from './styles';
import { compactChoice, compactPick, compactTemplate } from './themeEditorCompact';
import { DEFAULT_THEME_EDITOR_MESSAGES, type ThemeEditorMessages } from './themeEditorMessages';
import { themeEditorStyles } from './themeEditorStyles';
import {
  codeTemplate,
  colorsTemplate,
  controlsTemplate,
  presetsTemplate,
  shareTemplate,
  type ThemeEditorHandlers,
} from './themeEditorTemplates';
import { onThemeKeepingChange, themeKeeping } from './themeKeeping';
import { drawPreviews, offersTemplate } from './themeOffers';

export type { ThemePreset, ThemePresetAt } from '../themeLooks';
export { DEFAULT_THEME_EDITOR_MESSAGES, type ThemeEditorMessages } from './themeEditorMessages';

/** `detail` of `str-theme-change` */
export interface ThemeChangeDetail {
  theme: StrTheme;
}

/** `detail` of `str-looks-change` */
export interface LooksChangeDetail {
  looks: ThemePreset[];
}

/** `detail` of `str-theme-keep-error` */
export interface ThemeKeepErrorDetail {
  error: Error;
}

/** Where the theme goes: on the page while the editor is (`preview`), or to stay (`page`) */
export type ThemeApply = 'preview' | 'page';

/** The compact switch, or everything */
export type ThemeEditorMode = 'compact' | 'full';

/** How long the theme stays unchanged before it is kept (ms): a slider's moves are kept once */
export const THEME_KEEP_DELAY_MS = 500;

/** `apply` as written: without a value (or `true`) it is `preview` */
const applyConverter = {
  fromAttribute: (value: string | null): ThemeApply | false =>
    value === null ? false : value === 'page' ? 'page' : 'preview',
};

let editors = 0;

@customElement('str-theme-editor')
export class StrThemeEditor extends StrElement {
  static override styles = [...strStyles, themeEditorStyles];

  @property({ attribute: false }) theme: StrTheme = {};
  /** Themes to start from, each a button; one with `src` is read from there, and missing until then */
  @property({ attribute: false }) presets: readonly (ThemePreset | ThemePresetAt)[] = [];
  /**
   * The looks the user added from pages. Given (also empty), the pages in the app can offer theirs;
   * the app keeps them (`str-looks-change`)
   */
  @property({ attribute: false }) looks?: readonly ThemePreset[];
  /** In a page inside an app: only offers the presets to the app's picker, and changes nothing */
  @property({ type: Boolean }) embedded = false;
  /** Font family lists the font field suggests */
  @property({ attribute: false }) fonts: readonly string[] = themeFonts;
  /** `full` (default): everything; `compact`: the switch and Customize */
  @property() mode: ThemeEditorMode = 'full';
  /** Compact: Customize opens the full editor under the switch, e.g. in settings, not over the page */
  @property({ type: Boolean, attribute: 'customize-below' }) customizeBelow = false;
  /**
   * `preview` (or `true`): the theme is on the page while the editor is; `page`: it stays when the
   * editor leaves (`applyPageTheme`); `false`: the caller applies it
   */
  @property({ converter: applyConverter }) apply: ThemeApply | boolean = false;
  /** Where the theme is kept: a keeper's target (`registerKeeper`); none: the app keeps it */
  @property() keep?: string;
  /** The key the theme is kept under */
  @property({ attribute: 'keep-key' }) keepKey = 'theme';
  /** Leaves out the theme as JSON and CSS */
  @property({ type: Boolean, attribute: 'hide-code' }) hideCode = false;
  @property({ attribute: false }) messages?: Partial<ThemeEditorMessages>;

  /** The JSON as typed, while it is being edited */
  @state() _json?: string;
  @state() _jsonError?: 'json' | 'object';
  /** The published presets by their address; undefined while it is read, or when nothing is there */
  @state() _found: ReadonlyMap<string, ThemePreset | undefined> = new Map();
  /** The compact form's full editor is open */
  @state() _open = false;
  /** Where "Use for all apps" put the theme: there, or on this device; `busy` while it writes */
  @state() _shared?: 'busy' | 'all' | 'here';

  _remove?: () => void;
  readonly _listId = `str-theme-fonts-${++editors}`;
  /** The user's changes, counted: a kept theme read back doesn't replace one made meanwhile */
  _edits = 0;
  _reads = 0;
  /** Reading the kept theme (or waiting for its keeper): nothing is written meanwhile */
  _reading = false;
  /** The theme as last kept (JSON), not written again */
  _kept?: string;
  _keepTimer?: ReturnType<typeof setTimeout>;
  /** Waiting for a keeping driver to be connected */
  _stopWaiting?: () => void;
  _stopFinding?: () => void;
  _stopOffering?: () => void;
  _stopPicking?: () => void;
  _removePreviews?: () => void;

  readonly _on: ThemeEditorHandlers = {
    value: (key: ThemeValueKey, value: string | number | undefined) =>
      this._change(setThemeValue(this.theme, key, value)),
    seed: (name: SeedName, color: string) => this._change(setThemeSeed(this.theme, name, color)),
    preset: (theme: StrTheme) => this._change(parseTheme(theme)),
  };

  get _m(): ThemeEditorMessages {
    return { ...DEFAULT_THEME_EDITOR_MESSAGES, ...this.messages };
  }

  get _presets(): ThemePreset[] {
    return presetsFound(this.presets, this._found);
  }

  /** Reads the published presets not asked for yet (waiting for the page's driver) */
  _findPresets(): void {
    this._stopFinding?.();
    this._stopFinding = undefined;
    const wanted = this.presets.flatMap((preset) =>
      'src' in preset && !this._found.has(preset.src) ? [preset.src] : []
    );
    if (!this.isConnected || !wanted.length) return;
    const published = themeKeeping()?.published;
    if (!published) {
      this._stopFinding = onThemeKeepingChange(() => this._findPresets());
      return;
    }
    const add = (src: string, look?: ThemePreset) => {
      this._found = new Map(this._found).set(src, look);
    };
    for (const src of new Set(wanted)) {
      add(src);
      published(src).then(
        (look) => add(src, look),
        () => {}
      );
    }
  }

  /** The presets and the looks the user added */
  get _choices(): readonly ThemePreset[] {
    return this.looks ? [...this._presets, ...parseLooks(this.looks)] : this._presets;
  }

  _setLooks(looks: ThemePreset[]): void {
    this.looks = looks;
    this.dispatchEvent(
      new CustomEvent<LooksChangeDetail>('str-looks-change', {
        detail: { looks },
        bubbles: true,
        composed: true,
      })
    );
  }

  /** The look isn't to pick anymore, nor on: light or dark is the system's again */
  _removeLook(look: ThemePreset): void {
    this._change(parseTheme({ scheme: 'auto' }));
    this._setLooks(parseLooks(this.looks).filter((other) => other.label !== look.label));
  }

  /** The app's picker while it is in the document with `looks`; in a page, it follows that one */
  _followLooks(): void {
    this._stopPicking?.();
    this._stopOffering?.();
    this._stopPicking = undefined;
    this._stopOffering = undefined;
    if (!this.isConnected) return;
    if (this.embedded) {
      this._stopOffering = onLookPickerChange(() => this.requestUpdate());
    } else if (this.looks) {
      const { schemeAuto, schemeLight, schemeDark } = this._m;
      this._stopPicking = registerLookPicker({
        has: (theme) => hasLook(this._choices, theme),
        add: (look) => {
          const taken = [schemeAuto, schemeLight, schemeDark, ...this._presets.map((p) => p.label)];
          this._setLooks(addLook(parseLooks(this.looks), look, taken));
        },
      });
    }
  }

  _change(theme: StrTheme, fromJson = false): void {
    this._edits++;
    this._set(theme, fromJson);
  }

  _set(theme: StrTheme, fromJson = false): void {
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

  get _applyMode(): ThemeApply | undefined {
    if (this.embedded) return undefined;
    if (this.apply === 'page') return 'page';
    return this.apply ? 'preview' : undefined;
  }

  _applyTheme(): void {
    this._remove?.();
    this._remove = undefined;
    if (!this.isConnected) return;
    const mode = this._applyMode;
    if (mode === 'preview') this._remove = applyTheme(this.theme);
    // The page's theme: it stays, until another one replaces it
    if (mode === 'page') applyPageTheme(this.theme);
  }

  _keepError(error: Error): void {
    this.dispatchEvent(
      new CustomEvent<ThemeKeepErrorDetail>('str-theme-keep-error', {
        detail: { error },
        bubbles: true,
        composed: true,
      })
    );
  }

  /** Reads the kept theme back (waiting for its keeper to be registered) */
  async _readKept(): Promise<void> {
    this._stopWaiting?.();
    this._stopWaiting = undefined;
    const { keep, keepKey } = this;
    const read = ++this._reads;
    this._reading = !!keep;
    this._kept = undefined;
    if (!keep || !this.isConnected || this.embedded) return;
    const keeping = themeKeeping();
    if (!keeping) {
      this._stopWaiting = onThemeKeepingChange(() => {
        if (themeKeeping()) void this._readKept();
      });
      return;
    }
    const edits = this._edits;
    const result = await keeping.read(keep, keepKey);
    if (read !== this._reads) return;
    this._reading = false;
    if ('error' in result) {
      this._keepError(result.error);
      return;
    }
    if (result.theme !== undefined && edits === this._edits) {
      const theme = result.theme;
      this._kept = themeJson(theme);
      this._set(theme);
    } else {
      // Nothing kept and nothing chosen: the page's own look isn't a choice to keep
      if (edits === this._edits && themeJson(this.theme) === themeJson({}))
        this._kept = themeJson({});
      this._keepSoon();
    }
  }

  /** Keeps the theme once it stays unchanged a moment */
  _keepSoon(): void {
    if (!this.keep || this._reading || themeJson(this.theme) === this._kept) return;
    clearTimeout(this._keepTimer);
    this._keepTimer = setTimeout(() => void this._writeKept(), THEME_KEEP_DELAY_MS);
  }

  /** `quiet`: it left the page, so nothing is asked (#705 review) */
  async _writeKept(quiet = false): Promise<void> {
    clearTimeout(this._keepTimer);
    this._keepTimer = undefined;
    const { keep, keepKey } = this;
    const keeping = themeKeeping();
    const json = themeJson(this.theme);
    if (!keep || !keeping || this._reading || json === this._kept) return;
    this._kept = json;
    const error = await keeping.write(keep, keepKey, this.theme, this._m.keepLabel, { quiet });
    if (!error) return;
    if (this._kept === json) this._kept = undefined;
    this._keepError(error);
  }

  /** "Use for all apps": the theme to the explicit target, after the user agreed */
  async _shareAll(): Promise<void> {
    const { keep, keepKey } = this;
    const keeping = themeKeeping();
    if (!keep || !keeping) return;
    this._shared = 'busy';
    const shared = await keeping.share(keep, keepKey, this.theme, this._m.keepLabel);
    this._shared = 'where' in shared ? shared.where : undefined;
    if ('error' in shared) this._keepError(shared.error);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (!this.hasUpdated) return;
    this._applyTheme();
    this._followLooks();
    this._findPresets();
    void this._readKept();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    if (this._keepTimer !== undefined) void this._writeKept(true);
    this._stopWaiting?.();
    this._stopWaiting = undefined;
    this._reads++;
    this._remove?.();
    this._remove = undefined;
    this._stopFinding?.();
    this._stopFinding = undefined;
    this._followLooks();
  }

  override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('theme') && this._shared !== 'busy') this._shared = undefined;
    if (changed.has('presets')) this._findPresets();
  }

  protected override updated(changed: PropertyValues<this>): void {
    if (changed.has('theme') || changed.has('apply') || changed.has('embedded')) this._applyTheme();
    if (changed.has('looks') || changed.has('embedded')) this._followLooks();
    this._removePreviews?.();
    this._removePreviews = this.embedded
      ? drawPreviews(
          this.renderRoot,
          parseLooks(this._presets).map((look) => look.theme)
        )
      : undefined;
    if (changed.has('keep') || changed.has('keepKey')) void this._readKept();
    else if (changed.has('theme')) this._keepSoon();
  }

  override render() {
    if (this.embedded) {
      const picker = lookPicker();
      const looks = parseLooks(this._presets);
      return picker && looks.length > 0 ? offersTemplate(looks, picker, this._m) : nothing;
    }
    if (this.mode !== 'compact') {
      return html`<div class="str-theme-editor" part="container">${this._full()}</div>`;
    }
    const added = parseLooks(this.looks);
    return compactTemplate(
      {
        choice: compactChoice(this.theme, themeControls(this.theme).scheme, this._choices),
        presets: this._choices,
        added: added.find((look) => hasLook([look], this.theme)),
        open: this._open,
        id: `${this._listId}-customize`,
        below: this.customizeBelow,
      },
      () => html`<div class="str-theme-editor">${this._full()}</div>`,
      this._m,
      {
        pick: (choice) => this._change(compactPick(this.theme, choice, this._choices, added)),
        remove: (look) => this._removeLook(look),
        toggle: (open) => {
          this._open = open;
        },
      }
    );
  }

  /** Everything the editor has: the presets, the controls, the colors and the code */
  _full(): TemplateResult {
    const m = this._m;
    const values = themeControls(this.theme);
    return html`
      ${presetsTemplate(this._choices, m, this._on)}
      ${controlsTemplate(values, this.fonts, this._listId, m, this._on)}
      ${colorsTemplate(values.seeds, m, this._on)}
      ${
        this.keep && themeKeeping()?.explicit(this.keep)
          ? shareTemplate(this._shared, m, () => void this._shareAll())
          : nothing
      }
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
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-theme-editor': StrThemeEditor;
  }
  interface HTMLElementEventMap {
    'str-theme-change': CustomEvent<ThemeChangeDetail>;
    'str-looks-change': CustomEvent<LooksChangeDetail>;
    'str-theme-keep-error': CustomEvent<ThemeKeepErrorDetail>;
  }
}
