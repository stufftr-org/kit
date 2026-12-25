/**
 * @stufftr/plugin-spec/web - Defines <str-spec-input> and <str-spec-view> and registers the `spec`
 * field with them, its issues read with `@stufftr/web`'s manifest texts
 */

import { registerField } from '@stufftr/plugins/fields';
import { DEFAULT_MANIFEST_MESSAGES } from '@stufftr/web/manifest-messages';
import { specCheck, specPlugin } from './core';
import './web/specField';

registerField({
  ...specPlugin,
  check: specCheck(DEFAULT_MANIFEST_MESSAGES.issue),
  inputTagName: 'str-spec-input',
  viewTagName: 'str-spec-view',
});

export { specPlugin } from './core';
export { StrSpecInput, StrSpecView } from './web/specField';
export { DEFAULT_SPEC_MESSAGES, type SpecMessages } from './web/specMessages';
export { specTreeItems } from './web/specTree';
