/**
 * The publish format a post is written in (#744): one answer for its fields (`fieldPostOf`), its
 * format picker and publishing (`postPublishing`)
 */

import { getSelectablePublishFormats } from '@stufftr/manifest/manifestMappings';
import type { NostrPostManifest, PublishFormat } from '@stufftr/manifest/types';
import { initialPublishFormatId } from '../composerFormatPicker';
import { postHiddenParts } from './postHidden';
import { postsAround } from './postsAround';

interface FormattedPost extends Element {
  publishFormats?: unknown[];
  format?: string;
}

/** The formats the author picks from: none when the picker is hidden or there is only one */
export function pickableFormats(post: FormattedPost): PublishFormat[] {
  const formats = getSelectablePublishFormats(manifestOf(post));
  return formats.length > 1 && !postHiddenParts(post).has('format') ? formats : [];
}

const manifestOf = (post: FormattedPost) =>
  ({ publishFormats: post.publishFormats ?? [] }) as NostrPostManifest;

/**
 * The format's id: the one set on the post or, innermost first, on a post around it; else the one
 * its picker starts with. Undefined: the post type's default
 */
export function postFormat(element: Element): string | undefined {
  const posts = postsAround<FormattedPost>(element);
  const set = posts.find((post) => post.format !== undefined)?.format;
  const typed = posts.find((post) => post.publishFormats?.length);
  if (!typed || pickableFormats(typed).length === 0) return set;
  return initialPublishFormatId(manifestOf(typed), set, false);
}
