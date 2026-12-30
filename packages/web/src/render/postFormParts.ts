/**
 * The post type a composed `StrPost` draws (`renderTypePart`; #698, Q14), under the reply context
 * (the `reply` part, shown whenever `replyTo` is set)
 */

import { updateReplyTargetValue } from '@stufftr/posts';
import { html, nothing } from 'lit';
import { renderReplyTargetPanel } from '../composerReply';
import type { StrPost } from './postElement';
import { postHiddenParts } from './postHidden';
import type { PostMessages } from './postMessages';
import { typeNote } from './postPagePart';
import type { PostReplyTo } from './postSettings';
import { linkRelaysPart } from './renderRelays';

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
  // Without what its parent gives, a required field may be missing: shown, but not filled in
  const parent = post.mode === 'view' ? undefined : post._typeParent;
  const problem = parent ? post._m.parentNotFound(parent) : post._typeError;
  if (problem) {
    const again = () => {
      post._loadedType = undefined;
      void post._loadType();
    };
    return html`<p class="str-message str-error" part="error">${problem}</p>
      <button type="button" class="str-button str-tonal" part="button" @click=${again}>
        ${post._m.retry}
      </button>
      ${linkRelaysPart(post, [parent ?? post._typeMissing], again)}`;
  }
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
