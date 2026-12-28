/**
 * @stufftr/ui - CSS custom properties generated from the token data
 *
 * Everything sits in the cascade layer `str.tokens`, so a page's own (unlayered) rules always
 * win, wherever they are loaded:
 *
 * - `:root` holds the light values and every derived token;
 * - `.dark` (on any ancestor, as before) swaps the color values and re-derives the colors;
 * - `.str-theme` re-derives everything, for a part of the page with its own base values.
 */

import {
  contrastCss,
  contrastValue,
  grayCss,
  grayLightness,
  paletteName,
  seedNames,
  seedTokens,
  shadeCss,
} from './palette';
import {
  accentRoles,
  baseColorRoles,
  type ColorMode,
  type ColorSource,
  colorSources,
  containerMix,
  elevationCss,
  motionTokens,
  radiusScale,
  radiusSteps,
  shapeTokens,
  spaceScale,
  statusColors,
  tokenName,
  tokenVar,
  typeScale,
  typeSteps,
  typeTokens,
} from './tokens';

/** Name of the cascade layer the tokens and primitives live in */
export const tokenLayer = 'str.tokens';

export type Declarations = ReadonlyArray<readonly [string, string]>;

export const cssBlock = (selector: string, declarations: Declarations): string =>
  `${selector} {\n${declarations.map(([name, value]) => `  ${name}: ${value};`).join('\n')}\n}`;

/** A role's value in the stylesheet: from the palette, so it follows the seeds */
const sourceCss = (source: ColorSource): string => {
  if ('seed' in source) {
    return source.seed === 'tertiary'
      ? 'var(--str-seed-tertiary)'
      : `var(${paletteName(source.seed, '500')})`;
  }
  if ('on' in source) return contrastCss(`--str-color-${source.on}`);
  if ('surface' in source) return shadeCss('surface', source.surface);
  if ('neutral' in source) {
    const gray = `var(${paletteName('gray', '900')})`;
    return source.neutral === 100
      ? gray
      : `color-mix(in srgb, ${gray} ${source.neutral}%, var(${paletteName('surface', '500')}))`;
  }
  return 'status' in source
    ? `var(${paletteName(statusColors[source.status], '500')})`
    : source.value;
};

/** The theme's inputs per mode: which one it is, the seeds and the fixed status colors */
export const seedDeclarations = (mode: ColorMode): Declarations => [
  ['--str-mode', mode],
  ...seedNames.map((name) => [`--str-seed-${name}`, seedTokens[mode][name]] as const),
];

/** The palette and the color roles, computed from the seeds where they are declared */
export const colorDeclarations = (mode: ColorMode): Declarations => [
  ['--str-contrast', contrastValue],
  ...(['primary', 'secondary', 'surface', 'gray'] as const).map(
    (name) => [paletteName(name, '500'), `var(--str-seed-${name})`] as const
  ),
  ...Object.keys(grayLightness[mode]).map(
    (shade) => [paletteName('gray', shade), grayCss(mode, shade)] as const
  ),
  ...Object.values(colorSources[mode]).flatMap((source) =>
    'status' in source
      ? [[paletteName(statusColors[source.status], '500'), source.value] as const]
      : []
  ),
  ...baseColorRoles.map(
    (role) => [tokenName('color', role), sourceCss(colorSources[mode][role])] as const
  ),
  ...(['1', '2', '3'] as const).map(
    (level) => [tokenName('elevation', level), elevationCss(mode, level)] as const
  ),
  ['--str-mix-container', `${containerMix[mode].container}%`],
  ['--str-mix-on-container', `${containerMix[mode].onContainer}%`],
];

const inputDeclarations: Declarations = [
  [tokenName('radius', 'full'), '9999px'],
  ['--str-design', 'material'],
  ...Object.entries(typeTokens).map(([name, value]) => [`--str-${name}`, value] as const),
  ...Object.entries(shapeTokens).map(([name, value]) => [`--str-${name}`, value] as const),
  ...Object.entries(motionTokens).map(
    ([name, value]) => [tokenName('motion', name), value] as const
  ),
];

/** Colors computed from the base colors: containers and the focus ring */
export const derivedColorDeclarations: Declarations = [
  ...accentRoles.flatMap((role) => [
    [
      tokenName('color', `${role}-container`),
      `color-mix(in srgb, ${tokenVar('color', role)} var(--str-mix-container), ${tokenVar('color', 'surface')})`,
    ] as const,
    [
      tokenName('color', `on-${role}-container`),
      `color-mix(in srgb, ${tokenVar('color', role)} var(--str-mix-on-container), ${tokenVar('color', 'on-surface')})`,
    ] as const,
  ]),
  [
    '--str-focus-ring',
    `0 0 0 3px color-mix(in srgb, ${tokenVar('color', 'primary')} 35%, transparent)`,
  ],
  // Inside the edge: for rows beside each other, or at the edge of what scrolls
  ['--str-focus-ring-inset', 'inset var(--str-focus-ring)'],
];

/** Sizes computed from the base size, radius and space */
export const derivedSizeDeclarations: Declarations = [
  ...typeSteps.map(
    (step) => [`--str-text-${step}`, `calc(var(--str-font-size) * ${typeScale[step]})`] as const
  ),
  ...radiusSteps.map(
    (step) => [tokenName('radius', step), `calc(var(--str-radius) * ${radiusScale[step]})`] as const
  ),
  ...Object.entries(spaceScale).map(
    ([step, factor]) => [tokenName('space', step), `calc(var(--str-space) * ${factor})`] as const
  ),
];

/** The token stylesheet (without the layer wrapper) */
export const tokenRules = (): string =>
  [
    cssBlock(':root', [
      ...seedDeclarations('light'),
      ...colorDeclarations('light'),
      ...inputDeclarations,
      ...derivedColorDeclarations,
      ...derivedSizeDeclarations,
    ]),
    cssBlock('.dark', [
      ['color-scheme', 'dark'],
      ...seedDeclarations('dark'),
      ...colorDeclarations('dark'),
      ...derivedColorDeclarations,
    ]),
    cssBlock('.str-theme', [...derivedColorDeclarations, ...derivedSizeDeclarations]),
  ].join('\n\n');

/** The token stylesheet in its cascade layer, ready for a `<style>` element or a `.css` file */
export const tokensCss = (): string => `@layer ${tokenLayer} {\n${tokenRules()}\n}\n`;
