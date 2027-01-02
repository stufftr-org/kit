/**
 * @stufftr/plugin-stars/web
 *
 * Importing this module:
 * 1. Defines <str-stars-input>, <str-stars-view> and <str-chapter-ratings-view> custom elements
 * 2. Registers the stars and chapter-ratings plugins (with tag names)
 *    with `registerField` of `@stufftr/plugins/fields`
 *
 * Usage:
 *   import '@stufftr/plugin-stars/web';
 *   // Now stars plugin is available in composer/view automatically
 */

import { registerAction } from '@stufftr/plugins/actions';
import { chapterActions, chapterRatingsPlugin } from './chapters';
import { starsPlugin } from './core';

// Import web components (side-effect: defines custom elements)
import './web/input';
import './web/view';
import './web/chapters';
import { registerField } from '@stufftr/plugins/fields';

// Register the plugin with its web component tag names
registerField({
  ...starsPlugin,
  inputTagName: 'str-stars-input',
  viewTagName: 'str-stars-view',
});

// The points of a text's chapters: read when it is published, listed under it while it is written
registerField({
  ...chapterRatingsPlugin,
  inputTagName: 'str-chapter-ratings-view',
  viewTagName: 'str-chapter-ratings-view',
});
for (const action of chapterActions) registerAction(action);
registerAction({
  id: 'chapter-ratings-in-text',
  label: 'The points in the text',
  field: 'chapter-ratings',
  place: 'field-below',
  tagName: 'str-chapter-ratings-view',
});

// Re-export components for direct usage
export { StrStarsInput } from './web/input';
export { StrStarsView } from './web/view';
export { StrChapterRatingsView } from './web/chapters';
export { starsPlugin } from './core';
