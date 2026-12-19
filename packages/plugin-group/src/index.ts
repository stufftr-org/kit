/**
 * @stufftr/plugin-group - Core entrypoint: groups without a UI
 *
 * Import '@stufftr/plugin-group/web' for the input and the view.
 */
export { groupPlugin, groupResolveAction } from './core';
export { canAddRow, isRepeating, moved, newRow, shownRows, valueOfRows } from './rows';
