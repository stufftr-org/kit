/**
 * Where a wiki part placed in a post type's spec finds its post (Q20 on #698): the `<str-render>`
 * drawing it (the post type, the mode, the values in `/post`) and the `StrPost`s around it, across
 * shadow roots, innermost first. Nothing in the manifest has to pass them.
 */

import type { NostrPostManifest } from '@stufftr/manifest/types';

/** What a part reads of the `<str-render>` drawing it */
export interface DrawingRender extends HTMLElement {
  post?: NostrPostManifest;
  host?: { mode?: unknown };
  runtime?: { state(): Record<string, unknown> };
}

/** What a part sets on a `StrPost` around it */
export interface PostAround extends HTMLElement {
  mode?: string;
  event?: unknown;
  dTag?: string;
}

const hostOf = (node: Node): Element | null => {
  const root = node.getRootNode();
  return root instanceof ShadowRoot ? root.host : null;
};

/** The `<str-render>` drawing the element */
export function drawingRender(element: Element): DrawingRender | undefined {
  let host = hostOf(element);
  while (host && host.localName !== 'str-render') host = hostOf(host);
  return (host as DrawingRender | null) ?? undefined;
}

/** The post's values in its scope (`/post`) */
export function postValuesOf(render: DrawingRender | undefined): Record<string, unknown> {
  const post = render?.runtime?.state().post;
  return post && typeof post === 'object' ? (post as Record<string, unknown>) : {};
}

/** The mode the post is drawn in */
export const drawnMode = (render: DrawingRender | undefined): string => {
  const mode = render?.host?.mode;
  return mode === 'edit' || mode === 'view' ? mode : 'compose';
};

/** The `StrPost`s around the element, innermost first */
export function postsAround(element: Element): PostAround[] {
  const found: PostAround[] = [];
  let node: Element | null = element;
  while (node) {
    const post = node.closest('str-post-form') as PostAround | null;
    if (post) found.push(post);
    node = hostOf(post ?? node);
  }
  return found;
}
