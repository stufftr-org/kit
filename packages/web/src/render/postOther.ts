/**
 * A composer given something of another post type (#942), pasted or from a file: it becomes that
 * post type's composer. A manifest opens in the manifest editor (`editManifest`; somebody else's as
 * the user's extension of it), an event in the post type it names, else its kind's.
 */

import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import { isEnvelope } from '@stufftr/manifest/envelope';
import { allowedKind } from '@stufftr/manifest/kindPolicy';
import { manifestATagOf, manifestLabelOf } from '@stufftr/manifest/nip78';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { valuesFromEvents } from '@stufftr/posts';
import type { SignedEvent } from '@stufftr/signer';
import type { StrPost } from './postElement';
import { drawingRender, drawnFor } from './postsAround';

/**
 * The post an app or a page placed, whose post type can change: the outermost that draws this one
 * as its own. None for a post with its fields written inside it, and for a reply
 */
function changeable(post: HTMLElement): StrPost | undefined {
  let found: StrPost | undefined;
  for (let next = drawnFor<StrPost>(post); next; next = drawnFor<StrPost>(next)) found = next;
  return found?.replyTo ? undefined : found;
}

/** Whether JSON is a manifest: a body with a spec to draw, not just a value named `body` */
const isManifest = (json: unknown): json is Record<string, unknown> =>
  isEnvelope(json) &&
  (json.body as readonly unknown[]).some((it) => !!(it as { spec?: unknown })?.spec);

/** Whether JSON is a Nostr event (`kind`, `tags`, `content`), not values by field */
export const isEvent = (json: unknown): json is Record<string, unknown> & DisplayableEvent => {
  const { kind, tags, content } = (json ?? {}) as Record<string, unknown>;
  return typeof kind === 'number' && Array.isArray(tags) && typeof content === 'string';
};

const publishes = (type: NostrPostManifest | undefined, kind: number): boolean =>
  !!type?.fields.some((field) => field.mapTo.some((target) => target.kind === kind));

/** Whether JSON given to `post` may open as something else: not values, nor an event of its own */
export function mayBeOther(post: HTMLElement, json: unknown): boolean {
  if (!isEvent(json)) return isManifest(json);
  const isNamed = manifestATagOf(json.tags) ?? manifestLabelOf(json.tags);
  return !!isNamed || !publishes(drawingRender(post)?.post, json.kind);
}

/** Makes the composer around `post` the editor of a manifest; `false`: it can't change */
export async function editManifestAt(
  post: HTMLElement,
  manifest: Record<string, unknown>
): Promise<boolean> {
  const composer = changeable(post);
  if (!composer) return false;
  const { editManifest } = await import('./manifestEditor');
  composer.startsAsJson = false;
  await editManifest(composer, manifest);
  return true;
}

/** Opens a manifest or another post type's event in its own form; `false`: neither, or not here */
export async function openOther(post: HTMLElement, json: unknown): Promise<boolean> {
  if (isManifest(json)) return editManifestAt(post, json);
  const composer = changeable(post);
  if (!composer || !isEvent(json)) return false;
  const event = { ...json, pubkey: json.pubkey ?? '' };
  const { manifestOfEvent } = await import('./manifestEditor');
  if (manifestOfEvent(event)) {
    // Given a manifest's own event, it becomes its editor by itself (`bindManifestEvent`)
    composer.startsAsJson = false;
    composer.event = event as SignedEvent;
    return true;
  }
  const { loadEventPostType } = await import('@stufftr/render/byAddress');
  const found = await loadEventPostType(event, composer.relays).catch(() => undefined);
  const type = found?.loaded.post;
  if (
    !found ||
    !type ||
    !publishes(type, event.kind) ||
    !allowedKind(event.kind) ||
    type.id === drawingRender(post)?.post?.id
  )
    return false;
  composer.startsAsJson = false;
  composer.values = valuesFromEvents(type, [event]);
  composer.postType = found.ref;
  return true;
}
