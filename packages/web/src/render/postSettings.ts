/**
 * What a `StrPost` element adds to publishing its post (#698, Q14): its `format`, `replyTo` and,
 * editing an addressable event, that event's `d` tag (a new version of it), over the app's
 * `<str-render>` settings; and where it goes (`publishOrQueue`): its
 * private `space` (the chosen one, else a private post's when replying to it), else the outbox
 * when it is timed (`sendAt`) or its files upload later, else the relays.
 */

import { isAddressableKind } from '@stufftr/core/nostr/address';
import { isAiDraft } from '@stufftr/core/nostr/aiDraft';
import { dTagOf } from '@stufftr/core/nostr/tags';
import { deferredUploadsIn, type OutboxItem } from '@stufftr/local';
import { publishToSpace, spaceById, spaces } from '@stufftr/local/private';
import { publishedManifest } from '@stufftr/manifest/postTypeRef';
import { isPrivateManifest } from '@stufftr/manifest/privateManifests';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import type { PublishOutcome, PublishRequest, ReplyTarget } from '@stufftr/posts';
import { signedInPubkey } from '@stufftr/posts';
import { advancedMode } from '@stufftr/posts/browser';
import { isDryRun, type SignedEvent } from '@stufftr/signer';
import { publishOrQueue, uploadWaiting } from '../composerOutbox';
import { composerSpace } from '../composerSpace';
import type { Publisher, PublishSettings } from './postEvents';
import { postFormat } from './postFormat';
import { manifestAddressOf, ownPostType } from './postManifest';
import { DEFAULT_POST_MESSAGES } from './postMessages';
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
  /** The events' title instead of the title template's (`<str-wiki-slug>`'s) */
  eventTitle?: string;
  /** Tags added to every event, `tagname:value` comma separated (a preset's) */
  extraTags?: string;
  /** An AI filled in parts of it: published with the label (ADR-0029) */
  aiDraft?: boolean;
  /** The post type drawn: linked from its events when it is a published manifest's address */
  postType?: string;
  /** Its element id in the spec drawing it (`<dashboard address>#<part>` when inline, #701) */
  specId?: string;
}

const PUBLISHING_KEYS = [
  'mode',
  'event',
  'replyTo',
  'space',
  'sendAt',
  'publisher',
  'dTag',
  'eventTitle',
  'extraTags',
  'aiDraft',
  'postType',
] as const;

/**
 * A post type placed inline in a published dashboard: `<address>#<element id>` (#701, Q36). The
 * element placed there names none, or its page gave it the part, registered as its own (#799)
 */
function publishedPart(element: Element, postType: string | undefined): string | undefined {
  const placed = placedIn(element, postType);
  const published = publishedManifest(placed?.dashboard?.src);
  return published && `${published}#${placed?.id}`;
}

/** What placed posts read of the dashboard they are in */
type PlacedDashboard = Element & { src?: string; _postTypes?: Readonly<Record<string, object>> };

const placedIn = (element: Element, postType: string | undefined) => {
  const posts = postsAround<Element & PostPublishing>(element);
  const placed = postType === undefined ? posts[0] : posts.find(ownPostType);
  if (!placed?.specId) return undefined;
  const [dashboard] = postsAround<PlacedDashboard>(placed, 'str-dashboard');
  return { id: placed.specId, dashboard };
};

/** The manifest of a post type placed inline in a dashboard that isn't published, by itself */
export function placedPostType(element: Element): object | undefined {
  const placed = placedIn(element, postsAround<Element & PostPublishing>(element)[0]?.postType);
  return placed?.dashboard?._postTypes?.[placed.id];
}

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
  const format = postFormat(element);
  if (format !== undefined) found.format = format;
  const part = publishedPart(element, found.postType);
  if (part) found.postType = part;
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

/** The published manifest a post names: its `postType`, or the one its `.manifest` stands for */
const namedManifest = (post: PostPublishing): string | undefined =>
  publishedManifest(post.postType) ?? manifestAddressOf(post);

/** A public post made with a manifest only a group has (#868): nobody else could read that one */
const isUnlinked = (post: PostPublishing | undefined): boolean => {
  const ref = post && !post.space ? namedManifest(post) : undefined;
  return ref !== undefined && isPrivateManifest(ref);
};

const manifestRefOf = (post: PostPublishing): string | undefined =>
  isUnlinked(post) ? undefined : namedManifest(post);

/** The post type as it is published: a post of `isUnlinked` doesn't name it, by its id neither */
export const publishedType = (
  post: PostPublishing | undefined,
  type: NostrPostManifest
): NostrPostManifest => (isUnlinked(post) ? { ...type, linkManifest: false } : type);

