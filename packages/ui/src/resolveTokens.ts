/**
 * @stufftr/ui - Token values for targets without CSS custom properties
 *
 * Canvas drawing, React Native, or another UI library's theme object can't read `--str-*`.
 * `resolveTokens` computes every token (derived ones included) to a plain value, with the
 * same overrides a page would set in CSS.
 */

import type { SeedName } from './palette';
import { mixColors, roleColors } from './roleColors';
import {
  accentRoles,
  type BaseColorRole,
  type ColorMode,
  type ColorRole,
  containerMix,
  elevationTokens,
  type RadiusStep,
  radiusScale,
  radiusSteps,
  type SpaceStep,
  shapeTokens,
  spaceScale,
  type TypeStep,
  typeScale,
  typeSteps,
  typeTokens,
} from './tokens';

export interface ResolvedTokens {
  mode: ColorMode;
  color: Record<ColorRole, string>;
  /** Font sizes in px */
  text: Record<TypeStep, number>;
  /** Corner radii in px */
  radius: Record<RadiusStep | 'full', number>;
  /** Spacing in px */
  space: Record<SpaceStep, number>;
  elevation: Record<'1' | '2' | '3', string>;
  fontFamily: string;
  fontFamilyMono: string;
}

export interface TokenOverrides {
  /** The seeds the colors come from (`#rgb` or `#rrggbb`) */
  seeds?: Partial<Record<SeedName, string>>;
  /** Base colors (`#rgb` or `#rrggbb`); containers follow them */
  color?: Partial<Record<BaseColorRole, string>>;
  /** Base font size in px (`--str-font-size`) */
  fontSize?: number;
  /** Base radius in px (`--str-radius`) */
  radius?: number;
  /** Base spacing unit in px (`--str-space`) */
  space?: number;
  fontFamily?: string;
}

const px = (value: string): number => Number.parseFloat(value);

/** Every token of a mode as a plain value */
export const resolveTokens = (
  mode: ColorMode = 'light',
  overrides: TokenOverrides = {}
): ResolvedTokens => {
  const base = { ...roleColors(mode, overrides.seeds), ...overrides.color };
  const mix = containerMix[mode];
  const containers = Object.fromEntries(
    accentRoles.flatMap((role) => [
      [`${role}-container`, mixColors(base[role], base.surface, mix.container)],
      [`on-${role}-container`, mixColors(base[role], base['on-surface'], mix.onContainer)],
    ])
  ) as Record<Exclude<ColorRole, BaseColorRole>, string>;

  const fontSize = overrides.fontSize ?? px(typeTokens['font-size']);
  const radius = overrides.radius ?? px(shapeTokens.radius);
  const space = overrides.space ?? px(shapeTokens.space);

  return {
    mode,
    color: { ...base, ...containers },
    text: Object.fromEntries(
      typeSteps.map((step) => [step, Math.round(fontSize * typeScale[step])])
    ) as Record<TypeStep, number>,
    radius: {
      ...(Object.fromEntries(
        radiusSteps.map((step) => [step, radius * radiusScale[step]])
      ) as Record<RadiusStep, number>),
      full: 9999,
    },
    space: Object.fromEntries(
      Object.entries(spaceScale).map(([step, factor]) => [step, space * factor])
    ) as Record<SpaceStep, number>,
    elevation: elevationTokens[mode],
    fontFamily: overrides.fontFamily ?? typeTokens['font-family'],
    fontFamilyMono: typeTokens['font-family-mono'],
  };
};
