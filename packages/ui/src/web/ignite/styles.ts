/**
 * The library's theme from ours (#645): its palette starts from our color tokens, so a page that
 * sets a token or a seed styles both. Declared on the provider in each wrapper, where the shades
 * are computed from the colors that reach it.
 */

import { type CSSResult, css, unsafeCSS } from 'lit';
import {
  contrastCss,
  grayLightness,
  paletteName,
  type Shade,
  shadeCss,
  shadeFactors,
} from '../../palette';
import { systemStyles } from './systems';

/** The library's colors and the role each starts from */
const COLORS = {
  primary: 'primary',
  secondary: 'secondary',
  surface: 'surface',
  error: 'error',
  warn: 'warning',
  success: 'success',
  info: 'info',
} as const;

const shades = Object.keys(shadeFactors) as Shade[];

const paletteLines = Object.entries(COLORS).flatMap(([color, role]) => [
  `${paletteName(color, '500')}: var(--str-color-${role});`,
  `${paletteName(color, '500-contrast')}: var(--str-color-on-${role});`,
  ...shades.flatMap((shade) => [
    `${paletteName(color, shade)}: ${shadeCss(color, shade)};`,
    `${paletteName(color, `${shade}-contrast`)}: ${contrastCss(paletteName(color, shade))};`,
  ]),
]);

const grayLines = [...Object.keys(grayLightness.light), '500'].map(
  (shade) =>
    `${paletteName('gray', `${shade}-contrast`)}: ${contrastCss(paletteName('gray', shade))};`
);

const theme = unsafeCSS(`.ignite {
  ${[...paletteLines, ...grayLines].join('\n  ')}
  --ig-surface-base: var(--ig-surface-500);
  --ig-surface-base-contrast: var(--ig-surface-500-contrast);
  --ig-font-family: var(--str-font-family);
  --ig-elevation-factor: var(--str-elevation);
  --ig-radius-factor: var(--str-roundness);
  --ig-size: var(--str-size);
  --ig-spacing: var(--str-spacing, 1);
}`);

/** A wrapper's styles for the library element inside it; loaded with the library */
export const igniteStyles: readonly CSSResult[] = [
  systemStyles,
  theme,
  css`
    /* The tab bar lies on what it's in (a card, the page) */
    .ignite {
      --ig-tabs-header-background: transparent;
      --ig-tabs-item-background: transparent;
      --ig-tabs-item-active-background: transparent;
    }
    /* The chosen entry lies on the primary color itself: the text color that goes with it */
    .ignite.bootstrap {
      --ig-nav-drawer-item-active-text-color: var(--str-color-on-primary);
      --ig-nav-drawer-item-active-icon-color: var(--str-color-on-primary);
    }
    /* Material 3 (our reference) doesn't write buttons and tabs in capitals */
    .ignite.material {
      --ig-button-text-transform: none;
      --ig-button-letter-spacing: 0.01em;
    }
  `,
];
