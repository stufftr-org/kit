/**
 * @stufftr/ui - Design tokens as data
 *
 * The single source of the visual language: Material 3 color roles, a type scale,
 * shape, spacing, elevation and motion. CSS custom properties (`--str-*`) are generated
 * from this data (see `tokensCss`), and targets without CSS custom properties (canvas,
 * React Native, another UI library's theme) read the values with `resolveTokens`.
 */

import type { SeedName } from './palette';

export type ColorMode = 'light' | 'dark';

/** Base color roles: one value per mode */
export const baseColorRoles = [
  'primary',
  'on-primary',
  'secondary',
  'on-secondary',
  'tertiary',
  'on-tertiary',
  'error',
  'on-error',
  'success',
  'on-success',
  'warning',
  'on-warning',
  'info',
  'on-info',
  /** Rating stars */
  'rating',
  'surface',
  'on-surface',
  'on-surface-variant',
  'surface-container-lowest',
  'surface-container-low',
  'surface-container',
  'surface-container-high',
  'surface-container-highest',
  'outline',
  'outline-variant',
  'inverse-surface',
  'inverse-on-surface',
  'scrim',
  'on-scrim',
  'shadow',
] as const;

export type BaseColorRole = (typeof baseColorRoles)[number];

/** Accent roles that get a `-container` and `on-…-container` color derived from them */
export const accentRoles = [
  'primary',
  'secondary',
  'tertiary',
  'error',
  'success',
  'warning',
  'info',
] as const;

export type AccentRole = (typeof accentRoles)[number];

export type ContainerRole = `${AccentRole}-container` | `on-${AccentRole}-container`;

export type ColorRole = BaseColorRole | ContainerRole;

/** Where a color role's value comes from (`tokensCss` writes it as CSS, `roleColors` computes it) */
export type ColorSource =
  /** A seed, through the palette */
  | { seed: Exclude<SeedName, 'gray'> }
  /** Black or white, whichever reads on that seed's color */
  | { on: 'primary' | 'secondary' | 'tertiary' }
  /** Percent of the palette's darkest (in the dark theme lightest) gray on the surface */
  | { neutral: number }
  /** The surface's shade `50` or `700` */
  | { surface: '50' | '700' }
  /** A status color: fixed, and the palette's too */
  | { status: StatusColor; value: string }
  | { value: string };

/** The palette's names of our status colors */
export const statusColors = {
  error: 'error',
  success: 'success',
  warning: 'warn',
  info: 'info',
} as const;
export type StatusColor = keyof typeof statusColors;

/**
 * The color roles: cool Material 3 neutrals and an indigo primary with the default seeds
 * (`seedTokens`). Pages override any role through `--str-color-<role>` (`:root` for light, `.dark`
 * for dark), or the seeds they come from through `--str-seed-<name>`.
 */
export const colorSources: Record<ColorMode, Record<BaseColorRole, ColorSource>> = {
  light: {
    primary: { seed: 'primary' },
    'on-primary': { on: 'primary' },
    secondary: { seed: 'secondary' },
    'on-secondary': { on: 'secondary' },
    tertiary: { seed: 'tertiary' },
    'on-tertiary': { on: 'tertiary' },
    error: { status: 'error', value: '#ba1a1a' },
    'on-error': { value: '#ffffff' },
    success: { status: 'success', value: '#146c2e' },
    'on-success': { value: '#ffffff' },
    warning: { status: 'warning', value: '#8a5100' },
    'on-warning': { value: '#ffffff' },
    info: { status: 'info', value: '#0b57d0' },
    'on-info': { value: '#ffffff' },
    rating: { value: '#e8a200' },
    surface: { seed: 'surface' },
    'on-surface': { neutral: 100 },
    'on-surface-variant': { neutral: 82 },
    'surface-container-lowest': { surface: '50' },
    'surface-container-low': { neutral: 3 },
    'surface-container': { neutral: 5.5 },
    'surface-container-high': { neutral: 8 },
    'surface-container-highest': { neutral: 11 },
    outline: { neutral: 61 },
    'outline-variant': { neutral: 24 },
    'inverse-surface': { neutral: 93 },
    'inverse-on-surface': { neutral: 4 },
    scrim: { value: '#000000' },
    'on-scrim': { value: '#ffffff' },
    shadow: { value: '#000000' },
  },
  dark: {
    primary: { seed: 'primary' },
    'on-primary': { on: 'primary' },
    secondary: { seed: 'secondary' },
    'on-secondary': { on: 'secondary' },
    tertiary: { seed: 'tertiary' },
    'on-tertiary': { on: 'tertiary' },
    error: { status: 'error', value: '#ffb4ab' },
    'on-error': { value: '#690005' },
    success: { status: 'success', value: '#7fdc8f' },
    'on-success': { value: '#003913' },
    warning: { status: 'warning', value: '#ffb95c' },
    'on-warning': { value: '#472a00' },
    info: { status: 'info', value: '#a8c7fa' },
    'on-info': { value: '#062e6f' },
    rating: { value: '#ffc94a' },
    surface: { seed: 'surface' },
    'on-surface': { neutral: 91 },
    'on-surface-variant': { neutral: 78 },
    'surface-container-lowest': { surface: '700' },
    'surface-container-low': { neutral: 3.5 },
    'surface-container': { neutral: 5.5 },
    'surface-container-high': { neutral: 10 },
    'surface-container-highest': { neutral: 15 },
    outline: { neutral: 55 },
    'outline-variant': { neutral: 22 },
    'inverse-surface': { neutral: 91 },
    'inverse-on-surface': { neutral: 13 },
    scrim: { value: '#000000' },
    'on-scrim': { value: '#ffffff' },
    shadow: { value: '#000000' },
  },
};

