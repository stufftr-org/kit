/**
 * The parts of a composed `StrPost` (#698, Q14): the publish format
 * picker of its post type's `StrPost` (when it has more than one format to pick), and the reply
 * context (the `reply` part, shown whenever `replyTo` is set) above the post type it draws
 * (`renderTypePart`)
 */

import { updateReplyTargetValue } from '@stufftr/posts';
import { html, nothing } from 'lit';
import { renderPublishFormatPicker } from '../composerFormatPicker';
import { renderReplyTargetPanel } from '../composerReply';
import type { StrPost } from './postElement';
import { pickableFormats, postFormat } from './postFormat';
import { postHiddenParts } from './postHidden';
import type { PostMessages } from './postMessages';
import { typeNote } from './postPagePart';
import type { PostReplyTo } from './postSettings';
import { linkRelaysPart } from './renderRelays';

interface PickingPost extends Element {
  publishFormats?: unknown[];
  format?: string;
}

/** The format picker by Publish, on the format the post is written in (`postFormat`) */
export function renderFormatPicker(post: PickingPost, messages: PostMessages) {
  const formats = pickableFormats(post);
  if (formats.length === 0) return nothing;
  return renderPublishFormatPicker(
    formats,
    postFormat(post) ?? '',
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
function renderReplyPart(post: ReplyingPost, messages: PostMessages) {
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

/** The post type a `StrPost` draws itself: composed, edited, or shown without a card */
export function renderTypePart(post: StrPost) {
  if (post._typeError)
    return html`<p class="str-message str-error" part="error">${post._typeError}</p>
      ${linkRelaysPart(post, [post._typeMissing], () => {
        post._loadedType = undefined;
        void post._loadType();
      })}`;
  if (!post._type) return html`<p class="str-hint">${post._m.loading}</p>`;
  return html`${typeNote(post, post._typeMissing)}${renderReplyPart(post, post._m)}<str-render
      .spec=${post._type.spec}
      .post=${post._type.post}
      .output=${post._type.output}
      .host=${post._typeHost}
      .manifestRelays=${post.manifestRelays}
      .state=${post._typeState}
    ></str-render>`;
}
