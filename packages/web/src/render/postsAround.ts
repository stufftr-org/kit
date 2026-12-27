/**
 * @stufftr/web/posts-around - The `StrPost`s (`<str-post>`) an element is drawn in, across
 * shadow roots: a field, a wiki part or a publish-area part asks the posts around it for their
 * settings (`hideFields`, `readonlyFields`, `uploadLater`, …); and the `<str-render>` drawing it,
 * with the post's values. No elements: importing it loads none.
 */

import type { NostrPostManifest } from '@stufftr/manifest/types';
import { postValues } from '@stufftr/posts';
import type { ReactiveControllerHost } from 'lit';

/** The elements a post's fields are drawn in: `StrPost`'s and `<str-post-fields>` */
export const FIELD_HOSTS = 'str-post, str-post-fields';

/**
 * The `StrPost`s around an element (itself included), innermost first; with `selector`, the
 * elements it matches instead (`FIELD_HOSTS`: also the forms of a group's rows)
 */
export function postsAround<T extends Element = Element>(
  element: Element,
  selector = 'str-post'
): T[] {
  const found: T[] = [];
  let node: Element | null = element;
  while (node) {
    const post = node.closest(selector) as T | null;
    if (post) found.push(post);
    const root = (post ?? node).getRootNode();
    node = root instanceof ShadowRoot ? root.host : null;
  }
  return found;
}

/** Whether a post, or one around it (the app's `<str-post standards>`), shows standards warnings */
export const showsStandards = (post: Element): boolean =>
  postsAround<Element & { standards?: boolean }>(post).some((around) => around.standards);

/** What a part reads of the `<str-render>` drawing it */
export interface DrawingRender extends HTMLElement {
  /** The post type it draws */
  post?: NostrPostManifest;
  host?: { mode?: unknown; event?: { private?: boolean } };
  runtime?: { state(): Record<string, unknown>; set(path: string, value: unknown): void };
}

const hostOf = (node: Node): Element | null => {
  const root = node.getRootNode();
  return root instanceof ShadowRoot ? root.host : null;
};

/** The `<str-post postType>` that draws this one as its post type, in its own `<str-render>` */
export function drawnFor<T extends Element = Element>(post: Element): T | undefined {
  const render = hostOf(post);
  const around = render?.localName === 'str-render' ? hostOf(render) : null;
  return around?.localName === 'str-post' ? (around as T) : undefined;
}

/**
 * The `<str-render>` drawing an element, across shadow roots. A `<str-post>` that draws its own
 * post type (top level, not placed by a spec) has it in its own shadow root (review 6472229869)
 */
export function drawingRender(element: Element): DrawingRender | undefined {
  const own =
    element.localName === 'str-post' ? element.shadowRoot?.querySelector('str-render') : null;
  if (own) return own as DrawingRender;
  let host = hostOf(element);
  while (host && host.localName !== 'str-render') host = hostOf(host);
  return (host as DrawingRender | null) ?? undefined;
}

/**
 * Follows the `<str-render>` drawing an element while it is on the page: `onChange` runs when the
 * element is placed and whenever the drawing's values change. The drawing, once placed
 */
export function followDrawing(
  element: Element & ReactiveControllerHost,
  onChange: () => void
): { readonly render: DrawingRender | undefined } {
  const followed: { render: DrawingRender | undefined } = { render: undefined };
  element.addController({
    hostConnected() {
      followed.render = drawingRender(element);
      followed.render?.addEventListener('str-state-change', onChange);
      onChange();
    },
    hostDisconnected() {
      followed.render?.removeEventListener('str-state-change', onChange);
    },
  });
  return followed;
}

/**
 * Whether an element is in a public post being shown: its page (`/host/event`) isn't marked
 * `private` and no post around it goes to a private space. Not known (no event): not public
 */
export function inPublicPost(element: Element): boolean {
  const event = drawingRender(element)?.host?.event;
  const around = postsAround<Element & { space?: string }>(element);
  return !!event && !event.private && !around.some((post) => post.space);
}

/** The mode the post is drawn in */
export const drawnMode = (render: DrawingRender | undefined): string => {
  const mode = render?.host?.mode;
  return mode === 'edit' || mode === 'view' ? mode : 'compose';
};

/** The post's values in a drawing's scope (`/post`), as published */
export const postValuesOf = (render: DrawingRender | undefined): Record<string, unknown> =>
  render?.runtime ? postValues(render.runtime.state()) : {};
