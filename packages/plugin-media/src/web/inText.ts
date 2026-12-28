/**
 * <str-media-in-text>: under a text while it is written, the photos and videos linked in it, those
 * that upload later too, each with a button that takes it out of the text. Shown by the media
 * field attached to the text (`field-below`). Properties: `.text`, `.field`; fires `str-text`.
 */

import type { PostField } from '@stufftr/plugins/types';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { type MediaPluginConfig, mediaInText, withoutMedia } from '../core';
import { rememberMediaFile } from '../mediaFiles';
import { mediaMessages } from '../mediaMessages';
import { renderInputGallery } from './inputGallery';
import { mediaInputStyles } from './inputStyles';

@customElement('str-media-in-text')
export class StrMediaInText extends StrElement {
  static override styles = [...strStyles, mediaInputStyles];

  @property({ attribute: false }) text = '';
  @property({ attribute: false }) field?: PostField;

  override render() {
    const urls = mediaInText(this.text);
    if (urls.length === 0) return nothing;
    const config = this.field?.input as MediaPluginConfig | undefined;
    return renderInputGallery({
      urls,
      messages: mediaMessages(),
      alt: config?.alt === true,
      onRemove: (index) => {
        const detail = withoutMedia(this.text, urls[index] ?? '');
        this.dispatchEvent(new CustomEvent('str-text', { detail }));
      },
      onAlt: (url, alt) => rememberMediaFile({ url, alt }),
    });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-media-in-text': StrMediaInText;
  }
}
