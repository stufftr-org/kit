/**
 * @stufftr/ui - A theme as data (#645): what a site, a community or a page may set
 *
 * `{ design: 'fluent', seeds: { primary: '#c00' }, font: 'Courier Prime, monospace', roundness: 0 }`
 * becomes page CSS (`themeCss`); `/web`'s `applyTheme` puts it on the page. It styles our CSS
 * primitives and the wrapped library components alike. Error, warning, success and info colors
 * stay fixed. A theme may come from anyone (Nostr), so every value is checked and what isn't
 * plainly a color, a font, a number or a harmless style is left out: no rule, `url()` or
 * `@import` can be smuggled in.
 */

import { darkSeed, parseHex, type SeedName, seedNames, seedTokens } from './palette';
import { type ColorMode, shapeTokens } from './tokens';
import {
  colorDeclarations,
  cssBlock,
  type Declarations,
  derivedColorDeclarations,
  derivedSizeDeclarations,
  seedDeclarations,
} from './tokensCss';

/** The library's design systems: how its components are drawn */
export const designSystems = ['material', 'fluent', 'bootstrap', 'indigo'] as const;
export type DesignSystem = (typeof designSystems)[number];

export const themeSizes = ['small', 'medium', 'large'] as const;
export type ThemeSize = (typeof themeSizes)[number];

/** CSS of parts: `{ 'str-post': { media: { filter: 'grayscale(1)' } } }`; `'*'`: every component */
export type ThemeParts = Readonly<
  Record<string, Readonly<Record<string, Readonly<Record<string, string>>>>>
>;

