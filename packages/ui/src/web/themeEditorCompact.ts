/**
 * The compact form of <str-theme-editor>: one switch of auto, light, dark and the presets, and
 * Customize, which opens the full editor beside it, or below. Plain functions; the element keeps the state.
 */

import { html, type TemplateResult } from 'lit';
import { parseTheme, type StrTheme } from '../theme';
import { setThemeValue, type ThemeControls, themeIndex } from '../themeEdit';
import { hasLook, type ThemePreset } from '../themeLooks';
import type { ThemeEditorMessages } from './themeEditorMessages';

const SCHEMES = ['auto', 'light', 'dark'] as const;
const PRESET = 'preset:';

/**
 * The switch's choice for a theme: the preset it is, else its light or dark (`auto` also when the
 * theme leaves it to the app)
 */
export function compactChoice(
  theme: StrTheme,
  scheme: ThemeControls['scheme'],
  presets: readonly ThemePreset[]
): string {
  const index = themeIndex(
    theme,
    presets.map((preset) => preset.theme)
  );
  return index >= 0 ? `${PRESET}${index}` : scheme || 'auto';
}

/**
 * The theme a choice of the switch makes of `theme`: a preset, or its light or dark set. A look a
 * page brought (`looks`) is left whole: its light or dark would be half of each
 */
export function compactPick(
  theme: StrTheme,
  choice: string,
  presets: readonly ThemePreset[],
  looks: readonly ThemePreset[] = []
): StrTheme {
  if (choice.startsWith(PRESET)) {
    const preset = presets[Number(choice.slice(PRESET.length))];
    return preset ? parseTheme(preset.theme) : theme;
  }
  return setThemeValue(hasLook(looks, theme) ? {} : theme, 'scheme', choice);
}

/** The switch and Customize; `full` is the full editor, in a panel while `open` */
export const compactTemplate = (
  view: {
    choice: string;
    presets: readonly ThemePreset[];
    open: boolean;
    id: string;
    /** The full editor under the switch, instead of in a panel over the page */
    below: boolean;
    /** The look that is on, when the user added it from a page: it can be taken out */
    added?: ThemePreset;
  },
  full: () => TemplateResult,
  m: ThemeEditorMessages,
  on: {
    pick: (choice: string) => void;
    toggle: (open: boolean) => void;
    remove: (look: ThemePreset) => void;
  }
): TemplateResult => html`<div class="compact" part="container">
  <str-segmented
    label=${m.theme}
    .options=${[
      ...SCHEMES.map((value) => ({
        value,
        label: { auto: m.schemeAuto, light: m.schemeLight, dark: m.schemeDark }[value],
      })),
      ...view.presets.map((preset, i) => ({ value: `${PRESET}${i}`, label: preset.label })),
    ]}
    .value=${view.choice}
    @str-segmented-change=${(e: CustomEvent<{ value: string }>) => on.pick(e.detail.value)}
  ></str-segmented>
  <button
    type="button"
    id=${view.id}
    class="str-button str-text str-small"
    part="button"
    aria-expanded=${view.open ? 'true' : 'false'}
    aria-controls=${`${view.id}-panel`}
    @click=${() => on.toggle(!view.open)}
  >
    ${m.customize}
  </button>
  ${
    view.added
      ? html`<button
          type="button"
          class="str-button str-text str-small"
          part="button"
          @click=${() => view.added && on.remove(view.added)}
        >
          ${m.removeLook(view.added.label)}
        </button>`
      : ''
  }
  ${view.below ? '' : panelTemplate(view, full, on.toggle)}
</div>${view.below && view.open ? html`<div id=${`${view.id}-panel`} class="below">${full()}</div>` : ''}`;

const panelTemplate = (
  view: { open: boolean; id: string },
  full: () => TemplateResult,
  toggle: (open: boolean) => void
): TemplateResult => html`<str-popover-panel
    id=${`${view.id}-panel`}
    class="customize str-card str-elevated"
    part="card"
    anchor=${view.id}
    light-dismiss
    .open=${view.open}
    @str-popover-panel-close=${() => toggle(false)}
  >
    ${view.open ? full() : ''}
  </str-popover-panel>`;
