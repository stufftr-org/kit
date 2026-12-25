/**
 * The parts of a composed `StrPost` (#698, Q14): the publish format
 * picker of its post type's `StrPost` (when it has more than one format to pick), and the reply
 * context (the `reply` part, shown whenever `replyTo` is set) above the post type it draws
 */

import { getSelectablePublishFormats } from '@stufftr/manifest/manifestMappings';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { updateReplyTargetValue } from '@stufftr/posts';
import { nothing } from 'lit';
import { initialPublishFormatId, renderPublishFormatPicker } from '../composerFormatPicker';
import { renderReplyTargetPanel } from '../composerReply';
import { postHiddenParts } from './postHidden';
import type { PostMessages } from './postMessages';
import { type PostReplyTo, postPublishing } from './postSettings';

interface PickingPost extends Element {
  publishFormats?: unknown[];
  format?: string;
}

/** The format picker by Publish: the post's format, else the one set around it, else its default */
export function renderFormatPicker(post: PickingPost, messages: PostMessages) {
  const manifest = { publishFormats: post.publishFormats ?? [] } as NostrPostManifest;
  const selectable = getSelectablePublishFormats(manifest);
  if (selectable.length <= 1 || postHiddenParts(post).has('format')) return nothing;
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

interface ReplyingPost extends Element {
  replyTo?: PostReplyTo;
  mode?: string;
}

/**
 * The reply context (the `reply` part, Q21 on #698): shown whenever `replyTo` is set, unless
 * `hideParts` has `reply`; with `replyTo.editable` the author edits it, which replaces `replyTo`.
 * Editable only while composing or editing: in view mode it isn't drawn.
 */
export function renderReplyPart(post: ReplyingPost, messages: PostMessages) {
  const replyTo = post.replyTo;
  if (!replyTo || postHiddenParts(post).has('reply')) return nothing;
  if (replyTo.editable && post.mode === 'view') return nothing;
  const { editable, ...target } = replyTo;
  return renderReplyTargetPanel({
    target,
    readonly: !editable,
    messages: messages.replyTarget,
    onUpdate: (field, value) => {
      post.replyTo = { ...replyTo, [field]: updateReplyTargetValue(value) };
    },
  });
}
