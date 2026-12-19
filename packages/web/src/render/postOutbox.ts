/**
 * The outbox in `StrPost`'s publish area (#698, Q14), as <str-post-composer> had it: "Publish at"
 * with `schedule` (a timed post waits in the outbox, `postPublisher`), "Save draft" with `drafts`
 * (the post's values saved in the browser outbox; `draftId` names the draft it replaces, removed
 * once the post is published). Both read from the `StrPost` and the posts around it, so an app sets
 * them on the `StrPost` that draws a post type.
 */

import type { NostrPostManifest } from '@stufftr/manifest/types';
import { postValues } from '@stufftr/posts';
import { html, nothing, type TemplateResult } from 'lit';
import { removeDraft, renderComposerMenu, saveComposerDraft } from '../composerOutbox';
import { renderSendAt } from '../composerSubmit';
import { postHiddenParts } from './postHidden';
import type { PostMessages } from './postMessages';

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

/** The posts around a post element, across shadow roots, itself first */
function postsAround(post: Element): OutboxPost[] {
  const found: OutboxPost[] = [];
  let node: Element | null = post;
  while (node) {
    const around = node.closest('str-post-form') as OutboxPost | null;
    if (around) found.push(around);
    const root = (around ?? node).getRootNode();
    node = root instanceof ShadowRoot ? root.host : null;
  }
  return found;
}

/** The `<str-render>` drawing a post element, and its post's values */
function drawnBy(
  post: Element
): { values: Record<string, unknown>; post?: NostrPostManifest } | undefined {
  const root = post.getRootNode();
  const render = root instanceof ShadowRoot ? root.host : undefined;
  const drawn = render as
    | (Element & { _runtime?: { state(): Record<string, unknown> }; post?: NostrPostManifest })
    | undefined;
  if (!drawn?._runtime) return undefined;
  return { values: postValues(drawn._runtime.state()), post: drawn.post };
}

/** Saves the post's values as a draft; its message, or why it couldn't */
export async function saveDraftOf(post: OutboxPost): Promise<string> {
  const around = postsAround(post);
  const drawn = drawnBy(post);
  const manifest = around.find((p) => p.postType)?.postType ?? drawn?.post;
  if (!drawn || !manifest) return post._m.typeNotLoaded;
  const draftId = around.find((p) => p.draftId)?.draftId;
  const item = await saveComposerDraft({ manifest, formData: drawn.values, draftId });
  if (!item) return post._m.signInToSave;
  for (const p of around) if (p.draftId === draftId) p.draftId = item.id;
  post.draftId = item.id;
  return post._m.draftSaved;
}

/** Once published: the draft it was is removed */
export function publishedFromDraft(post: OutboxPost): void {
  const around = postsAround(post);
  const draftId = around.find((p) => p.draftId)?.draftId;
  if (draftId) void removeDraft(draftId);
  for (const p of around) {
    p.draftId = undefined;
    p.sendAt = undefined;
  }
}

/** The drawing `<str-render>`'s runtime, to set the post's values */
const runtimeOf = (post: Element) => {
  const root = post.getRootNode();
  const drawing = root instanceof ShadowRoot ? root.host : undefined;
  return (drawing as { _runtime?: { set(path: string, value: unknown): unknown } } | undefined)
    ?._runtime;
};

/** Starts the post again with these values (AI fill sets them, an opened draft too) */
export function restartPost(post: Element, values: Record<string, unknown> = {}): void {
  runtimeOf(post)?.set('/post', { ...values });
}

/**
 * The post as the composer's "⋯" menu takes it (`MenuComposer`): its post type, `restart` for
 * its `composer-menu` items (AI fill), and a draft opened from its queue (`outbox-edit`) as its
 * post type and values. A draft of an inline manifest isn't opened (`StrPost` draws post types
 * by address or id)
 */
function menuComposer(post: OutboxPost) {
  const around = postsAround(post);
  const outer = around.find((p) => p.postType);
  return {
    hideMenu: postHiddenParts(post).has('menu'),
    get manifest() {
      return drawnBy(post)?.post;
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
  const around = postsAround(post);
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
