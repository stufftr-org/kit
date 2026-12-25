/**
 * @stufftr/ui - The color roles as values, computed from seeds the way the stylesheet does
 */

import {
  contrastColor,
  grayColor,
  parseHex,
  type SeedName,
  seedTokens,
  shadeFactors,
  toHex,
  toHsl,
  withLightness,
} from './palette';
import { type BaseColorRole, type ColorMode, type ColorSource, colorSources } from './tokens';

/** `color-mix(in srgb, a p%, b)`; returns `a` unchanged if either color isn't a hex value */
export const mixColors = (a: string, b: string, percentOfA: number): string => {
  const ra = parseHex(a);
  const rb = parseHex(b);
  if (!ra || !rb) return a;
  const p = percentOfA / 100;
  const mix = (i: 0 | 1 | 2) => ra[i] * p + rb[i] * (1 - p);
  return toHex([mix(0), mix(1), mix(2)]);
};

const lighter = (hex: string, factor: number): string => {
  const rgb = parseHex(hex);
  return rgb ? withLightness(hex, toHsl(rgb)[2] * factor) : hex;
};

function roleColor(source: ColorSource, seeds: Record<SeedName, string>, mode: ColorMode): string {
  if ('seed' in source) return seeds[source.seed];
  if ('on' in source) return contrastColor(seeds[source.on]);
  if ('surface' in source) return lighter(seeds.surface, shadeFactors[source.surface][1]);
  if ('neutral' in source) {
    return mixColors(grayColor(seeds.gray, mode, '900'), seeds.surface, source.neutral);
  }
  return source.value;
}

/** Every base color role of a mode, from its seeds (default: ours) */
export const roleColors = (
  mode: ColorMode,
  seeds: Partial<Record<SeedName, string>> = {}
): Record<BaseColorRole, string> => {
  const all = { ...seedTokens[mode], ...seeds };
  return Object.fromEntries(
    Object.entries(colorSources[mode]).map(([role, source]) => [role, roleColor(source, all, mode)])
  ) as Record<BaseColorRole, string>;
};

/** The default colors */
export const colorTokens: Record<ColorMode, Record<BaseColorRole, string>> = {
  light: roleColors('light'),
  dark: roleColors('dark'),
};
