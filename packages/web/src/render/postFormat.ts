/**
 * The publish format a post is written in (#744): one answer for its fields (`fieldPostOf`), its
 * format picker and publishing (`postPublishing`); and the field its picker is shown at
 */

import { getSelectablePublishFormats } from '@stufftr/manifest/manifestMappings';
import type { NostrPostManifest, PublishFormat } from '@stufftr/manifest/types';
import type { SignedEvent } from '@stufftr/signer';
import { initialPublishFormatId } from '../composerFormatPicker';
import { postHiddenParts } from './postHidden';
import { drawingRender, postsAround } from './postsAround';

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

/**
 * The field a post's format picker is shown at (its input's `formatPicker`), instead of by
 * Publish: read from the post type, so the field and the publish area agree before either is
 * drawn. None when a post around it hides or fixes the field
 */
export function formatPickerField(post: Element): string | undefined {
  const id = drawingRender(post)?.post?.fields.find((f) => f.input?.formatPicker === true)?.id;
  const around = postsAround<Element & { hideFields?: string[]; readonlyFields?: string[] }>(post);
  const isLeftOut = around.some(
    (p) => p.hideFields?.includes(id ?? '') || p.readonlyFields?.includes(id ?? '')
  );
  return isLeftOut ? undefined : id;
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
