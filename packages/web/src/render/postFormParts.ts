/**
 * The parts of a composed `StrPost` moved from <str-post-composer> (#698, Q14): the publish format
 * picker of its post type's `StrPost` (when it has more than one format to pick), and the reply
 * context panel (`show-reply-target`, `editable-reply-target`) above the post type it draws
 */

import type { NostrPostManifest, PublishFormat } from '@stufftr/manifest/types';
import { type ReplyTarget, updateReplyTargetValue } from '@stufftr/posts';
import { nothing } from 'lit';
import { initialPublishFormatId, renderPublishFormatPicker } from '../composerFormatPicker';
import { renderReplyTargetPanel } from '../composerReply';
import { postHiddenParts } from './postHidden';
import type { PostMessages } from './postMessages';
import { postPublishing } from './postSettings';

interface PickingPost extends Element {
  publishFormats?: unknown[];
  format?: string;
}

/** The format picker by Publish: the post's format, else the one set around it, else its default */
export function renderFormatPicker(post: PickingPost, messages: PostMessages) {
  const formats = (post.publishFormats ?? []) as PublishFormat[];
  const selectable = formats.filter((format) => format.userSelectable !== false);
  if (selectable.length <= 1 || postHiddenParts(post).has('format')) return nothing;
  const manifest = { publishFormats: formats } as NostrPostManifest;
  const selected = initialPublishFormatId(manifest, postPublishing(post)?.format, false);
  return renderPublishFormatPicker(
    selectable,
    selected,
    false,
    (id) => {
      post.format = id;
      (post as PickingPost & { requestUpdate(): void }).requestUpdate();
    },
    messages.publishAs
  );
}

interface ReplyingPost {
  showReplyTarget: boolean;
  editableReplyTarget: boolean;
  replyTo?: ReplyTarget;
}

/** The reply context panel, when the post shows it; an edit replaces its `replyTo` */
export function renderReplyPart(post: ReplyingPost, messages: PostMessages) {
  if (!post.showReplyTarget && !post.editableReplyTarget) return nothing;
  return renderReplyTargetPanel({
    target: post.replyTo ?? {},
    readonly: !post.editableReplyTarget,
    messages: messages.replyTarget,
    onUpdate: (field, value) => {
      post.replyTo = { ...post.replyTo, [field]: updateReplyTargetValue(value) };
    },
  });
}
