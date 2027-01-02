/**
 * @stufftr/ui - Looks: named themes a user picks from (#924). An app's own (`presets`), and those a
 * page offered and the user added. Pure functions; what they return is checked (`parseTheme`).
 */

import { contrastRatio } from './palette';
import { roleColors } from './roleColors';
import { parseTheme, type StrTheme, themeSeeds } from './theme';
import { themeIndex } from './themeEdit';
import type { ColorMode } from './tokens';

/** A theme with a name, offered to pick or to start from */
export interface ThemePreset {
  label: string;
  theme: StrTheme;
}

/** A theme others published, by its address (kind 36767, #714); `label` instead of its own name */
export interface ThemePresetAt {
  src: string;
  label?: string;
}

/** The presets with those published replaced by what was found at their address, or left out */
export const presetsFound = (
  presets: readonly (ThemePreset | ThemePresetAt)[],
  found: ReadonlyMap<string, ThemePreset | undefined>
): ThemePreset[] =>
  presets.flatMap((preset) => {
    if (!('src' in preset)) return [preset];
    const look = found.get(preset.src);
    return look ? [{ ...look, label: preset.label ?? look.label }] : [];
  });

/** A name longer than this is cut: it may come from anyone and stands in a row of choices */
const MAX_LABEL = 40;

/** Looks read from data anyone may have written: those with a name, their themes checked */
export const parseLooks = (value: unknown): ThemePreset[] =>
  Array.isArray(value)
    ? value.flatMap((look: Partial<ThemePreset> | null) => {
        const label = typeof look?.label === 'string' ? look.label.trim().slice(0, MAX_LABEL) : '';
        return label ? [{ label, theme: parseTheme(look?.theme) }] : [];
      })
    : [];

/** Whether one of `looks` is this theme */
export const hasLook = (looks: readonly ThemePreset[], theme: StrTheme): boolean =>
  themeIndex(
    theme,
    looks.map((look) => look.theme)
  ) >= 0;

/**
 * `looks` with a copy of `look` added, unless its theme is there; a name in use (`taken`: other
 * names beside them) gets a number
 */
export function addLook(
  looks: readonly ThemePreset[],
  look: ThemePreset,
  taken: readonly string[] = []
): ThemePreset[] {
  const [added] = parseLooks([look]);
  if (!added || hasLook(looks, added.theme)) return [...looks];
  const names = new Set([...taken, ...looks.map((other) => other.label)]);
  let label = added.label;
  for (let n = 2; names.has(label); n++) label = `${added.label} ${n}`;
  return [...looks, { ...added, label }];
}

/** WCAG AA: for text, and for large text and controls */
const TEXT_CONTRAST = 4.5;
const CONTROL_CONTRAST = 3;

const isHardIn = (theme: StrTheme, mode: ColorMode): boolean => {
  const colors = roleColors(mode, themeSeeds(theme, mode));
  const onSurface = (color: string) => contrastRatio(color, colors.surface);
  return (
    onSurface(colors['on-surface']) < TEXT_CONTRAST ||
    onSurface(colors['on-surface-variant']) < TEXT_CONTRAST ||
    onSurface(colors.primary) < CONTROL_CONTRAST
  );
};

/**
 * Whether the theme's text, or its buttons' primary color, stands out too little from its
 * background, in the light or dark it sets (else in either). Colors of single parts (`parts`)
 * aren't looked at
 */
export function isHardToRead(input: StrTheme): boolean {
  const theme = parseTheme(input);
  const { scheme } = theme;
  const modes: ColorMode[] = scheme === 'light' || scheme === 'dark' ? [scheme] : ['light', 'dark'];
  return modes.some((mode) => isHardIn(theme, mode));
}
