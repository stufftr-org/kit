/**
 * What a `StrPost` element adds to publishing its post (#698, Q14): its `format`, `replyTo` and,
 * editing an addressable event, that event's `d` tag (a new version of it), over the app's
 * `<str-render>` settings; and where it goes (`publishOrQueue`): its
 * private `space` (the chosen one, else a private post's when replying to it), else the outbox
 * when it is timed (`sendAt`) or its files upload later, else the relays.
 */

import { isAddressableKind } from '@stufftr/core/nostr/comments';
import { deferredUploadsIn, type OutboxItem } from '@stufftr/local';
import { publishToSpace, spaceById, spaces } from '@stufftr/local/private';
import type { PublishOutcome, PublishRequest, ReplyTarget } from '@stufftr/posts';
import { signedInPubkey } from '@stufftr/posts';
import { advancedMode } from '@stufftr/posts/browser';
import type { SignedEvent } from '@stufftr/signer';
import { publishOrQueue } from '../composerOutbox';
import { composerSpace } from '../composerSpace';
import type { Publisher, PublishSettings } from './postEvents';
import { postsAround } from './postsAround';

/** A post published later: put in the outbox (timed, or its files upload later) */
export type QueuedOutcome = Extract<PublishOutcome, { events: SignedEvent[] }> & {
  queued: OutboxItem;
};

/**
 * A `StrPost`'s `replyTo` (Q21 on #698): what the reply publishes (`ReplyTarget` of
 * `@stufftr/posts`) and whether the author may edit it in the reply context; `editable` is
 * dropped before publishing
 */
export type PostReplyTo = ReplyTarget & { editable?: boolean };

/** What a reply publishes: `replyTo` without `editable`, none when nothing is left */
export function publishedReplyTo(replyTo: PostReplyTo | undefined): ReplyTarget | undefined {
  if (!replyTo) return undefined;
  const { editable: _editable, ...target } = replyTo;
  return Object.values(target).some((value) => value !== undefined && value !== '')
    ? target
    : undefined;
}

/** What publishing reads of a `StrPost` element */
export interface PostPublishing {
  mode?: string;
  /** The event edited */
  event?: SignedEvent;
  /** The `publishFormats` entry to publish */
  format?: string;
  replyTo?: PostReplyTo;
  /** A private space's id ('' for everyone) */
  space?: string;
  /** When to publish (unix seconds; undefined: now) */
  sendAt?: number;
  /** Publishes instead of the `<str-render>`'s publisher (e.g. as an update comment) */
  publisher?: Publisher;
  /** The d-tag of an addressable event published (default: the edited event's) */
  dTag?: string;
  /** Tags added to every event, `tagname:value` comma separated (a preset's) */
  extraTags?: string;
  /** The post type drawn: linked from its events when it is a published manifest's address */
  postType?: string;
  /** Its element id in the spec drawing it (`<dashboard address>#<part>` when inline, #701) */
  specId?: string;
}

const PUBLISHING_KEYS = [
  'mode',
  'event',
  'format',
  'replyTo',
  'space',
  'sendAt',
  'publisher',
  'dTag',
  'extraTags',
  'postType',
] as const;

/**
 * The post element and the posts around it, across shadow roots (a `StrPost` with `postType`
 * draws its type's `StrPost` inside its own `<str-render>`): what any of them sets, the innermost
 * first
 */
export function postPublishing(element: Element | undefined): PostPublishing | undefined {
  if (!element) return undefined;
  const found: PostPublishing = {};
  for (const post of postsAround<Element & PostPublishing>(element)) {
    for (const key of PUBLISHING_KEYS) {
      if (found[key] === undefined && post[key] !== undefined)
        (found as Record<string, unknown>)[key] = post[key];
    }
  }
  // A post type placed inline in a published dashboard: `<address>#<element id>` (#701, Q36)
  const src = postsAround<Element & { src?: string }>(element, 'str-dashboard')[0]?.src;
  const part = postsAround<Element & PostPublishing>(element)[0]?.specId;
  if (found.postType === undefined && part && publishedManifest(src))
    found.postType = `${src}#${part}`;
  // The page's group (`/host/space`, the reader's "Shared with" choice), when it is open here (#721)
  if (found.space === undefined) {
    const host = postsAround<Element & { host?: { space?: { id?: string } } }>(
      element,
      'str-render'
    ).find((render) => render.host?.space)?.host;
    const id = host?.space?.id;
    if (id && spaces().some((space) => space.id === id && !space.readonly)) found.space = id;
  }
  return found;
}

