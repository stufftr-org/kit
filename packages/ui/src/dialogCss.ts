/**
 * @stufftr/ui - The dialog primitives as CSS (`str-dialog` and its header, title, body and
 * actions); part of the primitives (`primitivesCss`).
 */

import { strClass } from './names';

const c = strClass;

export const dialogRules = (): string => `
.${c.dialog} {
  width: min(36rem, calc(100vw - 2 * var(--str-space-4)));
  max-height: calc(100vh - 2 * var(--str-space-8));
  padding: 0;
  border: 0;
  border-radius: var(--str-radius-lg);
  background: var(--str-color-surface-container-high);
  color: var(--str-color-on-surface);
  box-shadow: var(--str-elevation-3);
  font-family: var(--str-font-family);
  font-size: var(--str-text-md);
}
.${c.dialog}::backdrop {
  background: color-mix(in srgb, var(--str-color-scrim) 40%, transparent);
}
.${c.dialogHeader} {
  display: flex;
  align-items: center;
  gap: var(--str-space-2);
  padding: var(--str-space-4) var(--str-space-4) var(--str-space-2) var(--str-space-6);
}
.${c.dialogTitle} {
  flex: 1;
  margin: 0;
  font-size: var(--str-text-xl);
  font-weight: 500;
}
.${c.dialogBody} {
  padding: var(--str-space-2) var(--str-space-6);
  overflow: auto;
}
.${c.dialogActions} {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--str-space-2);
  padding: var(--str-space-4) var(--str-space-6) var(--str-space-5);
}
/* A long text, e.g. in a typewriter font on a phone, takes two lines instead of leaving the dialog */
.${c.dialogActions} > .${c.button} {
  max-width: 100%;
  padding-block: var(--str-space-2);
  white-space: normal;
  overflow-wrap: anywhere;
}
/* Their content isn't part of the page, also before the component has loaded */
:is(str-dialog, str-dialog-button):not(:defined) {
  display: none;
}
`;