export interface StrTheme {
  /** Default `material` */
  design?: DesignSystem;
  /** Light, dark, or the system's setting (`auto`); without it the app decides */
  scheme?: 'light' | 'dark' | 'auto';
  /** The colors everything is made of (`#rgb`, `#rrggbb`) */
  seeds?: Partial<Record<SeedName, string>>;
  /** The same for the dark theme; without one it's made from the light one */
  darkSeeds?: Partial<Record<SeedName, string>>;
  /** A font family list, e.g. `Courier Prime, monospace` (the page loads the font) */
  font?: string;
  /** Base font size in px */
  fontSize?: number;
  /** 0: square, 0.5: as designed, 1: as round as it gets */
  roundness?: number;
  /** Shadows' strength: 0 flat, 1 as designed, up to 3 */
  elevation?: number;
  size?: ThemeSize;
  /** Padding and gaps, as a factor (0.5 to 2; default 1) */
  spacing?: number;
  parts?: ThemeParts;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const numberIn = (value: unknown, min: number, max: number): number | undefined =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : undefined;

const oneOf = <T extends string>(value: unknown, values: readonly T[]): T | undefined =>
  values.find((v) => v === value);

const seedsFrom = (value: unknown): Partial<Record<SeedName, string>> | undefined => {
  if (!isRecord(value)) return undefined;
  const seeds = seedNames.flatMap((name) => {
    const seed = value[name];
    return typeof seed === 'string' && parseHex(seed) ? [[name, seed.trim()] as const] : [];
  });
  return seeds.length ? Object.fromEntries(seeds) : undefined;
};

/** Names and quoted names separated by commas */
const FONT = /^\s*(?:[\w -]+|"[\w -]+"|'[\w -]+')(?:\s*,\s*(?:[\w -]+|"[\w -]+"|'[\w -]+'))*\s*$/;

/**
 * Looks, sizes and spacing; nothing that moves a part over the page, brings in content, or makes a
 * part see-through or moves it over another (#705 review: a theme from anyone could otherwise lay
 * an invisible part over a consent or confirmation button), so no `opacity`, `transform`, `rotate`,
 * `mix-blend-mode`, `opacity()` in a filter, or negative margins
 */
const PART_PROPERTY =
  /^(?:color|background|background-color|filter|box-shadow|gap|(?:min-|max-)?(?:width|height)|aspect-ratio|object-fit|line-height|letter-spacing|(?:border|outline|font|text|padding|margin)(?:-[a-z-]+)?)$/;
const PART_VALUE = /^[^;{}@\\<>]{1,200}$/;
const FETCHING = /url|image|src|element|\/\*/i;
/** Values that hide a part or pull it over another */
const HIDING = /opacity|alpha|transparent|-\s*[\d.]/i;
/** Elements whose parts ask the user to agree or confirm: a theme doesn't style them by name */
const ASKING = new Set([
  'str-confirm-dialog',
  'str-keep-prompt',
  'str-relays-ask',
  'str-tick-list',
]);
const NAME = /^[a-z][a-z0-9-]*$/;

const partStyles = (value: unknown): Record<string, string> =>
  isRecord(value)
    ? Object.fromEntries(
        Object.entries(value).filter(
          (entry): entry is [string, string] =>
            PART_PROPERTY.test(entry[0]) &&
            typeof entry[1] === 'string' &&
            PART_VALUE.test(entry[1]) &&
            !FETCHING.test(entry[0]) &&
            !FETCHING.test(entry[1]) &&
            !HIDING.test(entry[1])
        )
      )
    : {};

const isElement = (name: string): boolean =>
  name === '*' || (/^str-[a-z0-9-]+$/.test(name) && !ASKING.has(name));

function partsFrom(value: unknown): ThemeParts | undefined {
  if (!isRecord(value)) return undefined;
  const elements = Object.entries(value).flatMap(([element, parts]) => {
    if (!isElement(element) || !isRecord(parts)) return [];
    const styled = Object.entries(parts).flatMap(([part, styles]) => {
      const checked = NAME.test(part) ? partStyles(styles) : {};
      return Object.keys(checked).length ? [[part, checked] as const] : [];
    });
    return styled.length ? [[element, Object.fromEntries(styled)] as const] : [];
  });
  return elements.length ? Object.fromEntries(elements) : undefined;
}

/** A theme read from data anyone may have written: only what is valid, numbers within their range */
export function parseTheme(value: unknown): StrTheme {
  if (!isRecord(value)) return {};
  const theme: StrTheme = {
    design: oneOf(value.design, designSystems),
    scheme: oneOf(value.scheme, ['light', 'dark', 'auto'] as const),
    seeds: seedsFrom(value.seeds),
    darkSeeds: seedsFrom(value.darkSeeds),
    font: typeof value.font === 'string' && FONT.test(value.font) ? value.font.trim() : undefined,
    fontSize: numberIn(value.fontSize, 10, 24),
    roundness: numberIn(value.roundness, 0, 1),
    elevation: numberIn(value.elevation, 0, 3),
    size: oneOf(value.size, themeSizes),
    spacing: numberIn(value.spacing, 0.5, 2),
    parts: partsFrom(value.parts),
  };
  return Object.fromEntries(Object.entries(theme).filter(([, v]) => v !== undefined)) as StrTheme;
}

/** The seeds a mode uses: the theme's, for dark ones made from the light ones where missing */
export const themeSeeds = (theme: StrTheme, mode: ColorMode): Partial<Record<SeedName, string>> => {
  if (mode === 'light') return theme.seeds ?? {};
  const made = Object.entries(theme.seeds ?? {}).map(
    ([name, seed]) => [name, darkSeed(name as SeedName, seed)] as const
  );
  return { ...Object.fromEntries(made), ...theme.darkSeeds };
};

const seedLines = (theme: StrTheme, mode: ColorMode): Declarations =>
  Object.entries(themeSeeds(theme, mode)).map(([name, seed]) => [`--str-seed-${name}`, seed]);

const pixels = (value: string, factor: number): string => `${Number.parseFloat(value) * factor}px`;

/** The theme's inputs that are the same in light and dark */
function inputLines(theme: StrTheme): Declarations {
  const { roundness, spacing, elevation, size } = theme;
  return [
    ...(theme.design ? [['--str-design', theme.design] as const] : []),
    ...(theme.font ? [['--str-font-family', theme.font] as const] : []),
    ...(theme.fontSize ? [['--str-font-size', `${theme.fontSize}px`] as const] : []),
    ...(roundness === undefined
      ? []
      : ([
          ['--str-roundness', `${roundness}`],
          ['--str-radius', pixels(shapeTokens.radius, roundness * 2)],
        ] as const)),
    ...(spacing === undefined
      ? []
      : ([
          ['--str-spacing', `${spacing}`],
          ['--str-space', pixels(shapeTokens.space, spacing)],
        ] as const)),
    ...(elevation === undefined ? [] : [['--str-elevation', `${elevation}`] as const]),
    ...(size ? [['--str-size', `${themeSizes.indexOf(size) + 1}`] as const] : []),
  ];
}

const partRules = (parts: ThemeParts, selector: string): string[] =>
  Object.entries(parts).flatMap(([element, styled]) =>
    Object.entries(styled).map(([part, styles]) =>
      cssBlock(
        `${selector === ':root' ? '' : `${selector} `}${element}::part(${part})`,
        Object.entries(styles)
      )
    )
  );

/** Round shapes (buttons, chips) are square too in a square theme */
const squareLines = (theme: StrTheme): Declarations =>
  theme.roundness === 0 ? [['--str-radius-full', '0px']] : [];

/**
 * The theme as CSS for the whole page, or for a part of it (`selector`, e.g. `.spore`). It goes
 * after the tokens' stylesheet, in no layer. Checks the theme first (`parseTheme`).
 */
export function themeCss(input: StrTheme, selector = ':root'): string {
  const theme = parseTheme(input);
  const whole = selector === ':root';
  // The stylesheet computes the tokens on `:root` and `.dark`; another element does it itself
  const light: Declarations = whole
    ? [...seedLines(theme, 'light'), ...inputLines(theme), ...squareLines(theme)]
    : [
        ...seedDeclarations('light').filter(([name]) => !themeHas(theme, name)),
        ...seedLines(theme, 'light'),
        ...inputLines(theme),
        ...colorDeclarations('light'),
        ...derivedColorDeclarations,
        ...derivedSizeDeclarations,
        ...squareLines(theme),
      ];
  const dark: Declarations = whole
    ? seedLines(theme, 'dark')
    : [
        ...seedDeclarations('dark').filter(([name]) => !themeHas(theme, name)),
        ...seedLines(theme, 'dark'),
        ...colorDeclarations('dark'),
        ...derivedColorDeclarations,
      ];
  const rules = [
    ...(light.length ? [cssBlock(selector, light)] : []),
    ...(dark.length
      ? [cssBlock(whole ? '.dark' : `.dark ${selector}, ${selector}.dark`, dark)]
      : []),
    ...partRules(theme.parts ?? {}, selector),
  ];
  return rules.length ? `${rules.join('\n\n')}\n` : '';
}

/** Whether the theme sets a seed itself (its declaration replaces the default one) */
const themeHas = (theme: StrTheme, name: string): boolean =>
  seedNames.some((seed) => name === `--str-seed-${seed}` && theme.seeds?.[seed] !== undefined);

/** The default seeds, e.g. for a theme editor to start from */
export const defaultSeeds = seedTokens;
