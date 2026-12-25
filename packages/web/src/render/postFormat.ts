/**
 * The publish format a post is written in (#744): one answer for its fields (`fieldPostOf`), its
 * format picker and publishing (`postPublishing`)
 */

import { getSelectablePublishFormats } from '@stufftr/manifest/manifestMappings';
import type { NostrPostManifest, PublishFormat } from '@stufftr/manifest/types';
import type { SignedEvent } from '@stufftr/signer';
import { initialPublishFormatId } from '../composerFormatPicker';
import { postHiddenParts } from './postHidden';
import { postsAround } from './postsAround';

interface FormattedPost extends Element {
  publishFormats?: unknown[];
  mode?: string;
  event?: SignedEvent;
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
 * The format an edited event was written in, by its kind; of several, the one writing the fewest
 * other events beside it. Without it an edit of app data would go out as a public note (#751)
 */
function editedFormat(typed: FormattedPost, posts: FormattedPost[]): string | undefined {
  const kind = posts.find((post) => post.mode === 'edit' && post.event)?.event?.kind;
  if (kind === undefined) return undefined;
  const formats = (manifestOf(typed).publishFormats ?? []).filter((f) => f.kinds.includes(kind));
  return formats.sort((a, b) => a.kinds.length - b.kinds.length)[0]?.id;
}

/**
 * The format's id: the one set on the post or, innermost first, on a post around it; editing, the
 * one that writes the event's kind; else the one its picker starts with. Undefined: the post type's default
 */
export function postFormat(element: Element): string | undefined {
  const posts = postsAround<FormattedPost>(element);
  const typed = posts.find((post) => post.publishFormats?.length);
  const set =
    posts.find((post) => post.format !== undefined)?.format ??
    (typed && editedFormat(typed, posts));
  if (!typed || pickableFormats(typed).length === 0) return set;
  return initialPublishFormatId(manifestOf(typed), set, false);
}
