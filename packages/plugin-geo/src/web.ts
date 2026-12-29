/**
 * @stufftr/plugin-geo/web
 *
 * Importing this module:
 * 1. Defines <str-geo-input> and <str-geo-view> custom elements
 * 2. Registers the geo plugin (with tag names)
 *    with `registerField` of `@stufftr/plugins/fields`
 *
 * Usage:
 *   import '@stufftr/plugin-geo/web';
 *   // Now geo plugin is available in composer/view automatically
 */

import { geoPlugin } from './core';

// Import web components (side-effect: defines custom elements)
import './web/input';
import './web/view';
import { registerField } from '@stufftr/plugins/fields';

// Register the plugin with its web component tag names
registerField({
  ...geoPlugin,
  inputTagName: 'str-geo-input',
  viewTagName: 'str-geo-view',
});

// Re-export components for direct usage
export {
  DEFAULT_GEO_MESSAGES,
  DEFAULT_GEO_VIEW_MESSAGES,
  type GeoMessages,
  type GeoViewMessages,
} from './web/geoMessages';
export { StrGeoInput } from './web/input';
export { StrGeoView } from './web/view';
export { geoPlugin } from './core';