/**
 * How containers are derived from their accent color: `<role>-container` mixes the accent into
 * the surface, `on-<role>-container` mixes it into the text color. Percentages of the accent.
 */
export const containerMix: Record<ColorMode, { container: number; onContainer: number }> = {
  light: { container: 14, onContainer: 72 },
  dark: { container: 26, onContainer: 62 },
};

/** Elevation shadows (Material 3 levels 1-3): y, blur and spread in px, and the black's opacity per mode */
const shadows: Record<'1' | '2' | '3', readonly ShadowLayer[]> = {
  '1': [
    { y: 1, blur: 2, spread: 0, light: 0.18, dark: 0.5 },
    { y: 1, blur: 3, spread: 1, light: 0.08, dark: 0.3 },
  ],
  '2': [
    { y: 1, blur: 2, spread: 0, light: 0.18, dark: 0.5 },
    { y: 2, blur: 6, spread: 2, light: 0.1, dark: 0.3 },
  ],
  '3': [
    { y: 4, blur: 8, spread: 3, light: 0.1, dark: 0.3 },
    { y: 1, blur: 3, spread: 0, light: 0.18, dark: 0.5 },
  ],
};
type ShadowLayer = { y: number; blur: number; spread: number } & Record<ColorMode, number>;

const shadowText = (mode: ColorMode, level: '1' | '2' | '3', px: (n: number) => string): string =>
  shadows[level]
    .map((s) => `0 ${px(s.y)} ${px(s.blur)} ${px(s.spread)} rgb(0 0 0 / ${s[mode]})`)
    .join(', ');

const levels = (text: (level: '1' | '2' | '3') => string): Record<'1' | '2' | '3', string> => ({
  '1': text('1'),
  '2': text('2'),
  '3': text('3'),
});

/** Elevation shadows per mode */
export const elevationTokens: Record<ColorMode, Record<'1' | '2' | '3', string>> = {
  light: levels((level) => shadowText('light', level, (n) => `${n}px`)),
  dark: levels((level) => shadowText('dark', level, (n) => `${n}px`)),
};

/** The same scaled by `--str-elevation` (0: flat) */
export const elevationCss = (mode: ColorMode, level: '1' | '2' | '3'): string =>
  shadowText(mode, level, (n) => (n === 0 ? '0' : `calc(var(--str-elevation) * ${n}px)`));

/** Inputs of the type scale: one base size, and ratios for each step */
export const typeTokens = {
  'font-family': 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  'font-family-mono': 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  'font-size': '14px',
  'line-height': '1.5',
} as const;

export const typeSteps = ['xs', 'sm', 'md', 'lg', 'xl', '2xl'] as const;
export type TypeStep = (typeof typeSteps)[number];

/** Ratio of each step to `--str-font-size` (14px → 11, 12, 14, 16, 18, 24px) */
export const typeScale: Record<TypeStep, number> = {
  xs: 0.786,
  sm: 0.857,
  md: 1,
  lg: 1.143,
  xl: 1.286,
  '2xl': 1.714,
};

/** Inputs of shape and spacing: one base each, steps are multiples of it; elevation scales shadows */
export const shapeTokens = { radius: '8px', space: '4px', elevation: '1' } as const;

export const radiusSteps = ['xs', 'sm', 'md', 'lg'] as const;
export type RadiusStep = (typeof radiusSteps)[number];

/** Multiples of `--str-radius` (8px → 4, 8, 12, 16px); `--str-radius-full` is always round */
export const radiusScale: Record<RadiusStep, number> = { xs: 0.5, sm: 1, md: 1.5, lg: 2 };

/** Multiples of `--str-space` (4px → 4, 8, 12, 16, 20, 24, 32px) */
export const spaceScale = { '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '8': 8 } as const;
export type SpaceStep = keyof typeof spaceScale;

export const motionTokens = {
  duration: '150ms',
  easing: 'cubic-bezier(0.2, 0, 0, 1)',
} as const;

/** The CSS custom property of a token, e.g. `tokenName('color', 'primary')` → `--str-color-primary` */
export const tokenName = (group: string, name: string): string => `--str-${group}-${name}`;

/** `var(--str-…)` reference to a token */
export const tokenVar = (group: string, name: string): string => `var(${tokenName(group, name)})`;