/** An AI filled in parts of it, now or in the version edited: the new one still has what it wrote */
const hasAiParts = (post: PostPublishing, edited: SignedEvent | undefined): boolean =>
  post.aiDraft === true || (edited !== undefined && isAiDraft(edited));

/** A `StrPost`'s own settings for publishing */
export function postSettings(post: PostPublishing | undefined): PublishSettings {
  if (!post) return {};
  const edited = post.mode === 'edit' ? post.event : undefined;
  const dTag = post.dTag ?? (edited && isAddressableKind(edited.kind) ? dTagOf(edited) : undefined);
  return {
    ...(post.format ? { format: post.format } : {}),
    ...(publishedReplyTo(post.replyTo) ? { replyTo: publishedReplyTo(post.replyTo) } : {}),
    ...(dTag !== undefined ? { dTag } : {}),
    ...(post.eventTitle ? { eventTitle: post.eventTitle } : {}),
    // A new version of the post (the kind publishers' checks, Q23)
    ...(edited ? { editing: true } : {}),
    ...(post.extraTags ? { extraTags: post.extraTags } : {}),
    ...(hasAiParts(post, edited) ? { aiDraft: true } : {}),
    // A published post type is linked (`a`); an app's own ids (previews, built-ins) aren't
    ...(manifestRefOf(post) ? { manifestRef: manifestRefOf(post) } : {}),
    // The device's advanced mode (any kind), as the composer read it
    ...(advancedMode() ? { advanced: true } : {}),
  };
}

/** How a post signed later is built (its manifest aside) */
const signLaterOptions = ({
  replyTo,
  format,
  manifestRef,
  dTag,
  extraTags,
  aiDraft,
}: PublishRequest) => ({
  selectedFormatId: format ?? '',
  ...(extraTags ? { extraTags } : {}),
  ...(aiDraft ? { aiDraft } : {}),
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

/** Queues a post for its time or its uploads: signed now, or later for a file not yet signed for */
async function queuePublish(
  request: PublishRequest,
  publisher: Publisher,
  { space, sendAt }: { space: string; sendAt?: number }
): Promise<Awaited<ReturnType<Publisher>> | QueuedOutcome> {
  const pubkey = await signedInPubkey(undefined, true);
  if (!pubkey) return { refused: { errors: {}, message: 'Sign in to publish' } };
  const result = await publishOrQueue(
    { space, replyToEventId: request.replyTo?.replyToEventId },
    request.values,
    pubkey,
    () => published(publisher, request),
    {
      ...(sendAt !== undefined ? { sendAt } : {}),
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
}

/** Relays aren't searched for posts like a private one: its values would show there (#956) */
const notSearched = ({ confirmSimilar: _search, ...request }: PublishRequest): PublishRequest =>
  request;

/**
 * The publisher for a `StrPost`: queued in the outbox when it is timed or its files upload later;
 * else in its private space, if any, its files uploaded encrypted before (#790); else the app's
 */
export function postPublisher(post: PostPublishing | undefined, fallback: Publisher): Publisher {
  const publisher = post?.publisher ?? fallback;
  const sendAt = post?.sendAt;
  const space = composerSpace({
    space: post?.space,
    replyToEventId: post?.replyTo?.replyToEventId,
  });
  return async (given) => {
    const typed = { ...given, post: publishedType(post, given.post) };
    const asked = space ? notSearched(typed) : typed;
    // Refused before anything is uploaded: a space that isn't open, a set time, or test mode
    const open = space ? spaceById(space) : undefined;
    if (open && isDryRun()) return publishToSpace(open, () => publisher(asked));
    if (open && sendAt !== undefined) throw new Error(DEFAULT_POST_MESSAGES.notLaterInSpace);
    if (deferredUploadsIn(asked.values).some((d) => d.upload.atPublish))
      asked.onStep?.(DEFAULT_POST_MESSAGES.uploading);
    // A post signed later isn't built by `post.publisher` (an edit published as a comment): in a
    // private space its files don't wait for Wi-Fi
    const uploaded = await uploadWaiting(asked.values, {
      encrypt: !!open,
      all: !!open && !!post?.publisher,
    });
    const request = { ...asked, values: uploaded.values };
    const publish = () => {
      if (sendAt !== undefined || deferredUploadsIn(request.values).length > 0) {
        return queuePublish(request, publisher, { space, sendAt });
      }
      return open ? publishToSpace(open, () => publisher(request)) : publisher(request);
    };
    const outcome = await publish();
    if (!('refused' in outcome)) uploaded.published();
    return outcome;
  };
}
