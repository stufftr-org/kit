/**
 * One post of <str-post-feed> with its reactions, actions, reply composer and replies.
 */

import { kindPostType } from '@stufftr/manifest/kindPostTypes';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { type FeedThread, type ReplyTarget, summarizeReactionsWithAuthors } from '@stufftr/posts';
import { strExportParts } from '@stufftr/ui';
import { html, type TemplateResult } from 'lit';
import { renderReactionSummary } from './feedActions';
import { isReplyComposerOpen, renderReplies } from './feedComments';
import type { PostMenuMessages } from './postMenuMessages';
import type { SignedEvent } from './signer';

/** `hideParts` without the ⋯ menu */
// The reply box leaves out its menu and the reply context, which the thread shows (Q21)
const MENU = ['menu', 'reply'];

/** The post type of a comment: a kind 1 note, registered so `StrPost` finds it by id */
const COMMENT_TYPE = kindPostType(1).id;

export interface FeedThreadContext {
  manifest?: NostrPostManifest;
  /** The post type every post is drawn with (the feed's `manifestRef`), else each one's own */
  postType?: string;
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
        .postType=${ctx.postType}
        .manifest=${ctx.manifest}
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
      ></str-post-form>
      ${renderReactionSummary(reactionSummaryWithAuthors)}
      ${ctx.renderEventActions(thread.root, thread.root)}
      ${
        isReplyComposerVisible
          ? html`
            <div class="reply-composer">
              <str-post-form
                .mode=${'compose'}
                .postType=${ctx.commentManifest ? undefined : COMMENT_TYPE}
                .manifest=${ctx.commentManifest}
                .replyTo=${ctx.activeReplyTarget}
                .relays=${ctx.relays}
                .schedule=${false}
                .drafts=${false}
                .hideParts=${MENU}
                .messages=${ctx.sendComment ? { publish: ctx.sendComment } : {}}
                @str-post-published=${ctx.onCommentPublished}
              ></str-post-form>
            </div>
          `
          : ''
      }
      ${renderReplies(thread.root, thread.replies, ctx.renderEventActions, ctx)}
    </div>
  `;
};
