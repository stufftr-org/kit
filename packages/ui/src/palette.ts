/**
 * @stufftr/ui - The palette the color tokens derive from (#645, ADR-0021)
 *
 * Ignite UI (the library under `@stufftr/ui/web/split` and the others) builds its colors from a
 * few seeds: each color's `500` is the seed, the other shades scale its saturation and lightness,
 * the grays only its lightness. Our tokens read the same palette, so the CSS primitives and the
 * wrapped components match. The formulas are here twice: as CSS (`shadeCss`, followed live by the
 * page) and as values (`shadeColor`, for `resolveTokens`).
 */

import type { ColorMode } from './tokens';

/** The seeds a theme may set; error, warning, success and info stay fixed */
export const seedNames = ['primary', 'secondary', 'tertiary', 'surface', 'gray'] as const;
export type SeedName = (typeof seedNames)[number];

/** Default seeds: nostr-login's indigo on cool neutrals */
export const seedTokens: Record<ColorMode, Record<SeedName, string>> = {
  light: {
    primary: '#4f46e5',
    secondary: '#5c5d72',
    tertiary: '#7c3aed',
    surface: '#fcfcff',
    gray: '#9797a5',
  },
  dark: {
    primary: '#c3c0ff',
    secondary: '#c4c4dd',
    tertiary: '#d2bbff',
    surface: '#131318',
    gray: '#b7b7c2',
  },
};

/** Saturation and lightness of a shade, as factors of the seed's */
export const shadeFactors = {
  '50': [1.23, 1.78],
  '100': [0.8, 1.66],
  '200': [0.64, 1.43],
  '300': [0.73, 1.19],
  '400': [0.875, 1.08],
  '600': [1.26, 0.89],
  '700': [1.26, 0.81],
  '800': [1.26, 0.73],
  '900': [1.26, 0.64],
  A100: [1.23, 1.34],
  A200: [1.22, 1.16],
  A400: [1.23, 0.91],
  A700: [1.23, 0.65],
} as const;
export type Shade = keyof typeof shadeFactors;

/** Lightness (%) of the grays, from the background to the text; `500` is the seed */
export const grayLightness: Record<ColorMode, Readonly<Record<string, number>>> = {
  light: {
    '50': 98,
    '100': 96,
    '200': 93,
    '300': 88,
    '400': 74,
    '600': 54,
    '700': 38,
    '800': 26,
    '900': 13,
  },
  dark: {
    '50': 13,
    '100': 26,
    '200': 38,
    '300': 54,
    '400': 62,
    '600': 88,
    '700': 93,
    '800': 96,
    '900': 98,
  },
};

/** A palette color's custom property, e.g. `--ig-primary-500` */
export const paletteName = (color: string, shade: string): string => `--ig-${color}-${shade}`;

/**
 * A shade as CSS, following the color's `500`; saturation and lightness end at 100, since browsers
 * keep a relative color's values past it (a lightest shade would turn yellow instead of white)
 */
export const shadeCss = (color: string, shade: Shade): string => {
  const [s, l] = shadeFactors[shade];
  return `hsl(from var(${paletteName(color, '500')}) h min(100, s * ${s}) min(100, l * ${l}))`;
};

export const grayCss = (mode: ColorMode, shade: string): string =>
  `hsl(from var(${paletteName('gray', '500')}) h s ${grayLightness[mode][shade]}%)`;

/** Black or white, whichever reads on the color (the library's AA threshold on luminance) */
const CONTRAST_LUMINANCE = 0.185;
export const contrastCss = (name: string): string =>
  `hsl(from color(from var(${name}) xyz-d65 var(--str-contrast) var(--str-contrast) var(--str-contrast)) h 0 l)`;

/** What `contrastCss` reads: 1 (white) on a dark color, 0 on a light one */
export const contrastValue = `clamp(0, (y / ${CONTRAST_LUMINANCE} - 1) * -infinity, 1)`;

// ── The same as values ───────────────────────────────────────────────

export type Rgb = readonly [number, number, number];

export const parseHex = (hex: string): Rgb | undefined => {
  const h = hex.trim().replace(/^#/, '');
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
  if (!/^[0-9a-f]{6}$/i.test(full)) return undefined;
  const at = (i: number) => Number.parseInt(full.slice(i, i + 2), 16);
  return [at(0), at(2), at(4)];
};

export const toHex = (rgb: Rgb): string =>
  `#${rgb
    .map((c) =>
      Math.round(Math.min(255, Math.max(0, c)))
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`;

/** Hue (degrees), saturation and lightness (%) */
export const toHsl = ([r, g, b]: Rgb): Rgb => {
  const [x, y, z] = [r / 255, g / 255, b / 255];
  const max = Math.max(x, y, z);
  const min = Math.min(x, y, z);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l * 100];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === x ? ((y - z) / d + 6) % 6 : max === y ? (z - x) / d + 2 : (x - y) / d + 4;
  return [h * 60, s * 100, l * 100];
};

const fromHsl = (h: number, s: number, l: number): Rgb => {
  const clamp = (v: number) => Math.min(100, Math.max(0, v)) / 100;
  const a = clamp(s) * Math.min(clamp(l), 1 - clamp(l));
  const channel = (n: number) => {
    const k = (n + h / 30) % 12;
    return 255 * (clamp(l) - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return [channel(0), channel(8), channel(4)];
};

/** The color with another lightness (%); unchanged if it isn't a hex value */
export const withLightness = (hex: string, lightness: number): string => {
  const rgb = parseHex(hex);
  if (!rgb) return hex;
  const [h, s] = toHsl(rgb);
  return toHex(fromHsl(h, s, lightness));
};

/** A gray of the seed, as `grayCss` gives it */
export const grayColor = (seed: string, mode: ColorMode, shade: string): string => {
  const lightness = grayLightness[mode][shade];
  return lightness === undefined ? seed : withLightness(seed, lightness);
};

/** Relative luminance (WCAG): 0 black, 1 white */
const luminance = (rgb: Rgb): number => {
  const [r, g, b] = rgb.map((c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as unknown as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Black or white text for a color, as `contrastCss` gives it */
export const contrastColor = (hex: string): string => {
  const rgb = parseHex(hex);
  return !rgb || luminance(rgb) < CONTRAST_LUMINANCE ? '#ffffff' : '#000000';
};

/** How much two colors stand out from each other (WCAG): 1 not at all, 21 black on white */
export const contrastRatio = (a: string, b: string): number => {
  const [light = 0, dark = 0] = [a, b]
    .map((hex) => luminance(parseHex(hex) ?? [0, 0, 0]))
    .sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};

/** Lightness (%) a light seed gets at least in the dark theme, so it reads on a dark surface */
const DARK_ACCENT_LIGHTNESS = 80;
/** Saturation and lightness (%) the dark theme's background has at most */
const DARK_SURFACE = { saturation: 15, lightness: 8 };

/** A light theme's seed for the dark theme, for themes that don't give one */
export const darkSeed = (name: SeedName, seed: string): string => {
  const rgb = parseHex(seed);
  if (!rgb || name === 'gray') return seed;
  const [h, s, l] = toHsl(rgb);
  return name === 'surface'
    ? toHex(fromHsl(h, Math.min(s, DARK_SURFACE.saturation), Math.min(l, DARK_SURFACE.lightness)))
    : withLightness(seed, Math.max(l, DARK_ACCENT_LIGHTNESS));
};
