/**
 * The outbox in `StrPost`'s publish area (#698, Q14): "Publish at"
 * with `schedule` (a timed post waits in the outbox, `postPublisher`), "Save draft" with `drafts`
 * (the post's values saved in the browser outbox; `draftId` names the draft it replaces, removed
 * once the post is published). Both read from the `StrPost` and the posts around it, so an app sets
 * them on the `StrPost` that draws a post type.
 */

import { html, nothing, type TemplateResult } from 'lit';
import { removeDraft, renderComposerMenu, saveComposerDraft } from '../composerOutbox';
import { renderSendAt } from '../composerSubmit';
import { postHiddenParts } from './postHidden';
import type { PostMessages } from './postMessages';
import { drawingRender, postsAround, postValuesOf } from './postsAround';

/** What the outbox part reads and sets of a `StrPost` */
export interface OutboxPost extends HTMLElement {
  schedule: boolean;
  drafts: boolean;
  draftId?: string;
  sendAt?: number;
  postType?: string;
  dTag?: string;
  _m: PostMessages;
  _busy: boolean;
}

/** Saves the post's values as a draft; its message, or why it couldn't */
export async function saveDraftOf(post: OutboxPost): Promise<string> {
  const around = postsAround<OutboxPost>(post);
  const drawn = drawingRender(post);
  const manifest = around.find((p) => p.postType)?.postType ?? drawn?.post;
  if (!drawn?.runtime || !manifest) return post._m.typeNotLoaded;
  const draftId = around.find((p) => p.draftId)?.draftId;
  const item = await saveComposerDraft({ manifest, formData: postValuesOf(drawn), draftId });
  if (!item) return post._m.signInToSave;
  for (const p of around) if (p.draftId === draftId) p.draftId = item.id;
  post.draftId = item.id;
  return post._m.draftSaved;
}

/** Once published: the draft it was is removed */
export function publishedFromDraft(post: OutboxPost): void {
  const around = postsAround<OutboxPost>(post);
  const draftId = around.find((p) => p.draftId)?.draftId;
  if (draftId) void removeDraft(draftId);
  for (const p of around) {
    p.draftId = undefined;
    p.sendAt = undefined;
  }
}

/** Starts the post again with these values (AI fill sets them, an opened draft too) */
export function restartPost(post: Element, values: Record<string, unknown> = {}): void {
  drawingRender(post)?.runtime?.set('/post', { ...values });
}

/**
 * The post as the composer's "⋯" menu takes it (`MenuComposer`): its post type, `restart` for
 * its `composer-menu` items (AI fill), and a draft opened from its queue (`outbox-edit`) as its
 * post type and values. A draft of an inline manifest isn't opened (`StrPost` draws post types
 * by address or id)
 */
function menuComposer(post: OutboxPost) {
  const around = postsAround<OutboxPost>(post);
  const outer = around.find((p) => p.postType);
  return {
    hideMenu: postHiddenParts(post).has('menu'),
    get manifest() {
      return drawingRender(post)?.post;
    },
    set manifest(_value: unknown) {
      // An inline manifest of a draft: not drawn by StrPost
    },
    get manifestRef() {
      return outer?.postType;
    },
    set manifestRef(ref: string | undefined) {
      if (ref && outer) outer.postType = ref;
    },
    set prefill(values: Record<string, unknown> | undefined) {
      restartPost(post, values);
    },
    set draftId(id: string | undefined) {
      for (const p of around) p.draftId = id;
    },
    set dTag(value: string | undefined) {
      // A draft of an addressable post: published under its d-tag again
      if (outer) outer.dTag = value;
    },
    restart: (values?: Record<string, unknown>) => restartPost(post, values),
  };
}

/** The "⋯" menu of a post composed or edited: its queue, drafts, Embed / Share, AI fill */
export const renderComposeMenu = (post: OutboxPost) => renderComposerMenu(menuComposer(post));

/** "Publish at" and "Save draft", where the posts around it ask for them */
export function renderOutboxPart(
  post: OutboxPost,
  onSaved: (message: string) => void
): { sendAt: TemplateResult | typeof nothing; saveDraft: TemplateResult | typeof nothing } {
  const around = postsAround<OutboxPost>(post);
  const m = post._m;
  const sendAt = around.some((p) => p.schedule)
    ? renderSendAt(
        {
          value: post.sendAt,
          onChange: (value) => {
            post.sendAt = value;
          },
        },
        m
      )
    : nothing;
  const saveDraft = around.some((p) => p.drafts)
    ? html`<button
        type="button"
        class="str-button"
        part="button"
        ?disabled=${post._busy}
        @click=${async () => onSaved(await saveDraftOf(post))}
      >
        ${m.saveDraft}
      </button>`
    : nothing;
  return { sendAt, saveDraft };
}
