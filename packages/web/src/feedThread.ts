/**
 * One post of <str-post-feed> with its reactions, actions, reply composer and replies.
 */

import { type Envelope, isEnvelope } from '@stufftr/manifest/envelope';
import { kindPostType } from '@stufftr/manifest/kindPostTypes';
import { eventUsesManifest } from '@stufftr/manifest/nip78';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { type FeedThread, type ReplyTarget, summarizeReactionsWithAuthors } from '@stufftr/posts';
import { strExportParts } from '@stufftr/ui';
import { html, type TemplateResult } from 'lit';
import { renderReactionSummary } from './feedActions';
import { isReplyComposerOpen, renderReplies } from './feedComments';
import { draftOf } from './feedDrafts';
import type { PostMenuMessages } from './postMenuMessages';
import type { SignedEvent } from './signer';

/** `hideParts` without the ⋯ menu */
// The reply box leaves out its menu and the reply context, which the thread shows (Q21)
const MENU = ['menu', 'reply'];

/** The post type of a comment: a kind 1 note, registered so `StrPost` finds it by id */
const COMMENT_TYPE = kindPostType(1).id;

export interface FeedThreadContext {
  /** The feed's post type (what it reads); a post isn't drawn with it, only by the type it names */
  manifest?: NostrPostManifest;
  /** Post types as written (`<str-post-feed .envelope>`): drawn for the posts that name them */
  envelope?: Envelope | readonly Envelope[];
  /** The post type every post is drawn with (the feed's `manifestRef`), else each one's own */
  postType?: string;
  /** Where the feed reads from: its posts' post types and linked events are loaded there too */
  relays?: string[];
  /** The reply box's post type: an envelope is drawn as written, a flat one goes by its id */
  commentManifest?: NostrPostManifest | Envelope;
  excludeFields?: string[];
  editable?: boolean;
  showKind?: boolean;
  showTags?: boolean;
  /** Besides the author and the organizers it names: whose update comments apply */
  trustedEditors?: string[];
  /** Posts without their "⋯" menu */
  hideMenu?: boolean;
  /** `false`: relays the posts' post types name aren't used (`StrPost`'s `manifestRelays`) */
  manifestRelays?: boolean;
  menuMessages?: Partial<PostMenuMessages>;
  activeReplyTarget?: ReplyTarget;
  /** The reply box's send button (`FeedMessages.sendComment`) */
  sendComment?: string;
  displayName: (pubkey: string) => string;
  renderEventActions: (event: SignedEvent, rootEvent?: SignedEvent) => TemplateResult;
  onCommentPublished: (event: Event) => void;
}

/**
 * A feed's layout (`<str-post-feed .layout>`): renders the loaded threads, e.g. under day
 * headings, with `renderFeedThread` for each. `loading`: newer posts are on their way (the
 * threads are the previous ones until then).
 */
export type FeedLayout = (
  threads: FeedThread[],
  ctx: FeedThreadContext,
  state: { loading: boolean }
) => TemplateResult;

/**
 * The post type a post of the feed is drawn with as written (#691, 7974700305): the feed's
 * envelope when the post names it, and only without an explicit `postType`. Another post keeps
 * the type it names: a plain note in a venue review feed isn't a venue review. A flat manifest
 * has no body to draw, so it never is
 */
export const drawnEnvelope = (
  event: { tags: readonly string[][] },
  ctx: Pick<FeedThreadContext, 'envelope' | 'postType'>
): Envelope | undefined =>
  ctx.postType
    ? undefined
    : [ctx.envelope ?? []]
        .flat()
        .find((written) => isEnvelope(written) && eventUsesManifest(event.tags, written.id));

/** The reply box's post type: an envelope as `.manifest`, a flat one by its id, else a note */
export const commentPostType = (
  comment: FeedThreadContext['commentManifest']
): { postType?: string; manifest?: Envelope } => {
  if (isEnvelope(comment)) return { manifest: comment };
  return { postType: comment?.id ?? COMMENT_TYPE };
};

export const renderFeedThread = (thread: FeedThread, ctx: FeedThreadContext): TemplateResult => {
  const draft = draftOf(thread.root);
  if (draft)
    return html`<div class="event-item"><str-post-draft exportparts=${strExportParts} .draft=${draft}></str-post-draft></div>`;
  const comment = commentPostType(ctx.commentManifest);
  const reactionSummaryWithAuthors = summarizeReactionsWithAuthors(
    thread.reactions,
    ctx.displayName
  );
  const isReplyComposerVisible = isReplyComposerOpen(ctx.activeReplyTarget, thread.root.id);

  return html`
    <div class="event-item">
      <str-post
        exportparts=${strExportParts}
        .mode=${'view'}
        .postType=${ctx.postType}
        .manifest=${drawnEnvelope(thread.root, ctx)}
        .event=${thread.root}
        .relays=${ctx.relays}
        .interactionEvents=${thread.replies}
        .hideFields=${ctx.excludeFields}
        ?editable=${ctx.editable}
        .showKind=${Boolean(ctx.showKind)}
        .showTags=${Boolean(ctx.showTags)}
        .trustedEditors=${ctx.trustedEditors}
        .manifestRelays=${ctx.manifestRelays}
        .hideParts=${ctx.hideMenu ? MENU : undefined}
        .menuMessages=${ctx.menuMessages}
      ></str-post>
      ${renderReactionSummary(reactionSummaryWithAuthors)}
      ${ctx.renderEventActions(thread.root, thread.root)}
      ${
        isReplyComposerVisible
          ? html`
            <div class="reply-composer">
              <str-post
                .mode=${'compose'}
                .postType=${comment.postType}
                .manifest=${comment.manifest}
                .replyTo=${ctx.activeReplyTarget}
                .relays=${ctx.relays}
                .schedule=${false}
                .hideParts=${MENU}
                .messages=${ctx.sendComment ? { publish: ctx.sendComment } : {}}
                @str-post-published=${ctx.onCommentPublished}
              ></str-post>
            </div>
          `
          : ''
      }
      ${renderReplies(thread.root, thread.replies, ctx.renderEventActions, ctx)}
    </div>
  `;
};
