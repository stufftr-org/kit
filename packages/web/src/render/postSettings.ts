/**
 * What a `StrPost` element adds to publishing its post (#698, Q14): its `format`, `replyTo` and,
 * editing an addressable event, that event's `d` tag (a new version of it), over the app's
 * `<str-render>` settings; and its private `space`: the post is published there (as
 * <str-post-composer> did), the chosen one, else a private post's when replying to it.
 */

import { isAddressableKind } from '@stufftr/core/nostr/comments';
import { publishToSpace, spaceById } from '@stufftr/local/private';
import type { ReplyTarget } from '@stufftr/posts';
import type { SignedEvent } from '@stufftr/signer';
import { composerSpace } from '../composerSpace';
import type { Publisher, PublishSettings } from './renderPost';

/** What publishing reads of a `StrPost` element */
export interface PostPublishing {
  mode?: string;
  /** The event edited */
  event?: SignedEvent;
  /** The `publishFormats` entry to publish */
  format?: string;
  replyTo?: ReplyTarget;
  /** A private space's id ('' for everyone) */
  space?: string;
}

/**
 * The post element and the posts around it, across shadow roots (a `StrPost` with `postType`
 * draws its type's `StrPost` inside its own `<str-render>`): what any of them sets, the innermost
 * first
 */
export function postPublishing(element: Element | undefined): PostPublishing | undefined {
  if (!element) return undefined;
  const found: PostPublishing = {};
  let node: Element | null = element;
  while (node) {
    const post = node.closest('str-post-form') as (Element & PostPublishing) | null;
    if (post) {
      for (const key of ['mode', 'event', 'format', 'replyTo', 'space'] as const) {
        if (found[key] === undefined && post[key] !== undefined)
          (found as Record<string, unknown>)[key] = post[key];
      }
    }
    const root = (post ?? node).getRootNode();
    node = root instanceof ShadowRoot ? root.host : null;
  }
  return found;
}

/** A `StrPost`'s own settings for publishing */
export function postSettings(post: PostPublishing | undefined): PublishSettings {
  if (!post) return {};
  const edited = post.mode === 'edit' ? post.event : undefined;
  const dTag =
    edited && isAddressableKind(edited.kind)
      ? edited.tags.find((tag) => tag[0] === 'd')?.[1]
      : undefined;
  return {
    ...(post.format ? { format: post.format } : {}),
    ...(post.replyTo ? { replyTo: post.replyTo } : {}),
    ...(dTag !== undefined ? { dTag } : {}),
  };
}

/** The publisher for a `StrPost`: in its private space, if any, else the app's */
export function postPublisher(post: PostPublishing | undefined, publisher: Publisher): Publisher {
  const space = post
    ? composerSpace({ space: post.space, replyToEventId: post.replyTo?.replyToEventId })
    : '';
  if (!space) return publisher;
  return (request) => publishToSpace(spaceById(space), () => publisher(request));
}
