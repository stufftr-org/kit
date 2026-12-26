/**
 * @stufftr/plugin-hashtag/web
 *
 * Importing this module:
 * 1. Defines <str-hashtag-input> and <str-hashtag-view> custom elements
 * 2. Registers the hashtag plugin (with tag names)
 *    with `registerField` of `@stufftr/plugins/fields`
 *
 * Usage:
 *   import '@stufftr/plugin-hashtag/web';
 *   // Now hashtag plugin is available in composer/view automatically
 */

import { registerAction } from '@stufftr/plugins/actions';
import { hashtagActions, hashtagPlugin } from './core';

// Import web components (side-effect: defines custom elements)
import './web/input';
import './web/view';
import { registerField } from '@stufftr/plugins/fields';

// Register the plugin with its web component tag names
registerField({
  ...hashtagPlugin,
  inputTagName: 'str-hashtag-input',
  viewTagName: 'str-hashtag-view',
});

for (const action of hashtagActions) registerAction(action);

// Re-export components for direct usage
export { StrHashtagInput } from './web/input';
export { StrHashtagView } from './web/view';
export { hashtagPlugin } from './core';
