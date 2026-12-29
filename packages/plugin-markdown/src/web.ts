/**
 * @stufftr/plugin-markdown/web
 *
 * Importing this module:
 * 1. Defines <str-markdown-input>, <str-markdown-wysiwyg>, <str-markdown-live>, <str-markdown-toolbar>
 *    and <str-markdown-view>
 * 2. Registers the markdown plugin (with tag names)
 *    with `registerField` of `@stufftr/plugins/fields`
 *
 * Usage:
 *   import '@stufftr/plugin-markdown/web';
 *   // Now markdown plugin is available in composer/view automatically
 */

import { markdownPlugin } from './core';

// Import web components (side-effect: defines custom elements)
import './web/input';
import './web/live';
import './web/toolbar';
import './web/view';
import './web/wysiwyg';
import { registerField } from '@stufftr/plugins/fields';

// Register the plugin with its web component tag names
registerField({
  ...markdownPlugin,
  inputTagName: 'str-markdown-input',
  viewTagName: 'str-markdown-view',
});

// Re-export components for direct usage
export { StrMarkdownInput } from './web/input';
export {
  DEFAULT_MARKDOWN_INPUT_MESSAGES,
  type MarkdownInputMessages,
} from './web/inputMessages';
export { StrMarkdownLive } from './web/live';
export { StrMarkdownToolbar } from './web/toolbar';
export { StrMarkdownView } from './web/view';
export { StrMarkdownWysiwyg } from './web/wysiwyg';
export {
  DEFAULT_MARKDOWN_WYSIWYG_MESSAGES,
  type MarkdownWysiwygMessages,
} from './web/wysiwygMessages';
export { markdownPlugin } from './core';