/** A published manifest's address (`30078:<pubkey>:<d>`, `naddr` aside), else undefined */
const publishedManifest = (ref: string | undefined): string | undefined =>
  ref && /^30078:[0-9a-f]{64}:.+/.test(ref) ? ref : undefined;

/** A `StrPost`'s own settings for publishing */
export function postSettings(post: PostPublishing | undefined): PublishSettings {
  if (!post) return {};
  const edited = post.mode === 'edit' ? post.event : undefined;
  const dTag =
    post.dTag ??
    (edited && isAddressableKind(edited.kind)
      ? edited.tags.find((tag) => tag[0] === 'd')?.[1]
      : undefined);
  return {
    ...(post.format ? { format: post.format } : {}),
    ...(publishedReplyTo(post.replyTo) ? { replyTo: publishedReplyTo(post.replyTo) } : {}),
    ...(dTag !== undefined ? { dTag } : {}),
    // A new version of the post (the kind publishers' checks, Q23)
    ...(edited ? { editing: true } : {}),
    ...(post.extraTags ? { extraTags: post.extraTags } : {}),
    // A published post type is linked (`a`); an app's own ids (previews, built-ins) aren't
    ...(publishedManifest(post.postType) ? { manifestRef: publishedManifest(post.postType) } : {}),
    // The device's advanced mode (any kind), as the composer read it
    ...(advancedMode() ? { advanced: true } : {}),
  };
}

/** How a post signed later is built (its manifest aside) */
const signLaterOptions = ({ replyTo, format, manifestRef, dTag, extraTags }: PublishRequest) => ({
  selectedFormatId: format ?? '',
  ...(extraTags ? { extraTags } : {}),
  ...(manifestRef ? { manifestRef } : {}),
  ...(dTag ? { dTag } : {}),
  ...replyTo,
});

/** A refusal as an error, for the outbox (which publishes or throws) */
async function published(publisher: Publisher, request: PublishRequest) {
  const outcome = await publisher(request);
  if ('refused' in outcome) throw new Error(outcome.refused.message ?? 'Refused');
  return outcome;
}

/**
 * The publisher for a `StrPost`: in its private space, if any; else queued in the outbox when it
 * is timed or its files upload later (signed now, or later for a file not yet signed for); else
 * the app's
 */
export function postPublisher(post: PostPublishing | undefined, fallback: Publisher): Publisher {
  const publisher = post?.publisher ?? fallback;
  const space = composerSpace({
    space: post?.space,
    replyToEventId: post?.replyTo?.replyToEventId,
  });
  return async (request) => {
    const later = post?.sendAt !== undefined || deferredUploadsIn(request.values).length > 0;
    if (!later) {
      if (!space) return publisher(request);
      return publishToSpace(spaceById(space), () => publisher(request));
    }
    const pubkey = await signedInPubkey(undefined, true);
    if (!pubkey) return { refused: { errors: {}, message: 'Sign in to publish' } };
    const { replyTo } = request;
    const result = await publishOrQueue(
      { space, replyToEventId: replyTo?.replyToEventId },
      request.values,
      pubkey,
      () => published(publisher, request),
      {
        ...(post?.sendAt !== undefined ? { sendAt: post.sendAt } : {}),
        signLater: {
          manifest: request.post,
          options: signLaterOptions(request),
          ...(request.output ? { output: request.output } : {}),
          relays: request.relays,
        },
      }
    );
    return result.queued
      ? ({ ...result.published, queued: result.queued } satisfies QueuedOutcome)
      : result.published;
  };
}
