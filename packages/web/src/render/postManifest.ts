/**
 * `StrPost`'s `.manifest` (#560): a post type given as written (an envelope, e.g. the manifest an
 * editor is writing) instead of by address. It is registered under a ref of the post's own and drawn
 * as its `postType`; each new manifest is registered again, the one before it taken back. With a
 * published manifest's address as `postType` it is registered there instead, so its posts link it.
 */

let bound = 0;
/** Takes back each post's registration */
const unbinds = new WeakMap<HTMLElement, () => void>();
/** The manifest each post was given last: an older one's late registration is dropped */
const latest = new WeakMap<HTMLElement, unknown>();

const PUBLISHED = /^30078:[0-9a-f]{64}:.+/;

export async function bindManifest(
  post: HTMLElement & { postType?: string },
  manifest: unknown
): Promise<void> {
  latest.set(post, manifest);
  unbinds.get(post)?.();
  unbinds.delete(post);
  if (!manifest) return;
  const { registerManifestAt } = await import('@stufftr/render/byAddress');
  if (latest.get(post) !== manifest) return;
  bound += 1;
  const ref =
    post.postType && PUBLISHED.test(post.postType) ? post.postType : `str-post-manifest-${bound}`;
  unbinds.set(post, registerManifestAt(ref, manifest));
  // Drawn again under the same address: the post type is loaded again
  post.postType = undefined;
  post.postType = ref;
}
