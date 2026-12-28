/**
 * @stufftr/plugin-media/browser - A media field's actions on the text it is attached to (#598)
 *
 * A pasted photo, dropped photos and videos, and the toolbar's "Add media" button upload the
 * files and put their links into the text (`uploadIntoContent`); the quality choice is remembered.
 */

import type { TextEventAction, ToolbarAction } from '@stufftr/plugins/actions';
import type { FieldAction, PostField } from '@stufftr/plugins/types';
import {
  isMediaQuality,
  MEDIA_QUALITIES,
  MEDIA_QUALITY_PRESETS,
  type MediaPluginConfig,
} from '../core';
import { chooseLabel, mediaMessages } from '../mediaMessages';
import { rememberQuality } from './compress';
import { handleMediaDrop, handleMediaPaste, uploadIntoContent, uploadQuality } from './upload';

const isMediaFile = (file: File) => /^(image|video)\//.test(file.type);

/** The quality choice in the button's panel; none with `qualityChoice: false` */
const qualitySetting = (config: MediaPluginConfig): FieldAction['setting'] => {
  if (config.qualityChoice === false) return undefined;
  const m = mediaMessages();
  return {
    label: m.quality,
    options: MEDIA_QUALITIES.map((value) => ({
      value,
      label: m.qualityLevels[value],
      description: m.qualityDescription(value, MEDIA_QUALITY_PRESETS[value]?.maxSide),
    })),
    value: uploadQuality(config),
    onChange: (value) => {
      if (isMediaQuality(value)) rememberQuality(value);
    },
    hint: config.keepMetadata ? m.qualityHintKeepsMetadata : m.qualityHint,
  };
};

/** "Add media": pick files (or drop them on its panel), upload them into the text */
function uploadButton(field: PostField): FieldAction {
  const config = (field.input as MediaPluginConfig | undefined) ?? {};
  const m = mediaMessages();
  return {
    id: 'media-upload',
    icon: 'image',
    label: m.addMedia,
    // With the quality choice the button opens a panel: choose or drop files, pick quality
    runLabel: chooseLabel(config.accept, m),
    dropLabel: m.dropMedia,
    onDropFiles: (
      files,
      { targetField, formData, getFormData, onUpdateField, uploadLater, encryptFiles, drafts }
    ) =>
      uploadIntoContent(files.filter(isMediaFile), targetField, {
        formData,
        getFormData,
        onUpdateField,
        attachedField: field,
        uploadLater,
        encryptFiles,
        drafts,
      }),
    setting: qualitySetting(config),
    uploadLater: { label: m.uploadLater, hint: m.uploadLaterHint },
    ...(config.uploadLater === false
      ? {}
      : { encryptFiles: { label: m.encryptFiles, hint: m.encryptFilesHint } }),
    onClick: ({
      targetField,
      formData,
      getFormData,
      onUpdateField,
      uploadLater,
      encryptFiles,
      drafts,
    }) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = config.accept?.join(',') ?? 'image/*,video/*';
      input.multiple = true;
      input.onchange = () => {
        const files = Array.from(input.files ?? []);
        if (!files.length) return;
        void uploadIntoContent(files, targetField, {
          formData,
          getFormData,
          onUpdateField,
          attachedField: field,
          uploadLater,
          encryptFiles,
          drafts,
        });
      };
      input.click();
    },
  };
}

export const mediaTextActions: [TextEventAction, TextEventAction, ToolbarAction] = [
  {
    id: 'media-paste',
    label: 'Upload a pasted photo',
    field: 'media',
    trigger: 'paste',
    run: ({ event, text, ...ctx }) => handleMediaPaste(event as ClipboardEvent, text, ctx),
  },
  {
    id: 'media-drop',
    label: 'Upload dropped files',
    field: 'media',
    trigger: 'drop',
    run: ({ event, text, ...ctx }) => handleMediaDrop(event as DragEvent, text, ctx),
  },
  {
    id: 'media-toolbar',
    label: 'Add media',
    field: 'media',
    place: 'field-toolbar',
    buttons: (field) => [uploadButton(field)],
  },
];
