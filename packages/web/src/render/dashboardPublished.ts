/**
 * What a page does once a post was published on it: its lists load again (#799), and the dialog a
 * form was in closes, with an empty form for the next post (#930)
 */

import type { StrDialogButton } from '@stufftr/ui/web/dialog-button';
import type { StrPost } from './postElement';
import { POST_PUBLISHED_EVENT } from './postEvents';
import type { StrRender } from './renderElement';

/**
 * The page's form a published or queued post came from: the innermost element placed on the page
 * around it, when that is a `StrPost` composing. Not a reply in a list, nor an edit of a shown post
 */
function formOf(placed: ReadonlySet<EventTarget>, path: readonly EventTarget[]) {
  const from = path.find((target) => placed.has(target)) as StrPost | undefined;
  return from?.localName === 'str-post' && from.mode === 'compose' ? from : undefined;
}

/** The lists a page's `<str-render>` placed load again, but for those in `except` */
export function refreshLists(render: StrRender, except: readonly EventTarget[] = []): void {
  for (const element of render._elements.values()) {
    if (!except.includes(element)) (element as { refresh?: () => unknown }).refresh?.();
  }
}

/** The page's lists load again but for the one the event came from, which shows it itself */
export function loadListsAgain(event: Event): void {
  refreshLists(event.currentTarget as StrRender, event.composedPath());
}

/** Handles the page's `str-post-published` and `str-post-queued` (on its `<str-render>`) */
export function showPublished(event: Event): void {
  const path = event.composedPath();
  const placed = new Set<EventTarget>((event.currentTarget as StrRender)._elements.values());
  if (event.type === POST_PUBLISHED_EVENT) loadListsAgain(event);
  const dialog = path.find(
    (target) => placed.has(target) && (target as Element).localName === 'str-dialog-button'
  ) as StrDialogButton | undefined;
  if (!dialog || !formOf(placed, path)) return;
  // The `StrPost` that published, inside the one placed
  const post = path[0] as StrPost;
  dialog.note = post._said(post._status) ?? '';
  dialog.close();
  post.restart();
  post._status = undefined;
}
