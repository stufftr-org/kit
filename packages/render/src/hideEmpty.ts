/**
 * @stufftr/render - Fields left out in view mode: empty ones (#698, Q13), and those `hideFields` names (Q12).
 * Empty fields (Q13): while a `StrPost`'s `hideEmpty` is on
 * (the default), a field without a value isn't drawn when the post is viewed. A manifest's `StrPost`
 * or the host (the element's property) sets `hideEmpty: false` to show every field.
 */

import type { RenderMode } from './components';

/**
 * Whether a field's view is left out where its post is shown: in view mode, a post around it lists
 * it in `hideFields` (Q12 on #698). It is still published and still in the post's values
 */
export const hidesField = (
  mode: RenderMode,
  id: string,
  hideFields: readonly (readonly string[] | undefined)[]
): boolean => mode === 'view' && hideFields.some((ids) => ids?.includes(id) === true);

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
