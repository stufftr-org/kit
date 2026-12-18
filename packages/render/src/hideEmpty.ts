/**
 * @stufftr/render - Empty fields in view mode (#698, Q13): while a `StrPost`'s `hideEmpty` is on
 * (the default), a field without a value isn't drawn when the post is viewed. A manifest's `StrPost`
 * or the host (the element's property) sets `hideEmpty: false` to show every field.
 */

import type { RenderMode } from './components';

/** Whether a value counts as empty: none, `''` or `[]` */
export const isEmptyValue = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  value === '' ||
  (Array.isArray(value) && value.length === 0);

/**
 * Whether a field is left out: in view mode, empty, and no post around it (the manifest's or the
 * host's) turned `hideEmpty` off
 */
export const hidesEmptyField = (
  mode: RenderMode,
  value: unknown,
  hideEmpty: readonly (boolean | undefined)[]
): boolean => mode === 'view' && isEmptyValue(value) && hideEmpty.every((on) => on !== false);
