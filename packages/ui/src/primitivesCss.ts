/**
 * @stufftr/ui - Shared primitives as CSS
 *
 * One source for both uses: components add it to their shadow DOM (`strPrimitives` in `/web`),
 * apps and plain HTML load it globally (`ui.css`, or `primitivesCss()` in a `<style>`).
 * Only `str-` classes are styled, never bare elements, and everything sits in the cascade layer
 * `str.primitives`, so a component's or page's own rules always win.
 *
 * Modifiers are extra classes: `str-button str-filled`, `str-message str-error`, `str-badge str-success`.
 */

import { cardRules } from './cardCss';
import { dialogRules } from './dialogCss';
import { strClass } from './names';
import { snackbarRules } from './snackbarCss';

/** Name of the cascade layer the primitives live in */
export const primitivesLayer = 'str.primitives';

const c = strClass;

const tones = ['primary', 'error', 'success', 'warning', 'info', 'tertiary'] as const;

const toneRules = (selector: string): string =>
  tones
    .map(
      (tone) => `${selector}.str-${tone} {
  background: var(--str-color-${tone}-container);
  color: var(--str-color-on-${tone}-container);
  border-color: color-mix(in srgb, var(--str-color-${tone}) 35%, transparent);
}`
    )
    .join('\n');

const rules = `
[class^='str-'],
[class*=' str-'] {
  box-sizing: border-box;
}
.${c.app} {
  background: var(--str-color-surface);
  color: var(--str-color-on-surface);
  font-family: var(--str-font-family);
  font-size: var(--str-text-md);
  line-height: var(--str-line-height);
}
.${c.headline} {
  margin: 0;
  font-size: var(--str-text-2xl);
  font-weight: 400;
  line-height: 1.25;
}
.${c.title} {
  margin: 0;
  font-size: var(--str-text-lg);
  font-weight: 500;
  line-height: 1.35;
}
.${c.button} {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--str-space-2);
  min-height: 2.5em;
  padding: 0 var(--str-space-4);
  border: 1px solid var(--str-color-outline-variant);
  border-radius: var(--str-radius-full);
  background: transparent;
  color: var(--str-color-primary);
  font: inherit;
  font-size: var(--str-text-md);
  font-weight: 500;
  line-height: 1.2;
  letter-spacing: 0.01em;
  text-decoration: none;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background-color var(--str-motion-duration) var(--str-motion-easing),
    box-shadow var(--str-motion-duration) var(--str-motion-easing),
    border-color var(--str-motion-duration) var(--str-motion-easing);
}
.${c.button}:hover:not(:disabled) {
  background: color-mix(in srgb, currentColor 8%, transparent);
}
.${c.button}:focus-visible {
  outline: none;
  box-shadow: var(--str-focus-ring);
}
.${c.button}:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.${c.button}.str-filled {
  background: var(--str-color-primary);
  border-color: var(--str-color-primary);
  color: var(--str-color-on-primary);
}
.${c.button}.str-filled:hover:not(:disabled) {
  background: color-mix(in srgb, var(--str-color-on-primary) 10%, var(--str-color-primary));
  box-shadow: var(--str-elevation-1);
}
.${c.button}.str-tonal {
  background: var(--str-color-secondary-container);
  border-color: transparent;
  color: var(--str-color-on-secondary-container);
}
.${c.button}.str-tonal:hover:not(:disabled) {
  background: color-mix(in srgb, var(--str-color-on-secondary-container) 10%, var(--str-color-secondary-container));
}
.${c.button}.str-outlined {
  border-color: var(--str-color-outline);
}
.${c.button}.str-text {
  border-color: transparent;
  padding: 0 var(--str-space-3);
}
.${c.button}.str-danger {
  color: var(--str-color-error);
}
.${c.button}.str-danger.str-filled {
  background: var(--str-color-error);
  border-color: var(--str-color-error);
  color: var(--str-color-on-error);
}
.${c.button}.str-small {
  min-height: 2em;
  padding: 0 var(--str-space-3);
  font-size: var(--str-text-sm);
}
.${c.iconButton} {
  display: inline-grid;
  place-items: center;
  width: 2.25em;
  height: 2.25em;
  padding: 0;
  border: 0;
  border-radius: var(--str-radius-full);
  background: transparent;
  color: var(--str-color-on-surface-variant);
  font: inherit;
  font-size: var(--str-text-md);
  line-height: 1;
  cursor: pointer;
}
.${c.iconButton}:hover:not(:disabled) {
  background: color-mix(in srgb, currentColor 10%, transparent);
}
.${c.iconButton}:focus-visible {
  outline: none;
  box-shadow: var(--str-focus-ring);
}
.${c.iconButton}:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.${c.iconButton}.str-filled {
  background: var(--str-color-primary);
  color: var(--str-color-on-primary);
}
.${c.iconButton}.str-filled:hover:not(:disabled) {
  background: color-mix(in srgb, var(--str-color-on-primary) 8%, var(--str-color-primary));
}
.${c.icon} {
  width: 1.25em;
  height: 1.25em;
  flex: none;
  fill: currentColor;
}

.${c.field} {
  display: flex;
  flex-direction: column;
  gap: var(--str-space-1);
  min-width: 0;
}
.${c.label} {
  color: var(--str-color-on-surface);
  font-size: var(--str-text-sm);
  font-weight: 500;
}
.${c.label}.str-required::after {
  content: ' *';
  color: var(--str-color-error);
}
.${c.input} {
  width: 100%;
  min-height: 2.75em;
  padding: var(--str-space-2) var(--str-space-3);
  border: 1px solid var(--str-color-outline);
  border-radius: var(--str-radius-xs);
  background: var(--str-color-surface-container-lowest);
  color: var(--str-color-on-surface);
  font: inherit;
  font-size: var(--str-text-md);
  transition:
    border-color var(--str-motion-duration) var(--str-motion-easing),
    box-shadow var(--str-motion-duration) var(--str-motion-easing);
}
/* The browser's arrow sits against the border: one of ours, in the text color, inset like the text */
select.${c.input}:not([multiple]) {
  appearance: none;
  padding-inline-end: calc(var(--str-space-3) * 2 + 0.6em);
  background-image:
    linear-gradient(45deg, transparent 50%, currentColor 50%),
    linear-gradient(135deg, currentColor 50%, transparent 50%);
  background-position:
    calc(100% - var(--str-space-3) - 0.3em) 55%,
    calc(100% - var(--str-space-3)) 55%;
  background-size: 0.3em 0.3em;
  background-repeat: no-repeat;
}
textarea.${c.input} {
  min-height: 6em;
  resize: vertical;
  line-height: var(--str-line-height);
}
.${c.input}::placeholder {
  color: var(--str-color-on-surface-variant);
  opacity: 0.8;
}
.${c.input}:hover:not(:disabled):not(:focus) {
  border-color: var(--str-color-on-surface);
}
.${c.input}:focus {
  outline: none;
  border-color: var(--str-color-primary);
  box-shadow: inset 0 0 0 1px var(--str-color-primary);
}
.${c.input}:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
.${c.input}[aria-invalid='true'],
.${c.input}.str-invalid {
  border-color: var(--str-color-error);
}
.${c.hint} {
  color: var(--str-color-on-surface-variant);
  font-size: var(--str-text-sm);
}
.${c.fieldError} {
  color: var(--str-color-error);
  font-size: var(--str-text-sm);
}
.${c.checkbox} {
  display: inline-flex;
  align-items: center;
  gap: var(--str-space-2);
  color: var(--str-color-on-surface);
  font-size: var(--str-text-md);
  cursor: pointer;
}
/* The box: inside the label, or on its own with only an aria-label (chat's selection) */
.${c.checkbox} input,
input.${c.checkbox} {
  width: 1.15em;
  height: 1.15em;
  margin: 0;
  accent-color: var(--str-color-primary);
}

.${c.chip} {
  display: inline-flex;
  align-items: center;
  gap: var(--str-space-1);
  min-height: 2em;
  padding: 0 var(--str-space-3);
  border: 1px solid var(--str-color-outline-variant);
  border-radius: var(--str-radius-sm);
  background: transparent;
  color: var(--str-color-on-surface-variant);
  font: inherit;
  font-size: var(--str-text-sm);
  font-weight: 500;
  line-height: 1.2;
  text-decoration: none;
  white-space: nowrap;
}
button.${c.chip},
a.${c.chip} {
  cursor: pointer;
}
button.${c.chip}:hover,
a.${c.chip}:hover {
  background: color-mix(in srgb, currentColor 8%, transparent);
}
.${c.chip}:focus-visible {
  outline: none;
  box-shadow: var(--str-focus-ring);
}
.${c.chip}.str-selected,
.${c.chip}[aria-pressed='true'] {
  background: var(--str-color-secondary-container);
  border-color: transparent;
  color: var(--str-color-on-secondary-container);
}
.${c.badge} {
  display: inline-flex;
  align-items: center;
  gap: var(--str-space-1);
  padding: 0.1em 0.6em;
  border: 1px solid var(--str-color-outline-variant);
  border-radius: var(--str-radius-full);
  background: var(--str-color-surface-container-high);
  color: var(--str-color-on-surface-variant);
  font-size: var(--str-text-xs);
  font-weight: 500;
  line-height: 1.5;
  white-space: nowrap;
}
${toneRules(`.${c.badge}`)}

${cardRules()}
${snackbarRules()}
.${c.list} {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
}
.${c.listItem} {
  display: flex;
  align-items: center;
  gap: var(--str-space-3);
  min-height: 3em;
  padding: var(--str-space-2) var(--str-space-4);
  color: var(--str-color-on-surface);
  text-align: start;
}
.${c.listItem} + .${c.listItem} {
  border-top: 1px solid var(--str-color-outline-variant);
}
button.${c.listItem} {
  width: 100%;
  border: 0;
  background: transparent;
  font: inherit;
  cursor: pointer;
}
button.${c.listItem}:hover,
.${c.listItem}.str-active {
  background: color-mix(in srgb, var(--str-color-on-surface) 8%, transparent);
}
.${c.divider} {
  height: 0;
  margin: var(--str-space-2) 0;
  border: 0;
  border-top: 1px solid var(--str-color-outline-variant);
}
/* A code or JSON block, readable in both themes */
.${c.code} {
  margin: 0;
  padding: var(--str-space-3);
  overflow: auto;
  max-block-size: 24rem;
  background: var(--str-color-surface-container);
  color: var(--str-color-on-surface);
  border: 1px solid var(--str-color-outline-variant);
  border-radius: var(--str-radius-sm);
  font-family: var(--str-font-family-mono);
  font-size: var(--str-text-sm);
  line-height: 1.5;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

${dialogRules()}
.${c.menu} {
  display: flex;
  flex-direction: column;
  min-width: 12rem;
  padding: var(--str-space-2) 0;
  border-radius: var(--str-radius-xs);
  background: var(--str-color-surface-container);
  color: var(--str-color-on-surface);
  box-shadow: var(--str-elevation-2);
}
.${c.menuItem} {
  display: flex;
  align-items: center;
  gap: var(--str-space-3);
  min-height: 2.75em;
  padding: 0 var(--str-space-4);
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: var(--str-text-md);
  text-align: start;
  text-decoration: none;
  cursor: pointer;
}
.${c.menuItem}:hover,
.${c.menuItem}:focus-visible {
  outline: none;
  background: color-mix(in srgb, var(--str-color-on-surface) 8%, transparent);
}
.${c.menuItem}.str-danger {
  color: var(--str-color-error);
}
.${c.segmented} {
  display: inline-flex;
  align-self: flex-start;
  width: fit-content;
  max-inline-size: 100%;
  min-inline-size: 0;
  margin: 0;
  padding: 0;
  border: 1px solid var(--str-color-outline);
  border-radius: var(--str-radius-full);
  overflow: hidden;
}
.${c.segment} {
  /* In a narrow container the segments shrink, then cut their label, rather than overflow */
  flex: 0 1 auto;
  min-inline-size: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-height: 2.25em;
  padding: 0 var(--str-space-4);
  border: 0;
  background: transparent;
  color: var(--str-color-on-surface);
  font: inherit;
  font-size: var(--str-text-sm);
  font-weight: 500;
  cursor: pointer;
}
.${c.segment} + .${c.segment} {
  border-left: 1px solid var(--str-color-outline);
}
.${c.segment}:hover {
  background: color-mix(in srgb, var(--str-color-on-surface) 8%, transparent);
}
.${c.segment}[aria-pressed='true'],
.${c.segment}[aria-selected='true'],
.${c.segment}.str-selected {
  background: var(--str-color-secondary-container);
  color: var(--str-color-on-secondary-container);
}
.${c.tabs} {
  display: flex;
  gap: var(--str-space-1);
  border-bottom: 1px solid var(--str-color-outline-variant);
  overflow-x: auto;
}
.${c.tab} {
  padding: var(--str-space-3) var(--str-space-4);
  border: 0;
  border-bottom: 3px solid transparent;
  background: transparent;
  color: var(--str-color-on-surface-variant);
  font: inherit;
  font-size: var(--str-text-md);
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
}
.${c.tab}[aria-selected='true'],
.${c.tab}.str-selected {
  border-bottom-color: var(--str-color-primary);
  color: var(--str-color-primary);
}

.${c.message} {
  padding: var(--str-space-3) var(--str-space-4);
  border: 1px solid var(--str-color-outline-variant);
  border-radius: var(--str-radius-sm);
  background: var(--str-color-surface-container);
  color: var(--str-color-on-surface);
  font-size: var(--str-text-md);
  overflow-wrap: anywhere;
}
${toneRules(`.${c.message}`)}
.${c.empty},
.${c.loading} {
  padding: var(--str-space-8) var(--str-space-4);
  color: var(--str-color-on-surface-variant);
  text-align: center;
}
.${c.progress} {
  width: 100%;
  height: 4px;
  border: 0;
  border-radius: var(--str-radius-full);
  background: var(--str-color-secondary-container);
  accent-color: var(--str-color-primary);
  overflow: hidden;
  appearance: none;
}
.${c.progress}::-webkit-progress-bar {
  background: var(--str-color-secondary-container);
}
.${c.progress}::-webkit-progress-value {
  background: var(--str-color-primary);
}
.${c.progress}::-moz-progress-bar {
  background: var(--str-color-primary);
}
.${c.avatar} {
  display: inline-grid;
  flex: none;
  place-items: center;
  width: 2.5em;
  height: 2.5em;
  border-radius: var(--str-radius-full);
  background: var(--str-color-primary-container);
  color: var(--str-color-on-primary-container);
  font-weight: 500;
  object-fit: cover;
  overflow: hidden;
}
.${c.toolbar} {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--str-space-2);
}
.${c.spacer} {
  flex: 1;
}
@media (prefers-reduced-motion: reduce) {
  .${c.button}, .${c.iconButton}, .${c.input} {
    transition: none;
  }
}
`;

/** The primitives' rules (without the layer wrapper) */
export const primitiveRules = (): string => rules.trim();

/** The primitives in their cascade layer, for shadow DOM or a global stylesheet */
export const primitivesCss = (): string => `@layer ${primitivesLayer} {\n${primitiveRules()}\n}\n`;
