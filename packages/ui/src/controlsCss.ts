/**
 * @stufftr/ui - Buttons and form controls as CSS: `str-button`, `str-icon-button`, `str-icon`,
 * `str-field` with its label, hint and error, `str-input`, `str-checkbox`; part of the primitives
 * (`primitivesCss`)
 */

import { strClass } from './names';

const c = strClass;

export const controlRules = (): string => `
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
/* A key: hidden without type="password", which browsers offer to save as a login */
.${c.input}.str-secret:not(:placeholder-shown) {
  -webkit-text-security: disc;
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
}`;
