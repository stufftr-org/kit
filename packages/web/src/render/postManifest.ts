/**
 * `StrPost`'s `.manifest` (#560): a post type given as written (an envelope, e.g. the manifest an
 * editor is writing) instead of by address; anything else (a flat manifest, without a body to
 * draw) is ignored. It is registered under a ref of the post's own and drawn
 * as its `postType`; each new manifest is registered again, the one before it taken back, and so
 * is it when the post leaves the page (`unbindManifest`). With a published manifest's address as
 * `postType`, that address isn't taken over for the rest of the page (other posts, feeds and
 * `extends` still find the published one there, #705): its posts link it (`manifestAddressOf`).
 */

import { addressParts } from '@stufftr/core/nostr/address';
import { isEnvelope } from '@stufftr/manifest/envelope';

let bound = 0;
/** Takes back each post's registration */
const unbinds = new WeakMap<object, () => void>();
/** The manifest each post was given last: an older one's late registration is dropped */
const latest = new WeakMap<object, unknown>();
/** The published address each post's manifest stands for, when its `postType` was one */
const addresses = new WeakMap<object, string>();

const isPublished = (ref: string): boolean => {
  const parts = addressParts(ref);
  return parts?.kind === 30078 && parts.d !== '';
};
const OWN_REF = 'str-post-manifest-';
/** Where a preset's own JSON is registered (`applyPreset`): gone after a reload, like OWN_REF */
export const PRESET_REF = 'stufftr-preset-';

/** The published address a post's `.manifest` stands for (its `postType` before it was given) */
export const manifestAddressOf = (post: object): string | undefined => addresses.get(post);

/**
 * A post type ref that lasts beyond this page (a draft, an embed): the published address its
 * `.manifest` stands for, else its `postType` unless that is this page's own registration (#705)
 */
/** The post type is the post's own manifest, bound by `bindManifest`, not one the app gave */
export const ownPostType = (post: { postType?: string }): boolean =>
  post.postType?.startsWith(OWN_REF) ?? false;

export const lastingPostType = (post: { postType?: string }): string | undefined =>
  manifestAddressOf(post) ??
  (post.postType && ![OWN_REF, PRESET_REF].some((ref) => post.postType?.startsWith(ref))
    ? post.postType
    : undefined);

/** Takes back the post's registration (it left the page); `bindManifest` makes it again */
export function unbindManifest(post: object): void {
  unbinds.get(post)?.();
  unbinds.delete(post);
}

export async function bindManifest(
  post: HTMLElement & { postType?: string },
  manifest: unknown
): Promise<void> {
  latest.set(post, manifest);
  unbindManifest(post);
  const given = post.postType;
  if (given && isPublished(given)) addresses.set(post, given);
  else if (!given?.startsWith(OWN_REF)) addresses.delete(post);
  // A flat manifest (fields, no body) can't be drawn: the post keeps the type it names (#691)
  if (!isEnvelope(manifest)) return;
  const { registerManifestAt } = await import('@stufftr/manifest/lookup');
  if (latest.get(post) !== manifest) return;
  bound += 1;
  const ref = `${OWN_REF}${bound}`;
  unbinds.set(post, registerManifestAt(ref, manifest));
  post.postType = ref;
}
