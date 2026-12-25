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
    /*
     * Chosen entries, the calendar's header and its chosen day on our container colors: the
     * library's secondary shades come out pure white in dark and grey in light (#691, round 7)
     */
    .ignite {
      --str-chosen: var(--str-color-secondary-container);
      --str-on-chosen: var(--str-color-on-secondary-container);
      --str-chosen-active: color-mix(in srgb, var(--str-on-chosen) 12%, var(--str-chosen));
      --ig-drop-down-selected-item-background: var(--str-chosen);
      --ig-drop-down-selected-item-text-color: var(--str-on-chosen);
      --ig-drop-down-selected-item-icon-color: var(--str-on-chosen);
      --ig-drop-down-selected-hover-item-background: var(--str-chosen-active);
      --ig-drop-down-selected-hover-item-text-color: var(--str-on-chosen);
      --ig-drop-down-selected-hover-item-icon-color: var(--str-on-chosen);
      --ig-drop-down-selected-focus-item-background: var(--str-chosen-active);
      --ig-drop-down-selected-focus-item-text-color: var(--str-on-chosen);
      --ig-calendar-header-background: var(--str-chosen);
      --ig-calendar-header-foreground: var(--str-on-chosen);
      --ig-calendar-date-selected-background: var(--str-chosen);
      --ig-calendar-date-selected-foreground: var(--str-on-chosen);
      --ig-calendar-date-selected-current-background: var(--str-chosen);
      --ig-calendar-date-selected-current-foreground: var(--str-on-chosen);
      --ig-calendar-date-selected-hover-background: var(--str-chosen-active);
      --ig-calendar-date-selected-hover-foreground: var(--str-on-chosen);
      --ig-calendar-date-selected-focus-background: var(--str-chosen-active);
      --ig-calendar-date-selected-focus-foreground: var(--str-on-chosen);
      --ig-calendar-date-selected-current-hover-background: var(--str-chosen-active);
      --ig-calendar-date-selected-current-hover-foreground: var(--str-on-chosen);
      --ig-calendar-date-selected-current-focus-background: var(--str-chosen-active);
      --ig-calendar-date-selected-current-focus-foreground: var(--str-on-chosen);
      --ig-calendar-ym-selected-background: var(--str-chosen);
      --ig-calendar-ym-selected-foreground: var(--str-on-chosen);
      --ig-calendar-ym-selected-current-background: var(--str-chosen);
      --ig-calendar-ym-selected-current-foreground: var(--str-on-chosen);
      --ig-calendar-ym-selected-current-hover-background: var(--str-chosen-active);
      --ig-calendar-ym-selected-current-hover-foreground: var(--str-on-chosen);
    }
    /* Material 3 (our reference) doesn't write buttons and tabs in capitals */
    .ignite.material {
      --ig-button-text-transform: none;
      --ig-button-letter-spacing: 0.01em;
    }
  `,
];
