/**
 * What another app shared (or the page got otherwise) into a post the user writes: a note, or a
 * post of any post type (`postType`), its text and files in the form. Nothing is published before
 * they press Publish. The app offers it as a share action (`registerShareAction` of `@stufftr/pwa`).
 */

import type { NostrPostManifest } from '@stufftr/manifest/types';
import { addFilesToComposer } from './composerFiles';

export interface ShareIntoPostOptions {
  /** The post type's address or id; default a note */
  postType?: string;
  heading?: string;
}

/** The field a post's text is written in: the one that is its content */
export const textFieldOf = ({ fields }: Pick<NostrPostManifest, 'fields'>): string | undefined =>
  fields.find(
    ({ type, mapTo }) =>
      type === 'string' && mapTo.some((to) => to.target === 'content' && !('path' in to && to.path))
  )?.id;

/** Opens the form in a dialog; it closes once the post is published or saved as a draft */
export async function shareIntoPost(
  shared: { text?: string; files?: readonly File[] },
  { postType = 'kind1-standard-post', heading = 'Write a post' }: ShareIntoPostOptions = {}
): Promise<void> {
  const [{ loadManifestAt }] = await Promise.all([
    import('@stufftr/render/byAddress'),
    import('./render/postElement'),
    import('@stufftr/ui/web/dialog'),
  ]);
  const { post: type } = await loadManifestAt(postType);
  const field = type && textFieldOf(type);
  const dialog = document.createElement('str-dialog');
  dialog.heading = heading;
  const post = document.createElement('str-post');
  Object.assign(post, {
    postType,
    drafts: true,
    ...(field && shared.text ? { values: { [field]: shared.text } } : {}),
  });
  dialog.append(post);
  document.body.append(dialog);
  post.addEventListener('str-post-published', () => dialog.close());
  dialog.addEventListener('close', () => dialog.remove());
  dialog.showModal();
  await addFilesToComposer(post, [...(shared.files ?? [])]);
}
