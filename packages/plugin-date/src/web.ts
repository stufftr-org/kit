/**
 * @stufftr/plugin-date/web
 *
 * Importing this module:
 * 1. Defines <str-date-input> and <str-date-view> custom elements
 * 2. Registers the date plugin (with tag names)
 *    with `registerField` of `@stufftr/plugins/fields`
 *
 * Usage:
 *   import '@stufftr/plugin-date/web';
 *   // Now the date plugin is available in composer/view automatically
 */

import { dateActions, datePlugin } from './core';

// Import web components (side-effect: defines custom elements)
import './web/dateInput';
import './web/dateView';
import { registerAction } from '@stufftr/plugins/actions';
import { registerField } from '@stufftr/plugins/fields';

// Register the plugin with its web component tag names
registerField({
  ...datePlugin,
  inputTagName: 'str-date-input',
  viewTagName: 'str-date-view',
});

for (const action of dateActions) registerAction(action);

// Re-export components for direct usage
export { StrDateInput } from './web/dateInput';
export { StrDateView } from './web/dateView';
export { DEFAULT_DATE_MESSAGES, type DateMessages } from './web/dateMessages';
export { datePlugin } from './core';
