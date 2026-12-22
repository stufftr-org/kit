/**
 * @stufftr/plugin-spec/web - Defines <str-spec-input> and <str-spec-view> and registers the `spec`
 * field with them, its issues read with the dashboard composer's texts
 */

import { registerField } from '@stufftr/plugins/fields';
import { DEFAULT_DASHBOARD_COMPOSER_MESSAGES } from '@stufftr/web/dashboard-composer-messages';
import { specCheck, specPlugin } from './core';
import './web/specField';

registerField({
  ...specPlugin,
  check: specCheck(DEFAULT_DASHBOARD_COMPOSER_MESSAGES.issue),
  inputTagName: 'str-spec-input',
  viewTagName: 'str-spec-view',
});

export { specPlugin } from './core';
export { StrSpecInput, StrSpecView } from './web/specField';
export { DEFAULT_SPEC_MESSAGES, type SpecMessages } from './web/specMessages';
export { specTreeItems } from './web/specTree';
