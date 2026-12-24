/**
 * Where a wiki part placed in a post type's spec finds its post (Q20 on #698): the mode of the
 * `<str-render>` drawing it (`drawingRender` and its values, `postValuesOf`, are
 * `@stufftr/web/posts-around`'s) and the `StrPost`s around it, across shadow roots, innermost
 * first. Nothing in the manifest has to pass them.
 */

import { type DrawingRender, postsAround as postsAroundOf } from '@stufftr/web/posts-around';

/** What a part sets on a `StrPost` around it */
export interface PostAround extends HTMLElement {
  mode?: string;
  event?: unknown;
  /** Values an app gave: they win over the event's, so a version picked replaces them */
  values?: Record<string, unknown>;
  dTag?: string;
  /** The events' title instead of the title template's */
  eventTitle?: string;
}

/** The mode the post is drawn in */
export const drawnMode = (render: DrawingRender | undefined): string => {
  const mode = render?.host?.mode;
  return mode === 'edit' || mode === 'view' ? mode : 'compose';
};

/** The `StrPost`s around the element, innermost first */
export const postsAround = (element: Element): PostAround[] => postsAroundOf<PostAround>(element);
