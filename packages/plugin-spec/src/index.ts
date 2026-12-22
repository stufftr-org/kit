/**
 * @stufftr/plugin-spec - Core entrypoint: a manifest's body as a field, without a UI
 *
 * Import '@stufftr/plugin-spec/web' for its input (the tree and the element's form) and its view.
 */
export {
  checkedSpec,
  emptyBody,
  fieldManifest,
  formOf,
  isBody,
  specCheck,
  specPlugin,
  splitIssues,
} from './core';
export { inlineTypeToPublish, migrated, stillOutdated } from './actions';
