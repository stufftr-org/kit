/**
 * @stufftr/plugin-media/web
 *
 * Importing this module:
 * 1. Defines <str-media-input> and <str-media-view> custom elements
 * 2. Registers the media plugin (with tag names) and its field actions (paste, drop, toolbar)
 *
 * Usage:
 *   import '@stufftr/plugin-media/web';
 *   // Now media plugin is available in composer/view automatically
 */

import { registerOutboxJobs } from '@stufftr/local/browser';
import { mediaActions, mediaPlugin } from './core';

// Import web components (side-effect: defines custom elements)
import './web/input';
import './web/view';
import './web/gallery';
import './web/inText';
import { uploadPrepared } from './browser/uploadLater';

// The outbox uploads files prepared to upload later (`prepareUploadLater`)
registerOutboxJobs({ upload: uploadPrepared });

import { mediaTextActions } from './browser/textActions';
import { registerAction } from '@stufftr/plugins/actions';
import { registerField } from '@stufftr/plugins/fields';

// Register the plugin with its web component tag names, and its field actions
registerField({
  ...mediaPlugin,
  inputTagName: 'str-media-input',
  viewTagName: 'str-media-view',
});
for (const action of [...mediaActions, ...mediaTextActions]) registerAction(action);
registerAction({
  id: 'media-in-text',
  label: 'Photos and videos in the text',
  field: 'media',
  place: 'field-below',
  tagName: 'str-media-in-text',
});

// Re-export components for direct usage
export { StrMediaInput } from './web/input';
export { StrMediaView } from './web/view';
export { type MediaGalleryConfig, StrMediaGallery } from './web/gallery';
export {
  DEFAULT_MEDIA_GALLERY_MESSAGES,
  type MediaGalleryMessages,
} from './web/galleryMessages';
export { mediaPlugin } from './core';

export {
  chooseLabel,
  DEFAULT_MEDIA_MESSAGES,
  type MediaMessages,
  setMediaMessages,
} from './mediaMessages';
