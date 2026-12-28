/**
 * The publish format picker of a `StrPost` with more than one format to pick: by Publish, or at
 * the field whose input depends on the format (`formatPicker`, e.g. a date: all-day or timed; #746)
 */

import { nothing } from 'lit';
import { renderFormatChoice, renderPublishFormatPicker } from '../composerFormatPicker';
import { formatPickerField, pickableFormats, postFormat } from './postFormat';
import { postsAround } from './postsAround';

interface PickingPost extends Element {
  publishFormats?: unknown[];
  format?: string;
  requestUpdate(): void;
}

const pick = (post: PickingPost) => (id: string) => {
  post.format = id;
  post.requestUpdate();
};

/** By Publish, on the format the post is written in (`postFormat`), unless a field shows it */
export function renderFormatPicker(post: PickingPost, messages: { publishAs: string }) {
  const formats = pickableFormats(post);
  if (formats.length === 0 || formatPickerField(post)) return nothing;
  return renderPublishFormatPicker(
    formats,
    postFormat(post) ?? '',
    false,
    pick(post),
    messages.publishAs
  );
}

/** At the field with this id, when it is the one that shows the picker of its post */
export function renderFieldFormatPicker(frame: Element, fieldId: string) {
  const post = postsAround<PickingPost & { _m?: { publishAs: string } }>(frame)[0];
  const formats = post ? pickableFormats(post) : [];
  if (!post || formats.length === 0 || formatPickerField(post) !== fieldId) return nothing;
  return renderFormatChoice(formats, postFormat(post) ?? '', pick(post), post._m?.publishAs ?? '');
}
