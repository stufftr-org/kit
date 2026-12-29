/**
 * @stufftr/plugin-stars/web
 *
 * Importing this module:
 * 1. Defines <str-stars-input> and <str-stars-view> custom elements
 * 2. Registers the stars plugin (with tag names)
 *    with `registerField` of `@stufftr/plugins/fields`
 *
 * Usage:
 *   import '@stufftr/plugin-stars/web';
 *   // Now stars plugin is available in composer/view automatically
 */

import { starsPlugin } from './core';

// Import web components (side-effect: defines custom elements)
import './web/input';
import './web/view';
import { registerField } from '@stufftr/plugins/fields';

// Register the plugin with its web component tag names
registerField({
  ...starsPlugin,
  inputTagName: 'str-stars-input',
  viewTagName: 'str-stars-view',
});

// Re-export components for direct usage
export { StrStarsInput } from './web/input';
export { StrStarsView } from './web/view';
export { starsPlugin } from './core';
