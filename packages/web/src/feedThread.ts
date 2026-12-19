/**
 * One post of <str-post-feed> with its reactions, actions, reply composer and replies.
 */

import type { NostrPostManifest } from '@stufftr/manifest/types';
import { type FeedThread, type ReplyTarget, summarizeReactionsWithAuthors } from '@stufftr/posts';
import { strExportParts } from '@stufftr/ui';
import { html, type TemplateResult } from 'lit';
import { renderReactionSummary } from './feedActions';
import { isReplyComposerOpen, renderReplies } from './feedComments';
import type { PostMenuMessages } from './postMenuMessages';
import type { SignedEvent } from './signer';

export interface FeedThreadContext {
  manifest?: NostrPostManifest;
  /** Where the feed reads from: its posts' post types and linked events are loaded there too */
  relays?: string[];
  commentManifest?: NostrPostManifest;
  excludeFields?: string[];
  editable?: boolean;
  showKind?: boolean;
  showTags?: boolean;
  /** Besides the author and the organizers it names: whose update comments apply */
  trustedEditors?: string[];
  /** Posts without their "⋯" menu */
  hideMenu?: boolean;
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

export const renderFeedThread = (thread: FeedThread, ctx: FeedThreadContext): TemplateResult => {
  const reactionSummaryWithAuthors = summarizeReactionsWithAuthors(
    thread.reactions,
    ctx.displayName
  );
  const isReplyComposerVisible = isReplyComposerOpen(ctx.activeReplyTarget, thread.root.id);

  return html`
    <div class="event-item">
      <str-post-form
        exportparts=${strExportParts}
        .mode=${'view'}
        .event=${thread.root}
        .relays=${ctx.relays}
        .interactionEvents=${thread.replies}
        .hideFields=${ctx.excludeFields}
        ?editable=${ctx.editable}
        .showKind=${Boolean(ctx.showKind)}
        .showTags=${Boolean(ctx.showTags)}
        .trustedEditors=${ctx.trustedEditors}
        .hideMenu=${Boolean(ctx.hideMenu)}
        .menuMessages=${ctx.menuMessages}
      ></str-post-form>
      ${renderReactionSummary(reactionSummaryWithAuthors)}
      ${ctx.renderEventActions(thread.root, thread.root)}
      ${
        isReplyComposerVisible
          ? html`
            <div class="reply-composer">
              <str-post-composer
                auto-publish
                hide-header
                .schedule=${false}
                .messages=${ctx.sendComment ? { submit: ctx.sendComment } : undefined}
                .manifest=${ctx.commentManifest}
                .excludeFields=${ctx.excludeFields}
                .replyToEventId=${ctx.activeReplyTarget?.replyToEventId}
                .replyToPubkey=${ctx.activeReplyTarget?.replyToPubkey}
                .rootEventId=${ctx.activeReplyTarget?.rootEventId}
                .rootPubkey=${ctx.activeReplyTarget?.rootPubkey}
                .rootAddress=${ctx.activeReplyTarget?.rootAddress}
                @str-post-published=${ctx.onCommentPublished}
              ></str-post-composer>
            </div>
          `
          : ''
      }
      ${renderReplies(thread.root, thread.replies, ctx.excludeFields, ctx.renderEventActions, ctx)}
    </div>
  `;
};
