/**
 * Where a wiki part placed in a post type's spec finds its post (Q20 on #698): the `StrPost`s
 * around it, across shadow roots, innermost first (the `<str-render>` drawing it, its mode and
 * values are `@stufftr/web/posts-around`'s). Nothing in the manifest has to pass them.
 */

import { postsAround as postsAroundOf } from '@stufftr/web/posts-around';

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

/** The `StrPost`s around the element, innermost first */
export const postsAround = (element: Element): PostAround[] => postsAroundOf<PostAround>(element);
