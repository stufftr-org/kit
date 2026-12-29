/**
 * What an edit on a `StrPost`'s card published, shown at once (#691 round 8): its update comment
 * among the post's replies (the author's applied, someone else's a suggestion), or a replaced
 * addressable post as the version shown. Kept beside what the app passes (`event`, `events`,
 * `shown`), which may not have them yet
 */

import { isAddressableKind } from '@stufftr/core/nostr/address';
import { isCommentKind } from '@stufftr/core/nostr/comments';
import { dTagOf } from '@stufftr/core/nostr/tags';
import { isUpdateComment } from '@stufftr/manifest/eventUpdates';
import type { PostPage, PostPageInput } from '@stufftr/render/postPage';
import type { SignedEvent } from '@stufftr/signer';
import type { PostPublishedDetail } from './postEvents';

// Module state: per post element, the update comments its card published
const edits = new WeakMap<Element, SignedEvent[]>();
// Module state: per post element, the new version of its post its card published
const versions = new WeakMap<Element, SignedEvent>();

/** The same addressable post, in a newer version */
const replaces = (shown: SignedEvent | undefined, event: SignedEvent): boolean =>
  !!shown &&
  isAddressableKind(event.kind) &&
  event.kind === shown.kind &&
  event.pubkey === shown.pubkey &&
  dTagOf(event) === dTagOf(shown) &&
  event.created_at >= shown.created_at;

/** The post's replies with what its card published (each once) */
export function withEdits(
  post: Element,
  interactionEvents: SignedEvent[] | undefined
): SignedEvent[] | undefined {
  const own = edits.get(post);
  if (!own?.length) return interactionEvents;
  const known = new Set((interactionEvents ?? []).map((event) => event.id));
  return [...(interactionEvents ?? []), ...own.filter((event) => !known.has(event.id))];
}

/**
 * A post's page showing the version its card published, among the versions it had (every author's
 * of a wiki page); the page as it is without one, or when it shows that version or a later one.
 * `input` is what the page was loaded with: values the app gave are the old version's
 */
export async function withEditedVersion(
  post: Element,
  page: PostPage | null,
  input: PostPageInput
): Promise<PostPage | null> {
  const edited = versions.get(post);
  if (!page || !edited || page.shown.id === edited.id || !replaces(page.shown, edited)) return page;
  const { loadPostPage } = await import('@stufftr/render/postPage');
  const events = [...page.events.filter((event) => !replaces(event, edited)), edited];
  const { values: _old, ...rest } = input;
  return (await loadPostPage({ ...rest, events, shown: edited })) ?? page;
}

/**
 * Takes what an edit published: a new version becomes the one shown, update comments its replies.
 * Other events published with it (a post type's linked ones) are neither: the card reads them again
 */
export function takeEdit(
  post: HTMLElement & { _showEdited(): void },
  shown: SignedEvent,
  { events }: PostPublishedDetail
): void {
  const version = events.find((event) => replaces(shown, event));
  if (version) versions.set(post, version);
  const comments = events.filter(
    (event) => isCommentKind(event.kind) && isUpdateComment(event.content)
  );
  if (comments.length > 0) edits.set(post, [...(edits.get(post) ?? []), ...comments]);
  post._showEdited();
}
