/**
 * What an edit on a `StrPost`'s card published, shown at once (#691 round 8): its update comment
 * among the post's replies (the author's applied, someone else's a suggestion), or a replaced
 * addressable post as the post shown. Kept beside what the app passes, which may not have them yet
 */

import { isAddressableKind } from '@stufftr/core/nostr/comments';
import { dTagOf } from '@stufftr/core/nostr/tags';
import type { SignedEvent } from '@stufftr/signer';
import type { PostPublishedDetail } from './postEvents';

// Module state: per post element, the update comments its card published
const edits = new WeakMap<Element, SignedEvent[]>();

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

/** Takes what an edit published: a new version becomes the post shown, the rest its replies */
export function takeEdit(
  post: HTMLElement & { event?: SignedEvent },
  shown: SignedEvent | undefined,
  { events }: PostPublishedDetail
): void {
  for (const event of events) {
    if (replaces(shown, event)) post.event = event;
    else edits.set(post, [...(edits.get(post) ?? []), event]);
  }
  (post as HTMLElement & { requestUpdate?: () => void }).requestUpdate?.();
}
